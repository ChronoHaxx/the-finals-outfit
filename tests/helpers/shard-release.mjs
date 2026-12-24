// Small made-up releases for the shard tests: real files in a temporary folder, planned, staged and answered by the same
// code as a real release, on hosts that exist only in `serve`.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { planAssetShards, readAssetGraph, digest, CONTROL_FILES } from '../../scripts/lib/asset-shards.mjs';

export const FOLDER = 'models/reconstructed-assemblies-v1/', ASSETS = `${FOLDER}assets.json`, PAIRS = `${FOLDER}skin-pairs.json`;
export const WRAPS = `${FOLDER}head-wraps.json`, CATALOG = 'models/reconstructed-assembly-v2/catalog.json';
export const ONE = 'models/reconstructed-assembly-v2/items/one.json', BODY = 'models/reconstructed-meshes/body.glb';
export const OUTFIT = 'models/reconstructed-c/outfit.json'; // two links from c's texture
export const COMMON = 'models/shared/common.bin', RETIRED = 'models/reconstructed-c/retired.bin';
const limits = { maxFiles: 14, reservedFiles: 3, maxFileBytes: 25 * 1024 * 1024 };

export function glb(note) {
  let json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, extras: { note } }));
  json = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 32)]);
  const out = Buffer.alloc(20 + json.length + 512);
  out.writeUInt32LE(0x46546c67); out.writeUInt32LE(2, 4); out.writeUInt32LE(out.length, 8);
  out.writeUInt32LE(json.length, 12); out.writeUInt32LE(0x4e4f534a, 16); json.copy(out, 20);
  return out;
}

// Release 1. The indexes link to the body twice, like the real skins and meshes. Families a, b and c each have a material
// with its own files and one shared file; the assembly folder and the head wraps are read whole or by relative links.
export const FIRST = () => ({
  [ASSETS]: { meshes: { body: '../reconstructed-meshes/body.glb' }, retired: '../reconstructed-c/retired.bin', outfit: '../reconstructed-c/outfit.json',
    materials: Object.fromEntries(['a', 'b', 'c'].map(id => [`/Game/${id}`, `../reconstructed-${id}/material.json`])) },
  [PAIRS]: { items: { skin: { body: '../reconstructed-meshes/body.glb' } } },
  [WRAPS]: { cage: '../reconstructed-wraps/cage.bin' }, 'models/reconstructed-wraps/cage.bin': 'cage',
  [CATALOG]: { formatVersion: 1, items: ['one'] }, [ONE]: { mask: '../../reconstructed-b/texture.bin' },
  [BODY]: glb('body'), [COMMON]: 'shared', [RETIRED]: 'retired', [OUTFIT]: { material: 'material.json' },
  ...Object.fromEntries(['a', 'b', 'c'].flatMap(id => [
    [`models/reconstructed-${id}/material.json`, { shader: 'shader.glsl', textures: ['texture.bin', '../shared/common.bin'] }],
    [`models/reconstructed-${id}/shader.glsl`, `shader ${id}`], [`models/reconstructed-${id}/texture.bin`, `texture ${id}`]])),
});

export function shardLab() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'finals-release-')), served = new Map(), requests = [];
  const write = (file, bytes) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, bytes); };
  const bytesOf = value => typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value);

  // files: { path: content }. Hosts are named after the release and the shard: https://v1-0.example/
  function plan(version, files, previous = [], options = {}) {
    const source = path.join(root, version, 'public');
    for (const [p, value] of Object.entries(files)) write(path.join(source, p), bytesOf(value));
    const controls = CONTROL_FILES.filter(p => files[p]), nodes = readAssetGraph(source, [...controls, WRAPS, CATALOG, BODY]);
    const made = planAssetShards(nodes, { version, limits, requiredRoots: [...controls, WRAPS, CATALOG, BODY], previous, ...options });
    const config = { planSha256: digest(JSON.stringify(made)), shards: Object.fromEntries(made.shards.map(s =>
      [s.name, { immutable: true, baseUrl: `https://${version}-${s.id}.example/`, manifestSha256: digest(`${version} ${s.name}`) }])) };
    return { version, source, plan: made, config, files };
  }
  // Leaves first, then the indexes, as in a real release; every staged folder goes on its host.
  function stage(release, args = []) {
    const planFile = path.join(root, release.version, 'plan.json'), hostsFile = path.join(root, release.version, 'hosts.json');
    write(planFile, JSON.stringify(release.plan)); write(hostsFile, JSON.stringify(release.config));
    for (const shard of [...release.plan.shards].reverse()) {
      const out = path.join(root, release.version, `staged-${shard.id}`);
      const run = spawnSync(process.execPath, ['scripts/stage-asset-shard.mjs', planFile, String(shard.id), '--hosts', hostsFile, ...args],
        { encoding: 'utf8', env: { ...process.env, ASSET_SOURCE_DIR: release.source, ASSET_SHARD_OUT: out } });
      if (run.status !== 0) throw new Error(run.stderr);
      release.config.shards[shard.name].manifestSha256 = digest(fs.readFileSync(path.join(out, 'manifest.json')));
      served.set(`${release.version}-${shard.id}.example`, out);
    }
    write(hostsFile, JSON.stringify(release.config));
    return { ...release, planFile, hostsFile };
  }
  const serve = async (input, init) => {
    const url = new URL(input), folder = served.get(url.hostname), file = folder && path.join(folder, url.pathname);
    requests.push(`${init?.method ?? 'GET'} ${url.href}`);
    return file && fs.existsSync(file) ? new Response(init?.method === 'HEAD' ? null : fs.readFileSync(file)) : new Response('missing', { status: 404 });
  };
  return { root, served, requests, plan, stage, serve, clean: () => fs.rmSync(root, { recursive: true, force: true }) };
}
export const asPrevious = release => ({ plan: release.plan, config: release.config });
