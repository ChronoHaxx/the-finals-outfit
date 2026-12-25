import { gunzipSync } from 'node:zlib';
import { digest, frozenSources, routedShard, shardHosts, validateShardPlan } from './asset-shards.mjs';
import { isReconstructionPath, joinBase } from '../../src/lib/asset-routing.mjs';

// A manifest row against a planned file. A gzip-published mesh pins its source in the row; anything else is the source.
const isSource = (row, node) => (row.encoding ? row.sourceSha256 : row.sha256) === node.sha256
  && (row.encoding ? row.sourceBytes : row.bytes) === node.bytes;

// What each host must say about itself. A host this release published carries this plan's hash. A frozen host was staged
// from an earlier plan and keeps saying so: its hash, version, shard name and file list are held to that plan, whose hash
// the new plan pins (and the hosts file pins the new plan). `used` is what this release takes from the host.
function expectedHosts(plan, config, previous) {
  const sources = frozenSources(plan, previous);
  return [
    ...plan.shards.map(shard => ({ id: shard.id, name: shard.name, pinned: config.shards[shard.name].manifestSha256,
      planSha256: config.planSha256, source: plan, shard, used: shard.paths })),
    ...(plan.frozen ?? []).map(f => ({ id: f.id, name: f.name, pinned: f.manifestSha256, planSha256: f.planSha256,
      source: sources.get(f.id).plan, shard: sources.get(f.id).shard, used: f.paths, frozen: true })),
  ];
}

// `previous`: the plans the frozen hosts were staged from. A plan without frozen hosts needs none.
export async function verifyShardRelease(plan, config, fetcher = fetch, { previous = [] } = {}) {
  validateShardPlan(plan, { previous });
  const hosts = shardHosts(plan, config, { requireAll: true }), report = [];
  for (const { id, name, pinned, planSha256, source: from, shard, used, frozen } of expectedHosts(plan, config, previous)) {
    if (!/^[a-f0-9]{64}$/.test(pinned ?? '')) throw new Error(`Pin the staged manifest hash: ${name}`);
    const url = joinBase(hosts[id], 'manifest.json');
    const response = await fetcher(url);
    if (response.status !== 200) throw new Error(`Manifest HTTP ${response.status}: ${url}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (digest(bytes) !== pinned) throw new Error(`Hosted manifest differs from staged bytes: ${name}`);
    const manifest = JSON.parse(bytes);
    if (manifest.formatVersion !== 2 || manifest.planSha256 !== planSha256 || manifest.shard !== shard.name
      || manifest.version !== from.version || manifest.count !== shard.paths.length
      || JSON.stringify(manifest.paths) !== JSON.stringify(shard.paths)
      || JSON.stringify(manifest.reconstructionPaths) !== JSON.stringify(shard.paths))
      throw new Error(`Hosted shard membership differs from plan: ${name}`);
    if (Object.keys(manifest.files ?? {}).length !== shard.paths.length) throw new Error(`Invalid file manifest: ${name}`);
    for (const path of shard.paths) {
      const row = manifest.files[path];
      if (!/^[a-f0-9]{64}$/.test(row?.sha256 ?? '') || !Number.isInteger(row.bytes) || row.bytes < 0
        || row.bytes > from.limits.maxFileBytes) throw new Error(`Invalid hosted file metadata: ${path}`);
      if (row.encoding !== undefined && (row.encoding !== 'gzip' || !path.endsWith('.glb') || from.controls.includes(path)))
        throw new Error(`Unsupported hosted encoding: ${path}`);
      if (!from.controls.includes(path) && !isSource(row, from.nodes[path])) throw new Error(`Hosted file differs from planned source: ${path}`);
    }
    // Fail closed on what this release takes from an earlier host: listed there, and the bytes this release planned.
    if (frozen) for (const path of used) {
      if (!manifest.files[path] || from.controls.includes(path)) throw new Error(`Frozen host does not hold: ${path}`);
      if (!isSource(manifest.files[path], plan.nodes[path])) throw new Error(`Frozen file differs from this release: ${path}`);
    }
    // All roots plus deterministic representatives of each dependency type. The
    // exact staged manifest is exhaustive; downloads are explicitly a spot check.
    const sample = new Set(frozen ? [] : plan.requiredRoots.filter(p => used.includes(p)));
    for (const extension of [/\.json$/, /\.glsl$/, /\.bin$/, /\.glb$/, /\.(png|webp)$/]) {
      const matches = used.filter(p => extension.test(p));
      for (const p of [matches[0], matches.at(-1)]) if (p) sample.add(p);
    }
    const sampled = [];
    for (const path of sample) {
      const response = await fetcher(joinBase(hosts[id], path));
      if (response.status !== 200) throw new Error(`Asset HTTP ${response.status}: ${path}`);
      const bytes = Buffer.from(await response.arrayBuffer()), expected = manifest.files[path];
      if (bytes.length !== expected.bytes || digest(bytes) !== expected.sha256) throw new Error(`Hosted asset bytes differ: ${path}`);
      if (expected.encoding === 'gzip') {
        let source;
        try { source = gunzipSync(bytes); } catch { throw new Error(`Hosted gzip mesh does not decompress: ${path}`); }
        if (digest(source) !== plan.nodes[path].sha256) throw new Error(`Hosted gzip mesh differs from planned source: ${path}`);
      }
      if (!frozen && plan.controls.includes(path)) {
        // A leaf may be republished with identical bytes at a new immutable URL.
        // Membership/hash checks alone cannot detect an old control index still
        // pointing at the previous host while direct runtime routes use the new
        // one. The fitted-body URL contract requires those identities to agree.
        const found = new Set();
        const walk = value => {
          if (typeof value === 'string' && /\.(json|glsl|bin|glb|gltf|png|webp|jpg|jpeg|ktx2)$/i.test(value))
            found.add(new URL(value, joinBase(hosts[id], path)).href);
          else if (value && typeof value === 'object') Object.values(value).forEach(walk);
        };
        walk(JSON.parse(bytes));
        const canonical = plan.nodes[path].dependencies.map(p => joinBase(hosts[plan.owners[p]], p)).sort();
        if (JSON.stringify([...found].sort()) !== JSON.stringify(canonical))
          throw new Error(`Control index and runtime host mapping disagree; restage shard 0: ${path}`);
      }
      sampled.push(path);
    }
    report.push({ shard: name, baseUrl: hosts[id], manifestSha256: pinned,
      ...(frozen ? { frozen: true, planSha256, usedFiles: used.length } : {}), declaredFiles: shard.paths.length, sampled });
  }
  // A file this release dropped is still on its earlier host, so its route leads to a new one, which must answer 404. A
  // Pages site without a 404.html answers a missing path with its index page and a 200, which the app would take for the file.
  const dropped = [...new Set((plan.frozen ?? []).flatMap(f => frozenSources(plan, previous).get(f.id).shard.paths))]
    .filter(path => !plan.nodes[path] && isReconstructionPath(path));
  for (const path of dropped) {
    const url = joinBase(hosts[routedShard(plan.prefixShards, path)], path), response = await fetcher(url, { method: 'HEAD' });
    if (response.status !== 404) throw new Error(`Dropped file must be a 404, got HTTP ${response.status}: ${url}`);
  }
  return { planSha256: config.planSha256, ...(plan.frozen ? { droppedFiles: dropped.length } : {}), verifiedAt: new Date().toISOString(), shards: report,
    scope: 'Exact staged manifest and planned membership/hashes, with downloaded representative files. Not an exhaustive byte download or physical-device acceptance.' };
}
