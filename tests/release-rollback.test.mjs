// Going live and going back, rehearsed on this PC: release v1 in full, v2 with its unchanged files on v1's hosts, then v2's
// bump reverted. A real git repository, the real bump and in-use commands, and hosts answered by a local server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { gunzipSync } from 'node:zlib';
import { digest, shardHosts } from '../scripts/lib/asset-shards.mjs';
import { checkFrozenFiles } from '../scripts/lib/frozen-files.mjs';
import { checkSiteHealth, readDeployConfig, SITE_URL } from '../scripts/lib/site-health.mjs';
import { verifyShardRelease } from '../scripts/lib/verify-shards.mjs';
import { HOSTS_FILE, parseReleaseHosts } from '../scripts/lib/release-hosts.mjs';
import { isReconstructionPath, joinBase, modelUrlFor } from '../src/lib/asset-routing.mjs';
import { shardLab, listen, asPrevious, FIRST, FOLDER, ASSETS, COMMON, RETIRED, glb } from './helpers/shard-release.mjs';

const SUPPORTED = `${FOLDER}supported-items.json`, MEDIUM = 'models/reconstructed-meshes-v2/SK_Body_M.glb'; // the health check always asks for these
const first = () => ({ ...FIRST(), [SUPPORTED]: { body: '../reconstructed-meshes-v2/SK_Body_M.glb' }, [MEDIUM]: glb('medium') });
function second() {
  const files = first(); delete files[RETIRED]; delete files[ASSETS].retired;
  files[ASSETS].extra = '../reconstructed-new/x.bin';
  return { ...files, 'models/reconstructed-new/x.bin': 'new', 'models/reconstructed-c/texture.bin': 'repainted' };
}

async function site(t) {
  const lab = shardLab(), server = await listen(() => lab.served), repo = path.join(lab.root, 'repo');
  const plans = ['plans-c', 'plans-e'].map(name => path.join(lab.root, name));
  t.after(() => { server.close(); lab.clean(); });
  const at = file => path.join(repo, file), write = (file, text) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), text); };
  const git = (...args) => { const run = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: repo, encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr); return run.stdout; };
  const command = (...args) => spawnSync(process.execPath, ['scripts/release-hosts.mjs', ...args], { encoding: 'utf8', env: { ...process.env, RELEASE_ROOT: repo, RELEASE_PLANS: plans.join(path.delimiter) } });
  for (const name of ['icons', 'models', 'v0-0']) {
    fs.mkdirSync(path.join(lab.root, name)); fs.writeFileSync(path.join(lab.root, name, 'manifest.json'), '{}'); lab.served.set(name, path.join(lab.root, name));
  }
  write('.github/workflows/deploy.yml', ['    env:', '      ASSETS_BASE: https://icons.example/', '      MODELS_BASE: https://models.example/',
    '      # the control host of the release', '      RECONSTRUCTION_BASE: https://v0-0.example/', '      RECONSTRUCTION_ROUTES_FILE: src/data/reconstruction-routes.json', ''].join('\n'));
  write('src/data/reconstruction-routes.json', '{"formatVersion":1,"hosts":[]}\n');
  const host = (url, role) => ({ url, role, files: ['manifest.json'] }), both = [host('https://icons.example/', 'ASSETS_BASE'), host('https://models.example/', 'MODELS_BASE')];
  write(HOSTS_FILE, JSON.stringify({ formatVersion: 1, live: { release: 'v0', hosts: [...both, host('https://v0-0.example/', 'RECONSTRUCTION_BASE')] },
    rollback: { release: 'v-old', hosts: both } }));
  git('init', '-q', '-b', 'main'); git('add', '.'); git('commit', '-qm', 'v0'); git('remote', 'add', 'origin', '.');

  // https://v1-0.example/x is asked from the local server as /v1-0/x.
  const fetcher = (url, options) => { const u = new URL(url); return fetch(`${server.origin}/${u.hostname.replace('.example', '')}${u.pathname}`, options); };
  const settings = () => readDeployConfig({ root: repo }), list = () => parseReleaseHosts(fs.readFileSync(at(HOSTS_FILE), 'utf8'));
  // What a visitor's app gets for every file of a release, under the settings the repository has now.
  async function everyFileLoads(release) {
    const { bases } = settings(), hosts = shardHosts(release.plan, release.config);
    for (const [p, node] of Object.entries(release.plan.nodes)) {
      const url = isReconstructionPath(p) ? modelUrlFor(p, bases) : joinBase(hosts[release.plan.owners[p]], p), response = await fetcher(url);
      assert.equal(response.status, 200, url);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (release.plan.controls.includes(p)) { // rewritten when staged, so follow its links instead
        const links = JSON.stringify(JSON.parse(bytes)).match(/"[^"]+\.(?:json|bin|glb)"/g).map(link => new URL(JSON.parse(link), url).href);
        assert.equal(links.length, node.dependencies.length);
        for (const link of links) assert.equal((await fetcher(link, { method: 'HEAD' })).status, 200, `${p} -> ${link}`);
      } else assert.equal(digest(p.endsWith('.glb') ? gunzipSync(bytes) : bytes), node.sha256, url);
    }
  }
  // The deployed app is only its settings here: a page whose script names every host.
  const health = () => checkSiteHealth({ config: settings(), items: [], releases: list(), fetcher: (url, options) => {
    if (!String(url).startsWith(SITE_URL)) return fetcher(url, options);
    const reply = (type, body) => new Response(body, { headers: { 'content-type': type } });
    if (String(url) === SITE_URL) return reply('text/html', '<script src="/the-finals-outfit/app.js"></script><link rel="preload" as="fetch" href="/the-finals-outfit/items.json">');
    return String(url).endsWith('.js') ? reply('text/javascript', JSON.stringify(settings().bundleStrings)) : reply('application/json', '[]');
  } });
  // Stage, publish, bump and commit: a release.
  function release(version, files, previous) {
    const made = lab.stage(lab.plan(version, files, previous, { limits: { maxFiles: 17, reservedFiles: 3, maxFileBytes: 25 * 1024 * 1024 } }), ['--gzip-meshes']);
    return { ...made, goLive() { const run = command('bump', made.planFile, made.hostsFile); assert.equal(run.status, 0, run.stderr); git('commit', '-qam', `Release ${version}`); } };
  }
  const inUse = url => command('in-use', url);
  return { lab, git, at, command, plans, settings, list, everyFileLoads, health, release, inUse, fetcher };
}

const reused = (s, release) => checkFrozenFiles(release.plan, { fetcher: s.fetcher, retries: [] });

test('v1 stays whole after v2 goes live, and reverting v2\'s bump alone brings it back', async t => {
  const s = await site(t), files = ['.github/workflows/deploy.yml', 'src/data/reconstruction-routes.json', HOSTS_FILE], snapshot = () => files.map(f => fs.readFileSync(s.at(f), 'utf8'));
  const v1 = s.release('v1', first()); v1.goLive();
  await s.everyFileLoads(v1); await s.health();
  const asV1 = snapshot(), oldHosts = Object.values(shardHosts(v1.plan, v1.config));

  const v2 = s.release('v2', second(), [asPrevious(v1)]);
  assert.ok(v2.plan.frozen.length === oldHosts.length && v2.plan.shards.length === 2);
  assert.deepEqual((await reused(s, v2)).problems, []);
  assert.deepEqual(snapshot(), asV1, 'publishing v2 changes nothing until its bump');
  v2.goLive();
  await s.everyFileLoads(v2); await s.health();
  assert.deepEqual([s.list().live.release, s.list().rollback.release], ['v2', 'v1']);
  assert.match(s.git('show', '--stat', '--format=', 'HEAD'), /3 files changed/);
  for (const url of oldHosts) { const run = s.inUse(url); assert.equal(run.status, 1); assert.match(run.stderr, /by the (live release v2|rollback release v1)/); }
  // v1 as it was published: every file, and the repository's own release check with v1's own plan and hosts.
  assert.equal((await verifyShardRelease(v1.plan, v1.config, s.fetcher)).shards.length, v1.plan.shards.length);

  s.git('revert', '--no-edit', 'HEAD');
  assert.deepEqual(snapshot(), asV1, 'the revert alone restores v1\'s settings');
  await s.everyFileLoads(v1); await s.health();
  for (const url of oldHosts) { const run = s.inUse(url); assert.equal(run.status, 1); assert.match(run.stderr, /by the live release v1/); }
});

test('going live keeps two copies of the plan and hosts file; either one brings them back, and a wrong one never does', async t => {
  const s = await site(t), v1 = s.release('v1', first()); v1.goLive();
  const v2 = s.release('v2', second(), [asPrevious(v1)]); v2.goLive();
  const names = { plan: path.basename(v1.planFile), hosts: path.basename(v1.hostsFile) }, copy = (i, kind) => path.join(s.plans[i], 'v1', names[kind]);
  assert.deepEqual(Object.keys(s.list().plans), ['v1', 'v2'], 'an earlier release\'s record stays');
  for (const i of [0, 1]) assert.deepEqual(['plan', 'hosts'].map(k => digest(fs.readFileSync(copy(i, k)))), ['plan', 'hosts'].map(k => s.list().plans.v1[k].sha256));

  let n = 0; const fetch = (dir = `back-${n++}`) => { const at = [`plan.json`, `hosts.json`].map(f => path.join(s.lab.root, dir, f)); return { at, ...s.command('fetch', 'v1', ...at) }; };
  const good = back => { assert.equal(back.status, 0, back.stderr); assert.deepEqual(JSON.parse(fs.readFileSync(back.at[0])), v1.plan); assert.deepEqual(JSON.parse(fs.readFileSync(back.at[1])), v1.config); };
  good(fetch());
  const text = fs.readFileSync(copy(0, 'plan'), 'utf8');
  fs.writeFileSync(copy(0, 'plan'), text.replace(/[0-9a-f]{64}/, '0'.repeat(64)));
  let back = fetch('kept'); good(back); assert.match(back.stdout, /plans-e.*plans-c.* is damaged/, 'it says which copy to replace');
  good(fetch('kept')); // the files are there now, and are checked again
  // Git's line ends don't matter; a changed file at the target is refused and left alone.
  fs.writeFileSync(back.at[1], fs.readFileSync(back.at[1], 'utf8').replaceAll('\n', '\r\n')); good(fetch('kept'));
  fs.writeFileSync(back.at[0], '{}'); back = fetch('kept'); assert.equal(back.status, 1); assert.match(back.stderr, /is not the recorded/); assert.equal(fs.readFileSync(back.at[0], 'utf8'), '{}');
  fs.rmSync(copy(1, 'plan'));
  back = fetch(); assert.equal(back.status, 1); assert.match(back.stderr, /No good copy .*damaged.*missing.*UNCHANGED=upload/); assert.ok(!fs.existsSync(back.at[0]));
  // Keeping it again repairs the lost copy but never writes over a different file.
  const keep = () => s.command('keep', v1.planFile, v1.hostsFile);
  assert.match(keep().stderr, /A different file is already kept/);
  fs.rmSync(copy(0, 'plan')); assert.equal(keep().status, 0); good(fetch());
  assert.match(s.command('fetch', 'v0', 'a.json', 'b.json').stderr, /No plan is recorded for v0/);
});

test('removing a host v2 leaves files on is caught before going live and within the hour after, in both states', async t => {
  const s = await site(t), v1 = s.release('v1', first()); v1.goLive();
  const v2 = s.release('v2', second(), [asPrevious(v1)]), old = v2.plan.frozen.find(f => f.name.endsWith('001')), folder = s.lab.served.get('v1-1');
  // Before going live: the whole deployment gone, or one file of it that the small sample would not ask for.
  s.lab.served.delete('v1-1');
  assert.match((await reused(s, v2)).problems[0], /v1-reconstruction-001: HTTP 404/);
  s.lab.served.set('v1-1', folder);
  fs.renameSync(path.join(folder, COMMON), path.join(folder, 'kept-aside'));
  assert.match((await reused(s, v2)).problems[0], /missing on v1-reconstruction-001: models\/shared\/common\.bin/);
  fs.renameSync(path.join(folder, 'kept-aside'), path.join(folder, COMMON));
  assert.deepEqual((await reused(s, v2)).problems, []);

  v2.goLive(); await s.health();
  s.lab.served.delete('v1-1');
  await assert.rejects(s.health(), new RegExp(`HEAD ${old.baseUrl}.* returned HTTP 404`));
  s.git('revert', '--no-edit', 'HEAD');
  await assert.rejects(s.health(), new RegExp(`HEAD ${old.baseUrl}.* returned HTTP 404`));
  s.lab.served.set('v1-1', folder); await s.health();
});

test('after v2, losing a host that only the rollback needs is caught too', async t => {
  const s = await site(t), v1 = s.release('v1', first()); v1.goLive();
  // v2 changes everything, so nothing live points at v1 any more.
  const all = Object.fromEntries(Object.entries(first()).map(([p, v]) => [p, typeof v === 'string' ? `${v}, v2` : Buffer.isBuffer(v) ? glb('v2') : { ...v, note: 'v2' }]));
  const v2 = s.release('v2', all, [asPrevious(v1)]); assert.equal(v2.plan.frozen, undefined); v2.goLive();
  await s.health();
  s.lab.served.delete('v1-1');
  await assert.rejects(s.health(), /host of the rollback release v1 .*https:\/\/v1-1\.example\/manifest\.json returned HTTP 404/);
});
