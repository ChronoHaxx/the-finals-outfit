// The asset hosts the live release and its rollback rely on (scripts/release-hosts.json, scripts/lib/release-hosts.mjs).
//
//   node scripts/release-hosts.mjs in-use HOST...
//       Run before removing any deployment, by hand or from a script. HOST is a URL or its label (8dfa5134). Exits 1 and
//       names the release when one relies on it, 2 when it can't tell. It reads this checkout's list and main's, fetched
//       now, because an old checkout would not know the newest release.
//   node scripts/release-hosts.mjs bump PLAN.json HOSTS.json
//       The release bump, after every upload check passed: writes RECONSTRUCTION_BASE in deploy.yml, the routes file and
//       the list. The release that was live becomes the rollback. Nothing is committed.
//   node scripts/release-hosts.mjs record NAME [--probe URL FILE,FILE]...
//       The list alone, after another *_BASE line in deploy.yml changed. A new host needs --probe: files to ask it for.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { routesForShards, shardHosts, validateShardPlan } from './lib/asset-shards.mjs';
import { HOSTS_FILE, hostUsers, nextReleaseHosts, parseReleaseHosts, planProbes } from './lib/release-hosts.mjs';
import { readDeployConfig } from './lib/site-health.mjs';
import { compactReconstructionRoutes } from '../src/lib/asset-routing.mjs';

const ROOT = resolve(process.env.RELEASE_ROOT || fileURLToPath(new URL('..', import.meta.url))); // RELEASE_ROOT: tests only
const at = file => resolve(ROOT, file), read = file => readFileSync(at(file), 'utf8');
const [command, ...args] = process.argv.slice(2);

function record(name, probes) {
  const next = nextReleaseHosts(parseReleaseHosts(read(HOSTS_FILE)), name, readDeployConfig({ root: ROOT }), probes);
  writeFileSync(at(HOSTS_FILE), `${JSON.stringify(next, null, 2)}\n`);
  console.log(`${HOSTS_FILE}: live ${next.live.release} (${next.live.hosts.length} hosts), rollback ${next.rollback.release} (${next.rollback.hosts.length} hosts)`);
}

if (command === 'in-use' && args.length) {
  let lists;
  try {
    const git = (...a) => { const run = spawnSync('git', a, { cwd: ROOT, encoding: 'utf8' }); if (run.status !== 0) throw new Error(run.stderr.trim() || `git ${a[0]} failed`); return run.stdout; };
    git('fetch', '--quiet', 'origin', 'main');
    lists = [['this checkout', read(HOSTS_FILE)], ['main', git('show', `FETCH_HEAD:${HOSTS_FILE}`)]].map(([where, text]) => [where, parseReleaseHosts(text)]);
    for (const host of args) hostUsers(lists[0][1], host); // a typing mistake must not read as "free"
  } catch (error) { console.error(`Can't tell, so remove nothing: ${error.message}`); process.exit(2); }
  for (const host of args) {
    const users = [...new Set(lists.flatMap(([, list]) => hostUsers(list, host)))];
    if (users.length) { console.error(`IN USE: ${host}, by ${users.join(' and ')}. Do not remove it.`); process.exitCode = 1; }
    else console.log(`free: ${host} is in neither the live nor the rollback release`);
  }
} else if (command === 'bump' && args.length === 2) {
  const [plan, hostsFile] = args.map(file => JSON.parse(readFileSync(file, 'utf8')));
  validateShardPlan(plan);
  const hosts = shardHosts(plan, hostsFile, { requireAll: true }), probes = planProbes(plan, hostsFile);
  const workflow = read('.github/workflows/deploy.yml'), line = /^([ \t]+RECONSTRUCTION_BASE:[ \t]*)\S+/gm;
  if ([...workflow.matchAll(line)].length !== 1) throw new Error('deploy.yml must set RECONSTRUCTION_BASE once');
  writeFileSync(at('.github/workflows/deploy.yml'), workflow.replace(line, `$1${hosts[0]}`));
  writeFileSync(at('src/data/reconstruction-routes.json'), `${JSON.stringify(compactReconstructionRoutes(routesForShards(plan, hosts)))}\n`);
  record(plan.version, probes);
} else if (command === 'record' && args.length) {
  const probes = new Map();
  for (let i = 1; i < args.length; i += 3) {
    if (args[i] !== '--probe' || !args[i + 2]) throw new Error('usage: record NAME [--probe URL FILE,FILE]...');
    probes.set(args[i + 1].replace(/\/*$/, '/'), args[i + 2].split(','));
  }
  record(args[0], probes);
} else { console.error('usage: release-hosts.mjs in-use HOST... | bump PLAN HOSTS | record NAME [--probe URL FILE,FILE]...'); process.exitCode = 2; }
