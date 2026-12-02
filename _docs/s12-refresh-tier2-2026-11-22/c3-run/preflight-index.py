"""C3 index pre-flight (1 Dec 2026, S12 tier-2 session, the PC steward's request).

Runs from the root (read-only there). Uses copies of v2's work folder and runtime staging in the tier-2 worktree, and a
candidate batch (vN dry run) whose items are a subset of v2's. Two parts:
  A. Independent checks that list EVERY failing name at once.
  B. The real prepare-attached-batch index stage (stage_index) on the sandbox, with ready_source() narrowed to the
     candidate's items (each must equal v2's planned item exactly) and v2's parameter variants narrowed to them.
Usage: python -X utf8 c3-preflight.py <candidate batch.json> <sandbox work> <sandbox runtime> <sandbox preview> <report.json>
"""
import argparse, copy, importlib.util, json, os, re, sys, traceback
from pathlib import Path

ROOT = Path('E:/Coding/the-finals-outfit')
os.chdir(ROOT)
batch_file, W, R, P, report_file = sys.argv[1:6]
V2_WORK = Path('scripts/generated/shader-probe/s12-c3-v2')
spec = importlib.util.spec_from_file_location('pab_preflight', 'scripts/shader-probe/prepare-attached-batch.py')
pab = importlib.util.module_from_spec(spec); spec.loader.exec_module(pab)
d = pab.d
d.configure(batch_file, W, R, P)
d.CATALOG = Path('scripts/generated/catalog-public-worktree/src/data/items.json')
d.RESOLVER = Path('scripts/generated/catalog-public-worktree/src/rig/SourceAssembly.ts')
d.REUSE_EXPORTS, d.REUSE_TEXTURES, d.MESH_EVIDENCE = [], [], []
d.MARKER = 'shader-probe/prepare-attached-batch'
for p in (W, R, P):  # sandbox folders must be inside the tier-2 worktree, never the root checkout
    assert 'angry-darwin-c51aab' in Path(p).resolve().parts, f'sandbox must be in the tier-2 worktree: {p}'

batch = d.read_json(Path(batch_file))
ids = set(batch['ids'])
rebind = set(batch['rebindKeptMaterials'])
report = {'batch': batch_file, 'ids': len(ids), 'rebind': len(rebind), 'A': {}, 'B': None}

# ---- narrowed ready_source: v2's source stage, restricted to the candidate's items ----
original_ready_source = d.ready_source
def narrowed_ready_source():
    ready = d.read_json(d.WORK / 'source-ready.json')
    for name, digest in ready['inputs'].items():  # v2's recorded inputs (root paths), unchanged
        if d.file_sha(name) != digest: raise SystemExit(f'v2 source input changed since its source stage: {name}')
    _, items, missing = d.plan()
    if missing: raise SystemExit(f'candidate plan has missing meshes: {missing}')
    v2 = {it['id']: it for it in ready['plan']}
    # The only expected difference: paths into the sandbox copy of v2's work folder (for example sourcePackage.dto).
    sandbox = Path(W).resolve().as_posix()
    same = lambda it: json.loads(json.dumps(it).replace(sandbox, V2_WORK.as_posix())) == v2.get(it['id'])
    differ = [it['id'] for it in items if not same(it)]
    if differ: raise SystemExit(f'candidate items differ from v2 planned items: {differ}')
    ready['plan'] = items
    ready['defaultMaterials'] = d.default_materials(items)
    return ready
d.ready_source = narrowed_ready_source

ready = narrowed_ready_source()
helper = d.shared_helpers()
accepted = helper.accepted_ids() - set(pab.audit_blocked())
active = d.read_json(d.ACTIVE / 'assets.json')
foreign = d.read_json(d.WORK / 'foreign-materials.json')
build_errors = {e['itemId']: e['error'] for e in d.read_json(d.RUNTIME / 'staging' / 'build-errors.json')}
short, job = d.short, (lambda s: d.job_id(d.short(s)))

# ---- A. independent checks, every failure listed ----
A = report['A']
def fail(key, value): A.setdefault(key, []).append(value)
defaults = set(ready['defaultMaterials'])
for s in sorted(rebind):
    j = job(s)
    if s not in defaults: fail('rebind not built by the batch (:1033)', short(s))
    if s not in active['materials']: fail('rebind not bound by the active index (:1035)', short(s))
    if j in foreign: fail('rebind unresolved at source', f'{short(s)}: {foreign[j]}')
    if j in build_errors: fail('rebind build error', f'{short(s)}: {build_errors[j]}')
    if j not in accepted: fail('rebind not CPU/GPU accepted or audit-blocked (:1037)', short(s))
gated = {it['id']: it['parameterBlockers'] for it in ready['plan'] if it.get('parameterBlockers')}
for i, b in gated.items(): fail('item parameter-gated (not implemented; :1151)', f'{i}: {b[0][:120]}')
face = {it['id'] for it in ready['plan'] if (it.get('faceOverlays') or {}).get('build')}
for i in sorted(face): fail('item has face variants to build (check they built)', i)
# bindings, from v2's resolver candidate (every ready item, v2 candidate assets)
cand = d.read_json(V2_WORK / 'resolver' / 'candidate.json')
ca = d.read_json(V2_WORK / 'resolver' / 'candidate-assets.json')
norm = lambda u: re.sub(r'^(\.\./)+(public/models/)?', '', u)
variant_urls = {norm(v) for v in ca.get('materialVariants', {}).values()}
ready_rows = {r['id']: r for r in cand['ready']}
kept = {s for s in defaults if s in active['materials']} - rebind
plain_needed = set()
for i in sorted(ids):
    row = ready_rows.get(i)
    if not row: fail('item not ready in the resolver', i); continue
    binds_rebound = False
    for part in row['parts']:
        for slot, m in (part.get('materials') or {}).items():
            src, u = m.get('source'), norm(m['url'])
            if u in variant_urls:
                if src in rebind: fail('rebound material bound through a parameter variant (never staged; :1102)', f'{i} {slot} {short(src)}')
                continue
            if i not in gated: plain_needed.add(src)
            if src in rebind: binds_rebound = True
            elif src not in kept and job(src) not in accepted:
                fail('non-kept binding not validated (:1084)', f'{i} {slot} {short(src)}')
    if not binds_rebound: fail('cohort id binds no rebound material plainly (:1150)', i)
for s in sorted(rebind - plain_needed): fail('rebind never needed by an implemented item, so never staged (:1102)', short(s))
held = set()
cohort = d.read_json(Path(batch['cohort']))
for k in ('held',):
    held = set((cohort.get(k) or {}).get('heldMeshes', {}))
for r in cand['ready']:
    for part in r['parts']:
        if part['sourceMesh'] in held:
            for slot, m in (part.get('materials') or {}).items():
                if m.get('source') in rebind: fail('held-mesh part binds a rebound material', f'{r["id"]} {slot} {short(m["source"])}')
keep_live = set((cohort.get('held') or {}).get('keepLiveMaterials', {}))
for s in sorted(keep_live):
    if s not in active['materials']: fail('keep-live material not in the active index', short(s))
    elif not (d.ACTIVE / active['materials'][s]).resolve().is_file(): fail('keep-live material manifest missing', short(s))
    if s in rebind: fail('keep-live material is also rebound', short(s))
report['A_failures'] = sum(len(v) for v in A.values())
print('A: independent checks:', report['A_failures'], 'failures')
for k, v in A.items(): print(f'  {k}: {len(v)}'); [print('    ', x) for x in v[:20]]

# ---- B. the real index stage on the sandbox ----
vr = d.SOURCE / 'variant-resolution.json'
if vr.is_file():  # v2's built parameter variants, narrowed to the candidate's overlay slots
    keys = {json.dumps([s['material'], *s['overlays']], separators=(',', ':'))
            for it in ready['plan'] for part in it['parts'] for s in (part['slots'] or []) if s.get('overlays')}
    entries = d.read_json(vr)
    d.write(vr, [e for e in entries if e['key'] in keys])
    report['variantsKept'] = f'{len([e for e in entries if e["key"] in keys])} of {len(entries)}'
# stage-validated-materials.py keeps staging inside public/models of the working directory; for the sandbox that is the
# tier-2 worktree's public/models, so only this call runs from the worktree (its paths are all absolute).
WT = Path('E:/Coding/the-finals-outfit/.claude/worktrees/angry-darwin-c51aab')
_stage = helper.stager.stage
def sandbox_stage(*a, **k):
    os.chdir(WT)
    try: return _stage(*a, **k)
    finally: os.chdir(ROOT)
helper.stager.stage = sandbox_stage
# build-assembly-assets.py keeps runtime assets inside public/ of the working directory: the same, for its one call.
_build = d.assembly_index.build
def absolute(v):
    if isinstance(v, Path): return v if v.is_absolute() else (ROOT / v)
    if isinstance(v, list): return [absolute(x) for x in v]
    return v
def sandbox_build(*a, **k):
    a = [absolute(x) for x in a]; k = {key: absolute(x) for key, x in k.items()}
    os.chdir(WT)
    try: return _build(*a, **k)
    finally: os.chdir(ROOT)
d.assembly_index.build = sandbox_build
# prepare-coverage-preview.py's Rebaser refuses a dependency outside the root's public/; the sandbox preview lives in the
# worktree's public/, so the allowed tree is widened to the repository root (which contains both). Location only.
for mod in {id(m): m for m in [d.preview_tools, getattr(helper, 'preview_tools', d.preview_tools)]}.values():
    mod.PUBLIC = ROOT.resolve()
args = argparse.Namespace(stage='index', batch=batch_file, work=W, runtime=R, preview=P, catalog=str(d.CATALOG),
                          resolver=str(d.RESOLVER), fresh_sources=False)
try:
    pab.index(args)
    preview = d.read_json(Path(P) / 'preview.json')
    report['B'] = {'ok': True, 'counts': preview['counts'], 'implemented': len(preview['implemented']),
                   'reboundMaterials': len(preview.get('reboundMaterials', {})),
                   'deferred': preview.get('deferred'), 'readvertised': len(preview.get('readvertised', []))}
except BaseException as e:
    report['B'] = {'ok': False, 'error': f'{type(e).__name__}: {e}', 'trace': traceback.format_exc()[-1500:]}
print('B: real index stage:', json.dumps({k: v for k, v in report['B'].items() if k != 'trace'})[:1500])
Path(report_file).write_text(json.dumps(report, indent=1) + '\n', encoding='utf-8')
