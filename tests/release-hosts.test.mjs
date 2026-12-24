// The committed list of hosts that the live release and its rollback rely on, and the check to run before removing one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { HOSTS_FILE, hostUsers, listProblems, listedHosts, nextReleaseHosts, parseReleaseHosts } from '../scripts/lib/release-hosts.mjs';
import { digest } from '../scripts/lib/asset-shards.mjs';
import { readDeployConfig } from '../scripts/lib/site-health.mjs';

const real = () => parseReleaseHosts(fs.readFileSync(HOSTS_FILE, 'utf8'));

test('the committed list names exactly the hosts deploy.yml and the routes file use', () => {
  assert.deepEqual(listProblems(real(), readDeployConfig()), [],
    `run "node scripts/release-hosts.mjs bump PLAN HOSTS" (or "record NAME") when the site's hosts change, so ${HOSTS_FILE} follows`);
  for (const { url } of listedHosts(real())) assert.match(url, /^https:\/\/[0-9a-f]{8}\.the-finals-outfit(-chinals)?-assets\.pages\.dev\/$/);
});

test('the plan and hosts file of both releases are recorded, and the hosts files are the committed ones', () => {
  const { live, rollback, plans } = real(), folders = fs.readdirSync('_docs').filter(name => name.startsWith('release-'));
  for (const { release } of [live, rollback]) {
    const { file, sha256 } = plans[release].hosts;
    const committed = folders.map(folder => path.join('_docs', folder, file)).filter(f => fs.existsSync(f)).map(f => digest(fs.readFileSync(f, 'utf8').replaceAll('\r\n', '\n')));
    assert.ok(committed.includes(sha256), `${release}: no committed ${file} has the recorded sha256`);
  }
  const list = real(); list.plans[live.release].plan.sha256 = 'x';
  assert.throws(() => parseReleaseHosts(JSON.stringify(list)), /Invalid plan record/);
});

test('every kind of host is listed for both releases: icons, models, animations, scenes, Chinals and reconstruction', () => {
  for (const release of [real().live, real().rollback]) {
    const roles = release.hosts.map(host => host.role);
    for (const role of ['ASSETS_BASE', 'MODELS_BASE', 'RECONSTRUCTION_BASE', 'ANIMATIONS_BASE', 'CHINALS_ANIMATIONS_BASE', 'SCENES_BASE', 'reconstruction routes'])
      assert.ok(roles.includes(role), `${release.release} lists no ${role}`);
  }
});

test('a wrong or half-written list is refused', () => {
  for (const change of [l => { l.live.hosts[0].url = 'http://plain.example/'; }, l => { l.live.hosts[0].files = []; }, l => { l.rollback.hosts = []; },
    l => { delete l.rollback; }, l => { l.rollback.release = l.live.release; }, l => { l.live.hosts.push(l.live.hosts[0]); }]) {
    const list = real(); change(list);
    assert.throws(() => parseReleaseHosts(JSON.stringify(list)), undefined, String(change));
  }
});

test('a host is found by URL, host name or label, and a typing mistake is not "free"', () => {
  const list = real(), { url } = list.rollback.hosts.find(host => host.role === 'RECONSTRUCTION_BASE'), name = new URL(url).hostname;
  for (const form of [url, name, name.split('.')[0], `${url}models/x.glb`, name.toUpperCase()])
    assert.deepEqual(hostUsers(list, form), [`the rollback release ${list.rollback.release} (RECONSTRUCTION_BASE)`], form);
  assert.equal(hostUsers(list, new URL(list.live.hosts[0].url).hostname).length, 2, 'the icons host serves both releases');
  assert.deepEqual(hostUsers(list, 'ffffffff'), []);
  for (const bad of ['', ' ', '8dfa 5134', 'https://', '--help']) assert.throws(() => hostUsers(list, bad), /Not a host/, bad);
});

test('recording a release makes the live one the rollback, once', () => {
  const list = real(), config = readDeployConfig(), next = nextReleaseHosts(list, 'v-next', config);
  assert.deepEqual([next.live.release, next.rollback], ['v-next', list.live]);
  assert.deepEqual(next.plans, list.plans);
  assert.deepEqual(nextReleaseHosts(next, 'v-next', config), next, 'running it again keeps the rollback');
  const added = { assetHosts: [...config.assetHosts, { name: 'FUTURE_BASE', base: 'https://abcdef01.example/' }] };
  assert.throws(() => nextReleaseHosts(list, 'v-next', added), /Say which files to ask https:\/\/abcdef01\.example\/ \(FUTURE_BASE\)/);
  assert.equal(nextReleaseHosts(list, 'v-next', added, new Map([['https://abcdef01.example/', ['x.json']]])).live.hosts.at(-1).files[0], 'x.json');
});

// The command, in a repository of its own whose origin is another folder.
test('the in-use command reads main as well as this checkout, and refuses when it cannot', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'finals-hosts-')); t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const origin = path.join(root, 'origin'), work = path.join(root, 'work');
  const git = (cwd, ...args) => { const run = spawnSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com', ...args], { cwd, encoding: 'utf8' }); assert.equal(run.status, 0, run.stderr); };
  const list = (live, rollback) => JSON.stringify({ formatVersion: 1, ...Object.fromEntries(Object.entries({ live, rollback }).map(([key, label]) =>
    [key, { release: `release-${label}`, hosts: [{ url: `https://${label}.example/`, role: 'RECONSTRUCTION_BASE', files: ['manifest.json'] }] }])) });
  const write = (dir, text) => { fs.mkdirSync(path.join(dir, 'scripts'), { recursive: true }); fs.writeFileSync(path.join(dir, HOSTS_FILE), text); };
  const inUse = (...hosts) => spawnSync(process.execPath, ['scripts/release-hosts.mjs', 'in-use', ...hosts], { encoding: 'utf8', env: { ...process.env, RELEASE_ROOT: work } });
  fs.mkdirSync(origin); git(origin, 'init', '-q', '-b', 'main'); write(origin, list('bbbb', 'aaaa')); git(origin, 'add', '.'); git(origin, 'commit', '-qm', 'b live');
  git(root, 'clone', '-q', origin, work);
  // Main moves on to release c while this checkout still says b.
  write(origin, list('cccc', 'bbbb')); git(origin, 'commit', '-qam', 'c live');
  let run = inUse('cccc'); assert.equal(run.status, 1); assert.match(run.stderr, /IN USE: cccc, by the live release release-cccc/);
  run = inUse('dddd', 'https://bbbb.example/'); assert.equal(run.status, 1);
  assert.match(run.stdout, /free: dddd/); assert.match(run.stderr, /IN USE: https:\/\/bbbb\.example\/, by the live release release-bbbb .* and the rollback release release-bbbb/);
  run = inUse('dddd'); assert.equal(run.status, 0); assert.match(run.stdout, /neither the live nor the rollback/);
  run = inUse('dd dd'); assert.equal(run.status, 2); assert.match(run.stderr, /remove nothing/);
  fs.renameSync(origin, `${origin}-gone`);
  run = inUse('dddd'); assert.equal(run.status, 2, 'main cannot be read'); assert.match(run.stderr, /Can't tell, so remove nothing/);
});
