// Fill the staging copy with files that have not changed since the previous release, from that release's own live hosts,
// so the hard disk is not read for them.
//   node fill-from-hosts.mjs PREVIOUS_PLAN HOSTS PATHS.txt COPY_DIR [--limit MB_PER_SECOND] [--at-once N]
// HOSTS: the previous release's host ids in shard order, e.g. 8dfa5134,01b0e1a4,fd6c80d7. PATHS.txt: one path per line.
// Every file must have the size and sha256 the previous plan pinned, checked before it is renamed into place (a mesh is
// hosted gzipped, so it is unpacked first). A file already in the copy therefore counts as done: stop with Ctrl+C or a
// lost connection, run it again, and it goes on where it was. --limit is megabytes per second for all downloads
// together; leave it out for full speed.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';

const args = process.argv.slice(2);
const option = (name, fallback) => { const at = args.indexOf(name); if (at < 0) return fallback;
  const value = Number(args.splice(at, 2)[1]); if (!(value > 0)) throw new Error(`${name} needs a number above 0`); return value; };
const limit = option('--limit', Infinity) * 1e6, atOnce = Math.floor(option('--at-once', limit < 8e6 ? 8 : 32));
const [planPath, hostIds, list, to] = args;
if (!to || args.length !== 4) throw new Error('usage: fill-from-hosts.mjs PREVIOUS_PLAN HOSTS PATHS.txt COPY_DIR [--limit MB_PER_SECOND] [--at-once N]');
const plan = JSON.parse(readFileSync(planPath, 'utf8')), copy = resolve(to), controls = new Set(plan.controls);
const hosts = hostIds.split(',').map(id => /^http:\/\/127\.0\.0\.1:\d+\/$/.test(id) ? id // tests only
  : /^[0-9a-f]{8}$/.test(id) ? `https://${id}.the-finals-outfit-assets.pages.dev/` : (() => { throw new Error(`Not a host id: ${id}`); })());
if (hosts.length !== plan.shards.length) throw new Error(`the plan has ${plan.shards.length} hosts, not ${hosts.length}`);
const paths = readFileSync(list, 'utf8').split(/\r?\n/).filter(Boolean);
for (const rel of paths) {
  if (!plan.nodes[rel]) throw new Error(`Not in the previous release: ${rel}`);
  if (controls.has(rel)) throw new Error(`An index file is rewritten for its hosts, so it can't be downloaded: ${rel}`);
}
const wait = ms => new Promise(done => setTimeout(done, ms)), sha = bytes => createHash('sha256').update(bytes).digest('hex');
const started = Date.now(), total = { files: paths.length, kept: 0, downloaded: 0, retries: 0, bytes: 0 };

// One shared allowance: each piece received books its share of the next moments, and its download pauses until then.
let free = 0;
async function allow(bytes) {
  total.bytes += bytes;
  if (limit === Infinity) return;
  const now = Date.now(); free = Math.max(free, now) + bytes / limit * 1000;
  if (free - now > 50) await wait(free - now);
}
async function download(url) {
  const signal = AbortSignal.timeout(limit < 2e6 ? 600_000 : 180_000);
  const response = await fetch(url, { signal });
  if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { fatal: response.status === 404 });
  const pieces = [];
  for await (const piece of response.body) { pieces.push(piece); await allow(piece.length); }
  return Buffer.concat(pieces);
}
async function fetchFile(rel) {
  const pin = plan.nodes[rel], dest = join(copy, rel);
  if (statSync(dest, { throwIfNoEntry: false })?.size === pin.bytes) { total.kept++; return; }
  for (let attempt = 1; ; attempt++) {
    try {
      let bytes = await download(hosts[plan.owners[rel]] + rel);
      if (rel.endsWith('.glb') && bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = gunzipSync(bytes);
      if (bytes.length !== pin.bytes || sha(bytes) !== pin.sha256) throw new Error('the hosted file differs from the plan');
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(`${dest}.part`, bytes); renameSync(`${dest}.part`, dest);
      total.downloaded++; return;
    } catch (error) {
      if (error.fatal || attempt === 5) throw new Error(`${rel}: ${error.message} (after ${attempt} tries)`);
      total.retries++; await wait(1000 * 2 ** attempt);
    }
  }
}
const line = () => { const s = (Date.now() - started) / 1000, done = total.kept + total.downloaded;
  return `${done}/${total.files} files, ${(total.bytes / 1e9).toFixed(2)} GB at ${(total.bytes / 1e6 / s).toFixed(1)} MB/s, ${Math.round(s)} s`; };
const ticker = setInterval(() => console.log(line()), 15_000);
let next = 0, failed = null;
await Promise.all(Array.from({ length: atOnce }, async () => {
  while (next < paths.length && !failed) { const rel = paths[next++]; try { await fetchFile(rel); } catch (error) { failed ??= error; } }
}));
clearInterval(ticker);
if (failed) { console.error(`${line()}\nSTOPPED: ${failed.message}. Run it again to go on from here.`); process.exit(1); }
console.log(JSON.stringify({ ...total, seconds: Math.round((Date.now() - started) / 1000) }));
