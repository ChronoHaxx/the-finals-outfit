// Predict the next release's plan diff WITHOUT the planner's full read (~18 GB, hashed).
// Also writes the two lists mirror-source.mjs can copy: OUT.paths.txt, every file the release needs, and OUT.publish.txt,
// only those its new hosts will hold when unchanged files stay on the earlier ones (the planner's rules, asset-shards.mjs).
//
//   node predict-diff.mjs PREVIOUS_PLAN PUBLIC_DIR OUT.json     (from the repo root)
//
// The previous plan already holds every file's dependencies. Only the control indexes are read again, then the walk
// opens just the files the previous plan did not have (new JSON whole; a new GLB's JSON chunk; everything else is only
// stat'ed). Same dependency rules as the planner (scripts/lib/reconstruction-assets.mjs, asset-shards.mjs readAssetGraph).
//
// What it cannot see: a file of the previous plan whose bytes changed in place. The real plan hashes everything and
// gate.py reads that plan, so this is an estimate and a source for the expected lists, never the gate itself.
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [planPath, publicDir, out] = process.argv.slice(2);
if (!out) throw new Error('usage: predict-diff.mjs PREVIOUS_PLAN PUBLIC_DIR OUT.json');
const pathsOut = out.replace(/\.json$/, '') + '.paths.txt', publishOut = pathsOut.replace('.paths.', '.publish.');
for (const file of [out, pathsOut, publishOut]) if (existsSync(file)) throw new Error(`refusing to overwrite ${file}`);
const lib = name => import(pathToFileURL(resolve('scripts/lib', name)).href);
const { collectAssetCompanions, reconstructionDependencies, RECONSTRUCTION_ROOTS, OPTIONAL_RECONSTRUCTION_ROOTS } = await lib('reconstruction-assets.mjs');
const { catalogAssetSources, collectAssetRefs } = await lib('asset-refs.mjs');
const { isReconstructionPath } = await import(pathToFileURL(resolve('src/lib/asset-routing.mjs')).href);
const { CONTROL_FILES, WHOLE_FOLDERS, dependencyPath } = await lib('asset-shards.mjs');

const old = JSON.parse(readFileSync(planPath, 'utf8'));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const nodes = {}, controls = {}, opened = { json: 0, glb: 0, stat: 0 };
const deps = (json, rel) => [...reconstructionDependencies(json, rel)].map(p => dependencyPath(rel, p));

function readGlbJson(file, rel) {
  const fd = openSync(file, 'r');
  try {
    const head = Buffer.alloc(20);
    readSync(fd, head, 0, 20, 0);
    if (head.readUInt32LE(0) !== 0x46546c67 || head.readUInt32LE(8) !== statSync(file).size) throw new Error(`Invalid GLB: ${rel}`);
    const chunk = Buffer.alloc(head.readUInt32LE(12));
    readSync(fd, chunk, 0, chunk.length, 20);
    return JSON.parse(chunk.toString('utf8').trim());
  } finally { closeSync(fd); }
}

function read(rel) {
  const file = resolve(publicDir, rel);
  if (!existsSync(file)) throw new Error(`Missing asset: ${rel}`);
  if (rel.endsWith('.json')) {
    const bytes = readFileSync(file); opened.json++;
    return { bytes: bytes.length, sha256: sha(bytes), dependencies: deps(JSON.parse(bytes.toString('utf8')), rel) };
  }
  opened.stat++;
  const bytes = statSync(file).size;
  if (!rel.endsWith('.glb')) return { bytes, dependencies: [] };
  opened.glb++;
  const json = readGlbJson(file, rel);
  const uris = [...(json.buffers ?? []), ...(json.images ?? [])].map(r => r.uri).filter(u => u && !u.startsWith('data:'));
  return { bytes, dependencies: [...new Set([...deps(json, rel), ...uris.map(u => dependencyPath(rel, u))])] };
}

// The planner also starts from every reconstruction file the catalogue names itself (body paints, make-up, tattoos).
const catalog = [...collectAssetRefs(catalogAssetSources(JSON.parse(readFileSync('src/data/items.json', 'utf8')), resolve('.')))]
  .filter(isReconstructionPath);
const roots = [...RECONSTRUCTION_ROOTS, ...OPTIONAL_RECONSTRUCTION_ROOTS.filter(p => existsSync(resolve(publicDir, p))),
  ...catalog, ...collectAssetCompanions(publicDir, catalog)];
const queue = [...roots, ...CONTROL_FILES.filter(p => existsSync(resolve(publicDir, p)))];
while (queue.length) {
  const rel = queue.pop();
  if (nodes[rel]) continue;
  const control = CONTROL_FILES.includes(rel);
  const node = control || !old.nodes[rel] ? read(rel) : old.nodes[rel];
  if (control) controls[rel] = { before: old.nodes[rel]?.sha256 ?? null, after: node.sha256, bytes: node.bytes };
  nodes[rel] = node;
  queue.push(...node.dependencies);
}

const rows = paths => paths.sort().map(p => ({ path: p, bytes: (nodes[p] ?? old.nodes[p]).bytes }));
const added = rows(Object.keys(nodes).filter(p => !old.nodes[p]));
const removed = rows(Object.keys(old.nodes).filter(p => !nodes[p]));
const changed = Object.entries(controls).filter(([, c]) => c.before && c.before !== c.after).map(([p]) => p);
// The control: the indexes, their folder, the required roots and what those load. A folder the app reads whole joins it
// when its listing changed. The leaf: new files and what they load by relative link, old files included.
const publish = new Set(), add = p => { if (!publish.has(p)) { publish.add(p); if (!CONTROL_FILES.includes(p)) nodes[p].dependencies.forEach(add); } };
const folder = CONTROL_FILES[0].slice(0, CONTROL_FILES[0].lastIndexOf('/') + 1);
const moved = WHOLE_FOLDERS.filter(f => [...added, ...removed].some(row => row.path.startsWith(f)));
[...CONTROL_FILES, ...RECONSTRUCTION_ROOTS, ...OPTIONAL_RECONSTRUCTION_ROOTS].filter(p => nodes[p]).forEach(add);
Object.keys(nodes).filter(p => p.startsWith(folder) || moved.some(f => p.startsWith(f))).forEach(add);
added.forEach(row => add(row.path));
const total = list => list.reduce((s, r) => s + r.bytes, 0);
const report = { formatVersion: 1, previousPlan: old.version, at: new Date().toISOString(), controls, opened,
  files: { previous: Object.keys(old.nodes).length, next: Object.keys(nodes).length },
  publish: { files: publish.size, bytes: [...publish].reduce((s, p) => s + nodes[p].bytes, 0) },
  bytes: { next: Object.values(nodes).reduce((s, n) => s + n.bytes, 0), added: total(added), removed: total(removed) },
  added, changed, removed };
writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
writeFileSync(publishOut, [...publish].sort().join('\n') + '\n');
writeFileSync(pathsOut, Object.keys(nodes).sort().join('\n') + '\n');
console.log(JSON.stringify({ ...report, added: added.length, removed: removed.length }, null, 1));
