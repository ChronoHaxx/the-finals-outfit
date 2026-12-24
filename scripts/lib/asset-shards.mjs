import { readFileSync, statSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, relative, isAbsolute, posix } from 'node:path';
import { PAGES_FREE } from './stage-selection.mjs';
import { reconstructionDependencies, RECONSTRUCTION_ROOTS, OPTIONAL_RECONSTRUCTION_ROOTS } from './reconstruction-assets.mjs';
import { isReconstructionPath, joinBase, parseReconstructionRoutes } from '../../src/lib/asset-routing.mjs';

export const CONTROL_FILES = ['assets.json', 'skin-pairs.json', 'supported-items.json', 'face-cosmetics.json']
  .map(name => `models/reconstructed-assemblies-v1/${name}`);
// Folders the app addresses whole: modelUrl(folder) + '/file'. A route for one file inside them would never be asked, so
// each must live on one host with nothing older beside it. tests/asset-shards.test.mjs checks this list against src/.
export const WHOLE_FOLDERS = ['models/reconstructed-assemblies-v1/', 'models/reconstructed-assembly-v2/'];
export const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sorted = values => [...values].sort();
const union = (a, b) => new Set([...a, ...b]);
const folderOf = p => p.slice(0, p.lastIndexOf('/') + 1);
const sameFile = (a, b) => !!a && !!b && a.sha256 === b.sha256 && a.bytes === b.bytes;

// The shard a runtime request for this path reaches: the longest route wins, no route means shard 0 (RECONSTRUCTION_BASE).
// Same rule as modelBase in src/lib/asset-routing.mjs, without scanning every route for every file.
export function routedShard(prefixShards, p) {
  if (Object.hasOwn(prefixShards, p)) return prefixShards[p];
  for (let cut = `${p}/`.lastIndexOf('/'); cut > 0; cut = p.lastIndexOf('/', cut - 1)) {
    const folder = `${p.slice(0, cut)}/`;
    if (Object.hasOwn(prefixShards, folder)) return prefixShards[folder];
  }
  return 0;
}

export function dependencyPath(parent, value) {
  const target = posix.normalize(posix.join(posix.dirname(parent), value));
  if (target === '..' || target.startsWith('../') || target.startsWith('/')) throw new Error(`Asset escapes public/: ${value}`);
  return target;
}

// The plan pins bytes as well as topology; staging refuses a changed extraction.
// GLB buffers/images with external URIs are included, not assumed embedded.
// known(path) may answer with a previous plan's entry; that file is then neither opened nor hashed. Only
// scripts/lib/unchanged-files.mjs may vouch for one.
export function readAssetGraph(publicDir, roots, { onProgress, onRead, known } = {}) {
  const root = resolve(publicDir), nodes = {};
  let count = 0, totalBytes = 0;
  function add(rel) {
    if (nodes[rel]) return;
    const file = resolve(root, rel), local = relative(root, file);
    if (local === '..' || local.startsWith('..\\') || local.startsWith('../') || isAbsolute(local))
      throw new Error(`Asset escapes public/: ${rel}`);
    const kept = known?.(rel);
    if (kept) {
      nodes[rel] = { bytes: kept.bytes, sha256: kept.sha256, dependencies: [...kept.dependencies] };
      kept.dependencies.forEach(add);
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) throw new Error(`Missing asset: ${rel}`);
    const bytes = readFileSync(file); let json;
    onRead?.(bytes.length);
    if (/\.(json|gltf)$/i.test(rel)) json = JSON.parse(bytes.toString('utf8'));
    if (rel.endsWith('.glb')) {
      if (bytes.length < 20 || bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2
        || bytes.readUInt32LE(8) !== bytes.length || bytes.readUInt32LE(16) !== 0x4e4f534a
        || 20 + bytes.readUInt32LE(12) > bytes.length) throw new Error(`Invalid GLB: ${rel}`);
      json = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString('utf8').trim());
    }
    const checkReference = value => {
      if (typeof value === 'string' && /\.(json|glsl|bin|glb|gltf|png|webp|jpg|jpeg|ktx2)(?:[?#].*)?$/i.test(value)
        && /^(?:[a-z]+:|\/)|[%?#\\]/i.test(value)) throw new Error(`Untracked external or encoded asset reference in ${rel}: ${value}`);
      if (Array.isArray(value)) value.forEach(checkReference);
      else if (value && typeof value === 'object') Object.values(value).forEach(checkReference);
    };
    if (json) checkReference(json);
    const dependencies = json ? sorted(reconstructionDependencies(json, rel)).map(p => dependencyPath(rel, p)) : [];
    // Reject unsupported external glTF URIs rather than silently leaving a hole.
    if (/\.(glb|gltf)$/i.test(rel)) for (const row of [...(json.buffers ?? []), ...(json.images ?? [])]) {
      if (!row.uri || row.uri.startsWith('data:')) continue;
      if (/^[a-z]+:|^\/|[?#%\\]/i.test(row.uri)) throw new Error(`Unsupported glTF URI in ${rel}: ${row.uri}`);
      const target = dependencyPath(rel, row.uri);
      if (!dependencies.includes(target)) dependencies.push(target);
    }
    nodes[rel] = { bytes: bytes.length, sha256: digest(bytes), dependencies: sorted(new Set(dependencies)) };
    totalBytes += bytes.length;
    if (++count % 1000 === 0) onProgress?.({ files: count, bytes: totalBytes });
    for (const p of dependencies) add(p);
  }
  for (const rel of sorted(roots)) add(rel);
  return nodes;
}

// Frozen hosts: a release can leave unchanged files on the immutable hosts of earlier ones and publish only what is new.
// `previous` lists those releases, newest first, as { plan, config } (the plan and its hosts file). Every host is read
// through the plan it was staged from, never the new one.
function previousHosts(previous) {
  const hosts = new Map(), releases = [];
  for (const { plan, config } of previous) {
    validateShardPlan(plan);
    const bases = shardHosts(plan, config, { requireAll: true }), planSha256 = config.planSha256, byId = {};
    for (const shard of plan.shards) {
      const key = byId[shard.id] = `${planSha256} ${shard.name}`;
      hosts.set(key, { version: plan.version, planSha256, shard: shard.name, baseUrl: bases[shard.id],
        manifestSha256: config.shards[shard.name].manifestSha256, held: shard.paths, nodes: plan.nodes });
    }
    for (const f of plan.frozen ?? []) byId[f.id] = `${f.planSha256} ${f.shard}`;
    releases.push({ plan, byId });
  }
  for (const { plan } of releases) for (const f of plan.frozen ?? []) {
    const host = hosts.get(`${f.planSha256} ${f.shard}`);
    if (host && (host.baseUrl !== f.baseUrl || host.manifestSha256 !== f.manifestSha256))
      throw new Error(`Releases disagree about frozen host ${f.name}`);
  }
  return { hosts, releases };
}

// Files a host can still serve for the new release: the same bytes, with every relative dependency beside them also the
// same. A changed dependency takes the files that point at it to the new release, or they would load the old copy.
function reusableFiles(host, nodes, onlyNew) {
  const ok = new Set(host.held.filter(p => !onlyNew(p) && sameFile(nodes[p], host.nodes[p]))), users = new Map(), drop = [];
  for (const p of ok) for (const d of nodes[p].dependencies) {
    if (!ok.has(d)) { drop.push(p); break; }
    if (!users.has(d)) users.set(d, []);
    users.get(d).push(p);
  }
  while (drop.length) {
    const p = drop.pop();
    if (ok.delete(p)) drop.push(...(users.get(p) ?? []));
  }
  return ok;
}

// A short route map in which every path reaches its target shard: a folder follows most of its files, and the others get
// a route of their own. Folders are walked top down, so a route is written only where it differs from the one above it.
function routeMap(targets) {
  const routes = {};
  const walk = (prefix, paths, above) => {
    const votes = new Map();
    for (const p of paths) votes.set(targets.get(p), (votes.get(targets.get(p)) ?? 0) + 1);
    const [[here]] = [...votes].sort(([a, x], [b, y]) => y - x || (b === above) - (a === above) || a - b);
    if (here !== above) routes[prefix] = here;
    const folders = new Map();
    for (const p of paths) {
      const slash = p.indexOf('/', prefix.length);
      if (slash < 0) { if (targets.get(p) !== here) routes[p] = targets.get(p); continue; }
      const child = p.slice(0, slash + 1);
      if (!folders.has(child)) folders.set(child, []);
      folders.get(child).push(p);
    }
    for (const [child, members] of folders) walk(child, members, here);
  };
  const families = new Map();
  for (const p of sorted(targets.keys())) {
    const family = p.split('/').slice(0, 2).join('/') + '/';
    if (!families.has(family)) families.set(family, []);
    families.get(family).push(p);
  }
  for (const [family, paths] of families) walk(family, paths, 0);
  return routes;
}

export function planAssetShards(nodes, { version, limits = PAGES_FREE, controls = CONTROL_FILES,
  requiredRoots = [...RECONSTRUCTION_ROOTS, ...OPTIONAL_RECONSTRUCTION_ROOTS], previous = [] } = {}) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(version ?? '')) throw new Error('Invalid immutable release version');
  const capacity = limits.maxFiles - limits.reservedFiles;
  if (capacity < 1) throw new Error('No package capacity');
  for (const [p, n] of Object.entries(nodes)) {
    if (n.bytes > limits.maxFileBytes) throw new Error(`Oversized asset cannot be fixed by sharding: ${p}`);
    for (const d of n.dependencies) if (!nodes[d]) throw new Error(`Missing graph dependency: ${p} -> ${d}`);
  }
  const control = new Set(controls.filter(p => nodes[p]));
  const roots = requiredRoots.filter(p => nodes[p]);
  function closure(seeds) {
    const files = new Set();
    const add = p => {
      if (files.has(p)) return;
      if (control.has(p)) throw new Error(`Leaf dependency points back to a control index: ${p}`);
      files.add(p); nodes[p].dependencies.forEach(add);
    };
    seeds.forEach(add); return files;
  }
  // kept: file -> the earlier host that goes on serving it. Its URL stays the one the last release used. The control
  // folder never comes from an earlier host, so an old index can't be reached.
  const kept = new Map(), { hosts, releases } = previousHosts(previous), whole = new Set();
  const controlFolders = new Set([...control].map(folderOf));
  const onlyNew = p => control.has(p) || [...controlFolders].some(folder => p.startsWith(folder));
  const reusable = new Map([...hosts].map(([key, host]) => [key, reusableFiles(host, nodes, onlyNew)]));
  if (releases.length) {
    for (const p of Object.keys(nodes)) for (const { plan, byId } of releases) {
      const key = plan.nodes[p] && byId[plan.owners[p]];
      if (key && reusable.get(key)?.has(p)) { kept.set(p, key); break; }
    }
    for (const folder of WHOLE_FOLDERS) {
      const members = Object.keys(nodes).filter(p => p.startsWith(folder)), keys = new Set(members.map(p => kept.get(p)));
      const key = keys.size === 1 ? [...keys][0] : undefined;
      if (key && hosts.get(key).held.filter(p => p.startsWith(folder)).length === members.length) continue;
      members.forEach(p => kept.delete(p)); whole.add(folder);
    }
  }
  const baseline = union(control, closure(roots.filter(p => !control.has(p))));
  if (baseline.size > capacity) throw new Error('Required control-root closure exceeds one shard; change the index contract before release');
  const groups = new Map();
  for (const p of Object.keys(nodes).filter(p => !control.has(p) && !kept.has(p))) {
    const prefix = p.split('/').slice(0, 2).join('/') + '/';
    if (!groups.has(prefix)) groups.set(prefix, []);
    groups.get(prefix).push(p);
  }
  const units = [];
  function split(prefix, seeds) {
    const files = closure(seeds);
    if (files.size <= capacity) { units.push({ prefix, seeds: sorted(seeds), files }); return; }
    if (seeds.length === 1) throw new Error(`Unsplittable dependency closure exceeds one shard: ${seeds[0]}`);
    const children = new Map();
    for (const p of seeds) {
      const tail = p.slice(prefix.length), slash = tail.indexOf('/');
      const child = slash < 0 ? p : prefix + tail.slice(0, slash + 1);
      if (!children.has(child)) children.set(child, []);
      children.get(child).push(p);
    }
    for (const [child, members] of children) split(child, members);
  }
  for (const [prefix, seeds] of groups) split(prefix, seeds);
  // A unit whose route prefix covers a control index must live on shard 0, or its route would send the control
  // indexes to a leaf host (the Season 11 release: head-wraps.json beside assets.json). Place those first.
  const coversControl = unit => unit.prefix.endsWith('/') && ([...control].some(p => p.startsWith(unit.prefix)) || whole.has(unit.prefix));
  units.sort((a, b) => coversControl(b) - coversControl(a) || b.files.size - a.files.size || a.prefix.localeCompare(b.prefix));
  const bins = [baseline], prefixShards = {}, owners = {};
  for (const p of control) owners[p] = 0;
  for (const unit of units) {
    if (coversControl(unit)) {
      const merged = union(bins[0], unit.files);
      if (merged.size > capacity) throw new Error(`Control directory group does not fit shard 0: ${unit.prefix}`);
      bins[0] = merged; prefixShards[unit.prefix] = 0;
      for (const p of unit.seeds) owners[p] = 0;
      continue;
    }
    // With frozen hosts, shard 0 holds only the indexes and what they need; new files get a leaf of their own.
    const candidates = bins.map((files, i) => ({ i, merged: union(files, unit.files) }))
      .filter(b => b.merged.size <= capacity && (b.i > 0 || !kept.size))
      .sort((a, b) => a.merged.size - bins[a.i].size - (b.merged.size - bins[b.i].size)
        || b.merged.size - a.merged.size || a.i - b.i);
    const target = candidates[0]?.i ?? bins.length;
    bins[target] = candidates[0]?.merged ?? new Set(unit.files);
    prefixShards[unit.prefix] = target;
    for (const p of unit.seeds) owners[p] = target;
  }
  const shards = bins.map((files, id) => ({ id, name: `reconstruction-${String(id).padStart(3, '0')}`,
    paths: sorted(files), files: files.size + limits.reservedFiles,
    bytes: [...files].reduce((s, p) => s + nodes[p].bytes, 0) }));
  const frozen = [];
  for (const [key, host] of hosts) {
    const owned = [...kept].filter(([, k]) => k === key).map(([p]) => p);
    if (!owned.length) continue;
    const id = shards.length + frozen.length, files = closure(owned);
    for (const p of owned) owners[p] = id;
    frozen.push({ id, name: `${host.version}-${host.shard}`, version: host.version, planSha256: host.planSha256, shard: host.shard,
      manifestSha256: host.manifestSha256, baseUrl: host.baseUrl, paths: sorted(files), files: files.size,
      bytes: [...files].reduce((s, p) => s + nodes[p].bytes, 0) });
  }
  if (frozen.length) {
    // A file this release stopped using is still on its old host. Its route goes to shard 0, which answers 404.
    const targets = new Map(Object.keys(nodes).filter(isReconstructionPath).map(p => [p, owners[p]]));
    for (const f of frozen) for (const p of hosts.get(`${f.planSha256} ${f.shard}`).held)
      if (!nodes[p] && isReconstructionPath(p)) targets.set(p, 0);
    Object.keys(prefixShards).forEach(prefix => delete prefixShards[prefix]);
    Object.assign(prefixShards, routeMap(targets));
  }
  // Without frozen hosts the plan is format 1, byte for byte what it was before they existed.
  const plan = { formatVersion: frozen.length ? 2 : 1, version, limits, controls: sorted(control), requiredRoots: roots,
    nodes, owners, prefixShards, shards, ...(frozen.length ? { frozen } : {}), uniqueFiles: Object.keys(nodes).length,
    duplicatedFiles: [...shards, ...frozen].reduce((s, b) => s + b.paths.length, 0) - Object.keys(nodes).length };
  validateShardPlan(plan, { previous: previous.map(p => p.plan) });
  return plan;
}

// The plan each frozen host was staged from, found by the hash the new plan pins.
export function frozenSources(plan, previous) {
  const plans = new Map((plan.frozen?.length ? previous : []).map(p => [digest(JSON.stringify(p)), p]));
  return new Map((plan.frozen ?? []).map(f => {
    const source = plans.get(f.planSha256), shard = source?.shards.find(s => s.name === f.shard);
    if (!shard || source.version !== f.version) throw new Error(`Frozen host needs the plan it was staged from: ${f.name}`);
    return [f.id, { plan: source, shard }];
  }));
}

// `previous` (the plans of the frozen hosts) adds the checks that need them; the planner and the verifier always give it.
export function validateShardPlan(plan, { previous } = {}) {
  const frozen = plan.frozen ?? [];
  if (plan.formatVersion !== (plan.frozen ? 2 : 1) || !plan.shards.length || (plan.frozen && !frozen.length)) throw new Error('Invalid shard plan');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(plan.version)) throw new Error('Invalid release version');
  for (const key of ['maxFiles', 'reservedFiles', 'maxFileBytes'])
    if (!Number.isInteger(plan.limits[key]) || plan.limits[key] < 1) throw new Error('Invalid package limits');
  if (plan.limits.maxFiles > PAGES_FREE.maxFiles || plan.limits.maxFileBytes > PAGES_FREE.maxFileBytes
    || plan.limits.reservedFiles < 3) throw new Error('Plan exceeds supported free limits or omits package metadata');
  const identities = new Set();
  for (const p of Object.keys(plan.nodes)) {
    if (!/^[\w./-]+$/.test(p) || p.startsWith('/') || p !== posix.normalize(p) || p.split('/').includes('..'))
      throw new Error(`Invalid release path: ${p}`);
    if (identities.has(p.toLowerCase())) throw new Error(`Case-ambiguous release path: ${p}`);
    identities.add(p.toLowerCase());
  }
  const controls = new Set(plan.controls);
  const locations = [...plan.shards, ...frozen].map(shard => new Set(shard.paths));
  for (const shard of plan.shards) {
    const files = new Set(shard.paths);
    if (files.size !== shard.paths.length || files.size + plan.limits.reservedFiles > plan.limits.maxFiles)
      throw new Error(`Shard file limit or duplicate path: ${shard.name}`);
    for (const p of files) {
      if (!plan.nodes[p]) throw new Error(`Unpinned shard file: ${p}`);
      if (controls.has(p)) {
        if (shard.id !== 0) throw new Error('Control indices must remain on shard 0');
        continue;
      }
      for (const d of plan.nodes[p].dependencies) if (!files.has(d)) throw new Error(`Broken relative dependency: ${p} -> ${d}`);
    }
  }
  const controlFolders = new Set(plan.controls.map(folderOf));
  for (const [i, f] of frozen.entries()) {
    const files = locations[f.id];
    if (f.id !== plan.shards.length + i || files?.size !== f.paths.length || !f.paths.length
      || ![f.planSha256, f.manifestSha256].every(hash => /^[a-f0-9]{64}$/.test(hash ?? ''))) throw new Error(`Invalid frozen host: ${f.name}`);
    for (const p of files) {
      if (!plan.nodes[p]) throw new Error(`Unpinned frozen file: ${p}`);
      if (controls.has(p) || [...controlFolders].some(folder => p.startsWith(folder))) throw new Error(`Control folder on a frozen host: ${p}`);
      for (const d of plan.nodes[p].dependencies) if (!files.has(d)) throw new Error(`Broken relative dependency: ${p} -> ${d}`);
    }
  }
  for (const [p, n] of Object.entries(plan.nodes)) {
    const owner = plan.owners[p];
    if (!locations[owner]?.has(p)) throw new Error(`Missing primary owner: ${p}`);
    if (isReconstructionPath(p)) {
      const routed = routedShard(plan.prefixShards, p);
      if (!locations[routed]?.has(p)) throw new Error(`Runtime route misses file: ${p}`);
      // The indexes link to the owner and the app asks the route. The rig compares body URLs, so these must be one host.
      if (routed !== owner) throw new Error(`Two owners: ${p} is linked on shard ${owner} and routed to shard ${routed}`);
    }
    if (n.bytes > plan.limits.maxFileBytes) throw new Error(`Oversized asset: ${p}`);
  }
  for (const folder of WHOLE_FOLDERS) {
    const base = routedShard(plan.prefixShards, folder.slice(0, -1));
    for (const p of Object.keys(plan.nodes)) if (p.startsWith(folder) && plan.owners[p] !== base) throw new Error(`Whole folder is split: ${p}`);
  }
  if (previous) for (const [id, source] of frozenSources(plan, previous)) {
    const held = new Set(source.shard.paths), old = new Set(source.plan.controls);
    for (const p of locations[id]) {
      if (!held.has(p) || old.has(p)) throw new Error(`Frozen host does not hold: ${p}`);
      if (!sameFile(plan.nodes[p], source.plan.nodes[p])) throw new Error(`Frozen file differs from this release: ${p}`);
    }
    for (const p of held) if (isReconstructionPath(p) && routedShard(plan.prefixShards, p) === id && plan.owners[p] !== id)
      throw new Error(`Route reaches an old file on a frozen host: ${p}`);
  }
  for (const p of plan.requiredRoots) if (!plan.shards[0].paths.includes(p)) throw new Error(`Missing primary release root: ${p}`);
}

export function shardHosts(plan, config, { requireAll = false } = {}) {
  if (config?.planSha256 !== digest(JSON.stringify(plan))) throw new Error('Host mapping does not pin this exact shard plan');
  const hosts = {};
  for (const shard of plan.shards) {
    const entry = config.shards?.[shard.name];
    if (!entry) { if (requireAll) throw new Error(`Missing immutable host: ${shard.name}`); continue; }
    if (entry.immutable !== true) throw new Error(`Host must be confirmed immutable: ${shard.name}`);
    const probe = parseReconstructionRoutes({ 'models/reconstructed-host-check/': entry.baseUrl });
    hosts[shard.id] = Object.values(probe)[0];
  }
  for (const f of plan.frozen ?? []) { // pinned in the plan itself, which planSha256 pins
    if (config.shards?.[f.name]) throw new Error(`The hosts file cannot move a frozen host: ${f.name}`);
    hosts[f.id] = Object.values(parseReconstructionRoutes({ 'models/reconstructed-host-check/': f.baseUrl }))[0];
  }
  if (new Set(Object.values(hosts)).size !== Object.keys(hosts).length) throw new Error('Different shards require different immutable base URLs');
  return hosts;
}

export function routesForShards(plan, hosts) {
  if (!hosts[0]) throw new Error('Primary immutable host is not known yet');
  const routes = {};
  for (const [prefix, id] of Object.entries(plan.prefixShards)) {
    if (!isReconstructionPath(prefix)) continue;
    // No route already means shard 0; it needs one only inside a folder that is routed elsewhere.
    if (id === 0 && routedShard(plan.prefixShards, folderOf(prefix.replace(/\/$/, '')).slice(0, -1)) === 0) continue;
    if (!hosts[id]) throw new Error(`Missing immutable host for ${prefix}`);
    routes[prefix] = hosts[id];
  }
  return parseReconstructionRoutes(routes);
}

export function stagedControlBytes(plan, name, sourceBytes, hosts) {
  if (!plan.controls.includes(name) || digest(sourceBytes) !== plan.nodes[name]?.sha256) throw new Error(`Control index changed: ${name}`);
  const rewrite = value => {
    if (Array.isArray(value)) return value.map(rewrite);
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewrite(v)]));
    if (typeof value !== 'string') return value;
    if (!reconstructionDependencies({ value }, name).has(value)) return value;
    const target = dependencyPath(name, value);
    // Canonical ownership matters even when shard 0 contains a duplicate: the
    // rig checks that skin/attachment body URLs match the loaded body's URL.
    if (!plan.nodes[name].dependencies.includes(target) || plan.owners[target] === 0) return value;
    const host = hosts[plan.owners[target]];
    if (!host) throw new Error(`Publish leaf shard ${plan.owners[target]} first: ${target}`);
    return joinBase(host, target);
  };
  return Buffer.from(JSON.stringify(rewrite(JSON.parse(sourceBytes)), null, 2) + '\n');
}
