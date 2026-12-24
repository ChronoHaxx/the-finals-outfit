// The release gate (_docs/release-2026-12-24/gate.py), run as a command on a made-up release. The planner trusts a date
// listing instead of reading unchanged files, so the gate must refuse a listing about another plan, folder or time.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { digest } from '../scripts/lib/asset-shards.mjs';
import { shardLab, asPrevious, FIRST, ASSETS, PAIRS } from './helpers/shard-release.mjs';

const PYTHON = process.platform === 'win32' ? 'python' : 'python3', NEW = 'models/reconstructed-new/x.bin', SINCE = '2026-12-01T12:46:07Z';

function release(t) {
  const lab = shardLab(); t.after(lab.clean);
  const put = (file, value) => { const at = path.join(lab.root, file); fs.mkdirSync(path.dirname(at), { recursive: true });
    fs.writeFileSync(at, typeof value === 'string' ? value : JSON.stringify(value)); return at; };
  const hosted = made => { for (const [i, s] of made.plan.shards.entries()) made.config.shards[s.name].baseUrl = `https://1111111${i}.example/`; return made; };
  const files = FIRST(); files[ASSETS].extra = '../reconstructed-new/x.bin'; files[NEW] = 'x';
  const v1 = hosted(lab.plan('v1', FIRST())), v2 = lab.plan('v2', files, [asPrevious(v1)]), list = `public/${NEW}\n`;
  const previousPlan = put('v1-plan.json', v1.plan), source = v2.source.replaceAll('\\', '/');
  fs.copyFileSync('_docs/release-2026-12-24/gate.py', put('record/gate.py', ''));
  put('record/lists/new.txt', list); put('record/expected-lists.tsv', `${NEW}\tnew\t1\n`);
  put('record/release.json', { name: 'v2', source, previous: { plan: previousPlan, hashedFrom: SINCE, hosts: { a: '11111110', b: '11111111' } },
    controls: { [ASSETS]: v2.plan.nodes[ASSETS].sha256 }, lists: [{ name: 'new', file: 'new.txt', rows: 1, sha256: digest(list) }],
    rewrites: [ASSETS], removals: {}, superseded: {}, republished: {} });
  const diff = put('diff.json', { added: [NEW], changed: [ASSETS], removed: [] });
  const listing = { formatVersion: 1, plan: digest(fs.readFileSync(previousPlan)), publicDir: source, since: SINCE, at: '2026-12-24T18:00:00Z',
    folders: 9, allFolders: 9, checked: Object.keys(v1.plan.nodes).length - 2, changed: [], touched: [] };
  const run = (...args) => { const made = spawnSync(PYTHON, ['-I', path.join(lab.root, 'record/gate.py'), ...args], { encoding: 'utf8' });
    assert.equal(made.error, undefined); return { status: made.status, text: made.stdout + made.stderr }; };
  return { v2, listing, early: change => run('--listing', put('listing.json', { ...listing, ...change })),
    full: ({ change = {}, plan = v2.plan, mode = 'listed' } = {}) =>
      run(put('plan.json', plan), diff, mode, ...(mode === 'listed' ? [put('listing.json', { ...listing, ...change })] : [])), run, diff, put };
}

test('the gate passes a release as release.json describes it', t => {
  const r = release(t);
  for (const { status, text } of [r.early({}), r.full()]) assert.equal(status, 0, text);
  assert.match(r.full().text, /files stay on 11111110, 11111111; 1 go to the new leaf[^]*GATE PASS/);
  assert.equal(r.early({ publicDir: r.listing.publicDir.replaceAll('/', '\\').toUpperCase() }).status, 0, 'the same folder, written another way');
});

for (const [name, change, message] of [
  ['a later "since", which would hide edits made before it', { since: '2026-12-20T00:00:00Z' }, /listing since: 2026-12-20T00:00:00Z, expected 2026-12-01T12:46:07Z/],
  ['no "since"', { since: undefined }, /listing since: None/],
  ['another folder, such as the copy on C:', { publicDir: 'C:/work/copy/public' }, /listing publicDir: c:\/work\/copy\/public, expected/],
  ['another plan', { plan: '0'.repeat(64) }, /listing plan: 0000/],
  ['only some folders', { folders: 3 }, /listing covers 3 of 9 folders/],
]) test(`the gate refuses a listing with ${name}, before the copy and again with the plan`, t => {
  const r = release(t);
  for (const { status, text } of [r.early(change), r.full({ change })]) { assert.equal(status, 1, text); assert.match(text, message); assert.doesNotMatch(text, /GATE PASS/); }
});

test('the real gate cannot be run without saying how unchanged files were checked', t => {
  const r = release(t), plan = r.put('plan.json', r.v2.plan);
  for (const args of [[plan, r.diff], [plan, r.diff, 'listed'], [plan, r.diff, 'trusted', 'x']]) { const { status, text } = r.run(...args); assert.equal(status, 1); assert.match(text, /FAIL give the mode/); }
  assert.equal(r.full({ mode: 'read' }).status, 0);
});

test('the gate refuses a file on the wrong host', t => {
  const r = release(t), changed = edit => { const plan = structuredClone(r.v2.plan); edit(plan); return r.full({ plan }); };
  const kept = 'models/reconstructed-a/shader.glsl';
  for (const [edit, message] of [
    [plan => { plan.owners[NEW] = 2; }, /new file left on an old host: models\/reconstructed-new\/x\.bin/],
    [plan => { plan.owners[kept] = 1; }, /published again, though unchanged: models\/reconstructed-a\/shader\.glsl/],
    [plan => { plan.frozen[0].baseUrl = 'https://22222222.example/'; }, /frozen host is not one of v21's: 22222222/],
    [plan => { delete plan.frozen; }, /v21 host is not used/],
  ]) { const { status, text } = changed(edit); assert.equal(status, 1, text); assert.match(text, message); }
  assert.match(r.full({ mode: 'upload' }).text, /a full release must not use earlier hosts/);
  assert.ok(r.v2.plan.controls.includes(PAIRS));
});
