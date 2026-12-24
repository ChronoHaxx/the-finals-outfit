// The check before a release goes live: every file it takes from an earlier release's host is there, and a random sample has
// the planned bytes. Made-up releases on a local server; the command is run as in a real release.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { checkFrozenFiles, spreadSample } from '../scripts/lib/frozen-files.mjs';
import { shardLab, listen, asPrevious, FIRST, ASSETS, BODY, COMMON } from './helpers/shard-release.mjs';

async function released(t, answer) {
  let lab;
  const server = await listen(() => lab.served, answer);
  lab = shardLab({ origin: server.origin });
  t.after(() => { server.close(); lab.clean(); });
  const files = FIRST(); files[ASSETS].extra = '../reconstructed-new/x.bin'; files['models/reconstructed-new/x.bin'] = 'x';
  const one = lab.stage(lab.plan('v1', FIRST()), ['--gzip-meshes']), two = lab.stage(lab.plan('v2', files, [asPrevious(one)]), ['--gzip-meshes']);
  server.asked.length = 0;
  const count = two.plan.frozen.reduce((sum, f) => sum + f.paths.length, 0);
  return { lab, server, two, count, waits: [], onOld: p => path.join(lab.served.get(`v1-${two.plan.frozen.find(f => f.paths.includes(p)).shard.slice(-1)}`), p) };
}
const run = (r, options = {}) => checkFrozenFiles(r.two.plan, { sample: 500, wait: ms => { r.waits.push(ms); return Promise.resolve(); }, ...options });
const kept = 'models/reconstructed-a/shader.glsl';

test('asks for every reused file by header only, then hashes a sample that covers each host and file type', async t => {
  const r = await released(t), report = await run(r, { sample: 8 });
  assert.deepEqual(report.problems, []);
  const heads = r.server.asked.filter(line => line.startsWith('HEAD'));
  assert.equal(heads.length, r.count); assert.equal(new Set(heads).size, r.count); assert.equal(report.files, r.count);
  assert.ok(!r.server.asked.some(line => line.includes('/v2-') || line.includes('reconstructed-assemblies-v1')), 'only the earlier hosts, never their indexes');
  const groups = new Set(r.two.plan.frozen.flatMap(f => f.paths.map(p => `${f.name} ${p.split('.').pop()}`)));
  assert.deepEqual(Object.keys(report.sampled).sort(), [...groups].sort());
  assert.ok(Object.values(report.sampled).reduce((a, b) => a + b) >= 8);
  assert.deepEqual(r.waits, []);
});

test('the sample is random, spread, and never smaller than asked while files last', () => {
  const frozen = [{ name: 'big', paths: Array.from({ length: 400 }, (_, i) => `a/${i}.bin`).concat('a/one.glb') }, { name: 'small', paths: ['b/1.json', 'b/2.json'] }];
  const pick = () => spreadSample(frozen, 200).map(({ host, path }) => `${host.name} ${path}`), first = pick();
  assert.ok(first.length >= 200 && new Set(first).size === first.length);
  for (const must of ['big a/one.glb', 'small b/1.json', 'small b/2.json']) assert.ok(first.includes(must));
  assert.notDeepEqual(pick().sort(), first.sort());
  assert.equal(spreadSample(frozen, 9999).length, 403);
});

test('a missing file is reported, but only after the retries', async t => {
  const r = await released(t); fs.rmSync(r.onOld(kept));
  const { problems } = await run(r, { sample: 0 }); // the header pass alone
  assert.match(problems[0], new RegExp(`missing on v1-reconstruction-00\\d: ${kept} \\(HTTP 404\\)`));
  assert.equal(r.server.asked.filter(line => line.startsWith('HEAD') && line.endsWith(kept)).length, 4);
  assert.deepEqual(r.waits.slice(0, 3), [2_000, 10_000, 30_000]);
});

test('a server that stumbles is asked again, not reported', async t => {
  let stumbles = 0;
  const r = await released(t, (request, response) => {
    if (request.method !== 'HEAD' || !request.url.endsWith(kept) || stumbles >= 2) return false;
    if (stumbles++) response.writeHead(429).end(); else request.socket.destroy(); // a dropped connection, then "too many requests"
    return true;
  });
  assert.deepEqual((await run(r)).problems, []); assert.equal(stumbles, 2);
});

test('a page in place of the file, other bytes, or another deployment all fail', async t => {
  let page = false;
  const r = await released(t, (request, response) => page && request.url.endsWith(kept) && !!response.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>'));
  page = true; assert.match((await run(r, { sample: 0 })).problems[0], /answered with a page, not the file/); page = false;
  for (const file of [COMMON, BODY]) { // BODY is published compressed
    const bytes = fs.readFileSync(r.onOld(file)); fs.writeFileSync(r.onOld(file), Buffer.concat([bytes, Buffer.from('!')]));
    assert.match((await run(r)).problems.join('\n'), new RegExp(`other bytes on v1-reconstruction-00\\d: ${file}`));
    fs.writeFileSync(r.onOld(file), bytes);
  }
  r.server.asked.length = 0;
  fs.appendFileSync(path.join(r.lab.served.get('v1-1'), 'manifest.json'), ' ');
  assert.deepEqual((await run(r)).problems, ['v1-reconstruction-001: its manifest is not the pinned one']);
  assert.ok(!r.server.asked.some(line => line.startsWith('HEAD')), 'no file is worth asking for then');
});

test('the command goes on where a stopped run was, and writes a report only when everything passed', async t => {
  let slow = true, seen = 0, stop;
  const r = await released(t, request => { if (slow && request.method === 'HEAD' && ++seen > 6) { stop?.(); return true; } return false; }); // never answers
  const report = path.join(r.lab.root, 'report.json'), command = () => {
    const child = spawn(process.execPath, ['scripts/check-frozen-files.mjs', r.two.planFile, report, '--at-once', '2', '--retry-seconds', '0,0'], { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = ''; for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { text += data; });
    return { child, finished: new Promise(resolve => child.on('close', code => resolve({ code, text }))) };
  };
  const heads = () => new Set(r.server.asked.filter(line => line.startsWith('HEAD')));
  const first = command(); stop = () => first.child.kill('SIGKILL'); await first.finished;
  assert.ok(!fs.existsSync(report));
  // Killed in the middle of writing a line: that piece must not count as a file found.
  fs.appendFileSync(`${report}.found`, `v1-reconstruction-001 ${kept.slice(0, -2)}`);
  slow = false; const bytes = fs.readFileSync(r.onOld(kept)), before = fs.readFileSync(`${report}.found`, 'utf8').split('\n').length - 2;
  assert.ok(before > 0 && before < r.count);
  fs.rmSync(r.onOld(kept)); r.server.asked.length = 0;
  const second = await command().finished;
  assert.equal(second.code, 1); assert.match(second.text, /FAILED: \d+ problem.*Do not point the site at this release/s); assert.ok(!fs.existsSync(report));
  assert.equal(heads().size, r.count - before, 'only the files the first run had not found');
  fs.writeFileSync(r.onOld(kept), bytes); r.server.asked.length = 0;
  const third = await command().finished;
  assert.equal(third.code, 0, third.text); assert.match(third.text, new RegExp(`all ${r.count} files are there`));
  assert.equal(heads().size, 1);
  const keys = new Set(r.two.plan.frozen.flatMap(f => f.paths.map(p => `${f.name} ${p}`))), recorded = fs.readFileSync(`${report}.found`, 'utf8').split('\n').slice(1, -1);
  assert.deepEqual(new Set(recorded), keys, 'the record holds whole lines only');
  assert.deepEqual(JSON.parse(fs.readFileSync(report)).problems, []);
  assert.notEqual((await command().finished).code, 0, 'a finished report is never overwritten');
});
