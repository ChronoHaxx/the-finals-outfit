// Before a release goes live: is every file it takes from an earlier release's host really there, and are they the files
// that were planned? The release check (verify-shards.mjs) trusts each host's manifest and downloads about ten files per
// host. A manifest only says what was uploaded, so this asks for every file by name (headers only), and downloads and
// hashes a random sample that covers every host and file type.
import { gunzipSync } from 'node:zlib';
import { digest, validateShardPlan } from './asset-shards.mjs';
import { joinBase } from '../../src/lib/asset-routing.mjs';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const RETRIES = [2_000, 10_000, 30_000];

/** At least `size` files, taken in turn from each (host, file type) group in random order, so small groups are covered. */
export function spreadSample(frozen, size, random = Math.random) {
  const groups = new Map();
  for (const f of frozen) for (const path of f.paths) {
    const key = `${f.name} ${/\.(\w+)$/.exec(path)?.[1] ?? ''}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push({ host: f, path });
  }
  const queues = [...groups.values()], picked = [];
  while (picked.length < size && queues.some(queue => queue.length))
    for (const queue of queues) if (queue.length) picked.push(...queue.splice(Math.floor(random() * queue.length), 1));
  return picked;
}

/** Returns a report; `problems` is empty only when every file answered and every sampled file has the planned bytes.
 *  done: `host name + ' ' + path` of files an earlier run already found (these hosts never change). onFound records one. */
export async function checkFrozenFiles(plan, { fetcher = fetch, atOnce = 12, sample = 200, done = new Set(), onFound, onProgress,
  random, retries = RETRIES, wait = sleep, maxProblems = 50 } = {}) {
  validateShardPlan(plan);
  const frozen = plan.frozen ?? [], problems = [], report = { requests: 0, files: 0, alreadyFound: 0, sampled: {}, sampledBytes: 0 };

  // A file is missing only after every retry; one slow answer or a dropped connection is not a miss.
  async function ask(url, options, read) {
    let why;
    for (let attempt = 0; attempt <= retries.length; attempt++) {
      if (attempt) await wait(retries[attempt - 1]);
      report.requests++;
      try {
        const response = await fetcher(url, { ...options, signal: AbortSignal.timeout(60_000) });
        const bytes = read ? Buffer.from(await response.arrayBuffer()) : undefined;
        if (response.status === 200 && !/^text\/html/i.test(response.headers.get('content-type') ?? '')) return { bytes: bytes ?? true };
        why = response.status === 200 ? 'answered with a page, not the file' : `HTTP ${response.status}`;
      } catch (error) { why = error.message; }
    }
    return { why };
  }
  async function each(rows, work) {
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(atOnce, rows.length) }, async () => {
      while (next < rows.length && problems.length < maxProblems) await work(rows[next++]);
    }));
  }

  const manifests = new Map();
  for (const f of frozen) {
    const { bytes, why } = await ask(joinBase(f.baseUrl, 'manifest.json'), {}, true);
    if (!bytes || digest(bytes) !== f.manifestSha256) problems.push(`${f.name}: ${why ?? 'its manifest is not the pinned one'}`);
    else manifests.set(f.name, JSON.parse(bytes));
  }
  if (problems.length) return { ...report, problems };

  const rows = frozen.flatMap(host => host.paths.map(path => ({ host, path, key: `${host.name} ${path}` })));
  const left = rows.filter(row => !done.has(row.key));
  report.files = rows.length; report.alreadyFound = rows.length - left.length;
  let found = report.alreadyFound;
  await each(left, async ({ host, path, key }) => {
    const { why } = await ask(joinBase(host.baseUrl, path), { method: 'HEAD' });
    if (why) { problems.push(`missing on ${host.name}: ${path} (${why})`); return; }
    onFound?.(key);
    if (++found % 1000 === 0) onProgress?.(`${found} of ${rows.length} files are there`);
  });

  await each(spreadSample(frozen, sample, random), async ({ host, path }) => {
    const { bytes, why } = await ask(joinBase(host.baseUrl, path), {}, true), row = manifests.get(host.name).files[path], node = plan.nodes[path];
    if (why) { problems.push(`missing on ${host.name}: ${path} (${why})`); return; }
    let source = bytes;
    if (row?.encoding === 'gzip') try { source = gunzipSync(bytes); } catch { source = undefined; }
    if (!row || digest(bytes) !== row.sha256 || !source || source.length !== node.bytes || digest(source) !== node.sha256)
      problems.push(`other bytes on ${host.name}: ${path}`);
    else {
      const group = `${host.name} ${/\.(\w+)$/.exec(path)?.[1] ?? ''}`;
      report.sampled[group] = (report.sampled[group] ?? 0) + 1; report.sampledBytes += bytes.length;
    }
  });
  return { ...report, problems };
}
