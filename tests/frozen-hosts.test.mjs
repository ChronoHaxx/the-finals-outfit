// Frozen hosts: a release that leaves its unchanged files on the previous release's immutable hosts and publishes only a
// new control shard and the new files. Small made-up releases (tests/helpers/shard-release.mjs); nothing is downloaded.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { planAssetShards, validateShardPlan, shardHosts, routesForShards, stagedControlBytes, routedShard, digest,
  WHOLE_FOLDERS } from '../scripts/lib/asset-shards.mjs';
import { modelUrlFor, parseReconstructionRoutes } from '../src/lib/asset-routing.mjs';
import { shardLab, asPrevious, FIRST, glb, FOLDER, ASSETS, PAIRS, WRAPS, CATALOG, ONE, BODY, COMMON, RETIRED, OUTFIT } from './helpers/shard-release.mjs';

const CHANGED = 'models/reconstructed-c/texture.bin', USER = 'models/reconstructed-c/material.json', NEW = 'models/reconstructed-new/material.json';
// Release 2: one file changed in place, one no longer listed, one new material that shares an old file.
function second(changes = {}) {
  const files = FIRST(), assets = files[ASSETS];
  delete files[RETIRED]; delete assets.retired;
  assets.materials['/Game/new'] = '../reconstructed-new/material.json';
  return { ...files, [CHANGED]: 'texture c, repainted', [NEW]: { textures: ['new.bin', '../shared/common.bin'] },
    'models/reconstructed-new/new.bin': 'new', ...changes };
}
// Where the app would ask for a path: the runtime's own routing over the release's settings.
function asked(release) {
  const hosts = shardHosts(release.plan, release.config, { requireAll: true });
  const bases = { assetsBase: 'https://icons.example/', modelsBase: 'https://models.example/', reconstructionBase: hosts[0],
    reconstructionRoutes: parseReconstructionRoutes(JSON.stringify(routesForShards(release.plan, hosts))) };
  return p => modelUrlFor(p, bases);
}
// Every address in a published control index, resolved as the app resolves it.
function links(release, index) {
  const hosts = shardHosts(release.plan, release.config, { requireAll: true }), found = [];
  const walk = value => typeof value === 'string' ? /\.\w+$/.test(value) && !value.startsWith('/Game') && found.push(new URL(value, hosts[0] + index).href)
    : value && typeof value === 'object' && Object.values(value).forEach(walk);
  walk(JSON.parse(stagedControlBytes(release.plan, index, fs.readFileSync(path.join(release.source, index)), hosts)));
  return found;
}
function lab(t) { const made = shardLab(); t.after(made.clean); return made; }
function pair(t, changes) {
  const l = lab(t), v1 = l.plan('v1', FIRST());
  return { l, v1, v2: l.plan('v2', second(changes), [asPrevious(v1)]) };
}

test('without frozen hosts a plan is byte for byte what it was before they existed', t => {
  // Hash of this fixture's plan from the planner at cdc9ca3, before frozen hosts. The real v20 and v21 file lists were
  // replanned the same way on 24 Dec 2026 and gave their published plans exactly.
  const v1 = lab(t).plan('v1', FIRST());
  assert.equal(v1.config.planSha256, 'a8f0a00bd1a60bd51f283ade2c9a3d1fca2247738652d20d275aa2620badc0b1');
  assert.equal(v1.plan.formatVersion, 1);
  assert.ok(!('frozen' in v1.plan));
});

test('only new and changed files are published; the rest keep the address the last release gave them', t => {
  const { v1, v2 } = pair(t);
  const before = asked(v1), now = asked(v2);
  assert.equal(v2.plan.formatVersion, 2);
  assert.deepEqual(v2.plan.frozen.map(f => [f.name, f.baseUrl]), [['v1-reconstruction-000', 'https://v1-0.example/'], ['v1-reconstruction-001', 'https://v1-1.example/']]);
  assert.equal(v2.plan.shards.length, 2);
  for (const p of ['models/reconstructed-a/material.json', 'models/reconstructed-b/texture.bin', 'models/reconstructed-c/shader.glsl', BODY, ONE])
    assert.equal(now(p), before(p), p);
  for (const p of [NEW, 'models/reconstructed-new/new.bin']) assert.equal(now(p), `https://v2-1.example/${p}`);
  // The leaf holds the new files and what they load by relative link, nothing else.
  assert.deepEqual(v2.plan.shards[1].paths, [OUTFIT, USER, 'models/reconstructed-c/shader.glsl', CHANGED, NEW, 'models/reconstructed-new/new.bin', COMMON].sort());
});

test('a file whose bytes changed under the same path goes to the new leaf, with everything that loads it by relative link', t => {
  const { v1, v2 } = pair(t);
  assert.equal(asked(v1)(CHANGED), `https://v1-1.example/${CHANGED}`);
  assert.equal(asked(v2)(CHANGED), `https://v2-1.example/${CHANGED}`);
  // material.json itself is unchanged, but the copy on the old host would load the old texture beside it.
  // outfit.json, one link further up, would load that material.
  for (const p of [USER, OUTFIT]) {
    assert.equal(v1.plan.nodes[p].sha256, v2.plan.nodes[p].sha256);
    assert.equal(asked(v2)(p), `https://v2-1.example/${p}`);
    assert.ok(links(v2, ASSETS).includes(`https://v2-1.example/${p}`));
  }
  for (const f of v2.plan.frozen) assert.ok(![CHANGED, USER, OUTFIT].some(p => f.paths.includes(p)));
});

test('a file the release no longer lists is asked from the new control host, never the old one that still has it', t => {
  const { v1, v2 } = pair(t);
  assert.equal(asked(v1)(RETIRED), `https://v1-1.example/${RETIRED}`);
  assert.equal(routedShard(v2.plan.prefixShards, 'models/reconstructed-c/shader.glsl'), 3, 'its folder still has a file on the old host');
  assert.equal(asked(v2)(RETIRED), `https://v2-0.example/${RETIRED}`);
  assert.ok(!v2.plan.shards[0].paths.includes(RETIRED), 'so it is a 404');
  // Without the check, one folder route would be enough to bring the old file back.
  const careless = structuredClone(v2.plan); careless.prefixShards['models/reconstructed-c/'] = 3;
  for (const p of [RETIRED, ...Object.keys(careless.prefixShards).filter(p => p.endsWith('.bin') || p.endsWith('.glsl'))]) delete careless.prefixShards[p];
  for (const p of [CHANGED, USER, OUTFIT]) careless.prefixShards[p] = 1;
  validateShardPlan(careless);
  assert.throws(() => validateShardPlan(careless, { previous: [v1.plan] }), new RegExp(`old file on a frozen host: ${RETIRED}`));
});

test('the control folder comes only from the new control host, even when nothing in it changed', t => {
  const l = lab(t), v1 = l.plan('v1', FIRST()), v2 = l.plan('v2', FIRST(), [asPrevious(v1)]), now = asked(v2);
  assert.equal(v2.plan.shards.length, 1);
  for (const p of [ASSETS, PAIRS, WRAPS, `${FOLDER}old-index-we-forgot.json`, FOLDER.slice(0, -1)]) assert.equal(now(p), `https://v2-0.example/${p}`);
  assert.ok(v2.plan.frozen.every(f => !f.paths.some(p => p.startsWith(FOLDER))));
  // A file outside that links into the folder would read the old copy beside it, so it is published again.
  const reader = 'models/reconstructed-reader/reader.json', files = () => { const f = FIRST(); f[ASSETS].reader = '../reconstructed-reader/reader.json';
    return { ...f, [reader]: { wraps: '../reconstructed-assemblies-v1/head-wraps.json' } }; };
  const w1 = l.plan('w1', files()), w2 = l.plan('w2', files(), [asPrevious(w1)]);
  assert.equal(asked(w2)(reader), `https://w2-1.example/${reader}`);
  const routed = structuredClone(v2.plan); routed.prefixShards[FOLDER] = 1;
  assert.throws(() => validateShardPlan(routed), /Runtime route misses file/);
  const taken = structuredClone(v2.plan); taken.frozen[0].paths.push(ASSETS);
  assert.throws(() => validateShardPlan(taken), /Control folder on a frozen host/);
});

test('one owner per file: the body has the same address from the app, the meshes and the skins', t => {
  const { v2 } = pair(t), body = `https://v1-0.example/${BODY}`;
  assert.ok(v2.plan.shards[0].paths.includes(BODY), 'the control host has a copy too, which is not the owner');
  assert.equal(asked(v2)(BODY), body);
  for (const index of [ASSETS, PAIRS]) assert.ok(links(v2, index).includes(body), index);
  const split = structuredClone(v2.plan); split.prefixShards[BODY] = 0;
  assert.throws(() => validateShardPlan(split), /Two owners: models\/reconstructed-meshes\/body\.glb is linked on shard 2 and routed to shard 0/);
  // A new body moves for all of them at once.
  const moved = pair(t, { [BODY]: glb('new body') }).v2;
  assert.equal(asked(moved)(BODY), `https://v2-1.example/${BODY}`);
  for (const index of [ASSETS, PAIRS]) assert.ok(links(moved, index).includes(`https://v2-1.example/${BODY}`), index);
});

test('a folder the app reads whole is never split between hosts', t => {
  const same = pair(t).v2;
  for (const p of [CATALOG, ONE]) assert.equal(asked(same)(p), `https://v1-0.example/${p}`);
  assert.equal(asked(same)('models/reconstructed-assembly-v2'), 'https://v1-0.example/models/reconstructed-assembly-v2');
  const two = 'models/reconstructed-assembly-v2/items/two.json';
  for (const [name, changes] of Object.entries({ 'an item added': { [CATALOG]: { formatVersion: 1, items: ['one', 'two'] }, [two]: { mask: '../../reconstructed-b/texture.bin' } },
    'an item removed': { [CATALOG]: { formatVersion: 1, items: [] } } })) {
    const { v2 } = pair(t, changes), now = asked(v2);
    for (const p of [CATALOG, ONE, two, 'models/reconstructed-assembly-v2']) assert.equal(now(p), `https://v2-0.example/${p}`, `${name}: ${p}`);
  }
  const split = structuredClone(same.plan); split.prefixShards[ONE] = 0; split.owners[ONE] = 0;
  assert.throws(() => validateShardPlan(split), /Whole folder is split/);
});

test('the list of folders read whole matches the source', () => {
  const found = new Set(), walk = dir => { for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file);
    else if (/\.tsx?$/.test(entry.name)) for (const [, p] of fs.readFileSync(file, 'utf8').matchAll(/modelUrl\(\s*["'`](models\/reconstructed[^"'`]*)["'`]/g))
      if (!/\.\w+$/.test(p)) found.add(`${p.replace(/\/$/, '')}/`);
  } };
  walk('src');
  assert.deepEqual([...found].sort(), [...WHOLE_FOLDERS].sort());
});

test('every file loads its relative links from the host it is on', t => {
  const { v2 } = pair(t), broken = structuredClone(v2.plan), host = broken.frozen[1];
  for (const f of [...v2.plan.shards.slice(1), ...v2.plan.frozen]) for (const p of f.paths)
    for (const d of v2.plan.nodes[p].dependencies) assert.ok(f.paths.includes(d), `${p} -> ${d}`);
  host.paths = host.paths.filter(p => p !== COMMON);
  assert.throws(() => validateShardPlan(broken), /Broken relative dependency: models\/reconstructed-a\/material\.json/);
});

test('a frozen host is held to the plan it was staged from', t => {
  const { l, v1, v2 } = pair(t), other = l.plan('other', FIRST());
  assert.throws(() => validateShardPlan(v2.plan, { previous: [] }), /needs the plan it was staged from: v1-reconstruction-000/);
  assert.throws(() => validateShardPlan(v2.plan, { previous: [other.plan] }), /needs the plan it was staged from/);
  // A file that differs from the old plan, and one the old host never had.
  const differs = structuredClone(v2.plan); differs.nodes[COMMON].sha256 = digest('something else');
  assert.throws(() => validateShardPlan(differs, { previous: [v1.plan] }), /Frozen file differs from this release/);
  const missing = structuredClone(v2.plan), added = 'models/reconstructed-new/new.bin';
  missing.frozen[1].paths.push(added);
  assert.throws(() => validateShardPlan(missing, { previous: [v1.plan] }), /Frozen host does not hold: models\/reconstructed-new\/new\.bin/);
  // The previous release's hosts file must belong to its plan, and the new hosts file can't redirect a frozen host.
  assert.throws(() => planAssetShards(v2.plan.nodes, { version: 'v2', limits: v2.plan.limits, previous: [{ plan: v1.plan, config: other.config }] }), /exact shard plan/);
  const config = structuredClone(v2.config); config.shards['v1-reconstruction-000'] = { immutable: true, baseUrl: 'https://elsewhere.example/' };
  assert.throws(() => shardHosts(v2.plan, config), /cannot move a frozen host/);
  assert.throws(() => validateShardPlan({ ...v2.plan, formatVersion: 1 }), /Invalid shard plan/, 'tools from before frozen hosts refuse this plan too');
});

test('a third release takes files from both earlier ones, and drops a host once nothing is on it', t => {
  const { l, v1, v2 } = pair(t), files = second({ 'models/reconstructed-third/x.bin': 'x' });
  files[ASSETS].third = '../reconstructed-third/x.bin';
  const v3 = l.plan('v3', files, [asPrevious(v2), asPrevious(v1)]), now = asked(v3), before = asked(v2);
  assert.deepEqual(v3.plan.frozen.map(f => f.name), ['v2-reconstruction-001', 'v1-reconstruction-000', 'v1-reconstruction-001']);
  for (const p of [CHANGED, USER, NEW, BODY, 'models/reconstructed-a/texture.bin']) assert.equal(now(p), before(p), p);
  assert.equal(now(RETIRED), `https://v3-0.example/${RETIRED}`);
  assert.deepEqual(v3.plan.shards[1].paths, ['models/reconstructed-third/x.bin']);
  // Given only v2, files that are still on v1's hosts are published again.
  const later = l.plan('v3b', files, [asPrevious(v2)]);
  assert.deepEqual(later.plan.frozen.map(f => f.name), ['v2-reconstruction-001']);
  assert.ok(later.plan.shards.some(s => s.paths.includes('models/reconstructed-a/texture.bin')));
});

test('planning a release leaves the previous one valid as it was, for a rollback', t => {
  const l = lab(t), v1 = l.plan('v1', FIRST()), plan = JSON.stringify(v1.plan), config = JSON.stringify(v1.config), before = asked(v1)(BODY);
  l.plan('v2', second(), [asPrevious(v1)]);
  assert.equal(JSON.stringify(v1.plan), plan); assert.equal(JSON.stringify(v1.config), config);
  validateShardPlan(v1.plan); assert.equal(asked(v1)(BODY), before);
});

test('the planner routes exactly as the app does', t => {
  const { v2 } = pair(t), now = asked(v2), hosts = shardHosts(v2.plan, v2.config);
  for (const p of [...Object.keys(v2.plan.nodes), RETIRED, 'models/reconstructed-c', 'models/reconstructed-c/none.bin', 'models/reconstructed-unknown/x.bin'])
    if (p.startsWith('models/reconstructed')) assert.equal(now(p), hosts[routedShard(v2.plan.prefixShards, p)] + p);
  // models/reconstructed/ is a folder of its own and can be routed; a bare prefix still can't.
  assert.deepEqual(parseReconstructionRoutes({ 'models/reconstructed/': 'https://a.example' }), { 'models/reconstructed/': 'https://a.example/' });
  assert.throws(() => parseReconstructionRoutes({ 'models/reconstructed-': 'https://a.example' }), /Invalid reconstruction route prefix/);
});
