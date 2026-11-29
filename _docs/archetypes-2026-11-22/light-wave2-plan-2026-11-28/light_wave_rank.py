"""Rank what keeps presets off Light, by preset impact (read only, 28 Nov 2026).

Approximates the app's Light gate (src/rig/OutfitPass.ts classUnavailableItems): a piece shows on Light when it is
on the source route (supported-items.json) and every Light part's mesh is in the active index, or when it is a decal
or a face cosmetic. Faces are counted apart (their class check is the head skin pair, not modelled here).
Usage: python -I light_wave_rank.py <models> <builder report.json> <worn.json> <items.json> <out dir> [--assume MESH,...]
       [--class light|heavy] [--index <an assets.json to count against, e.g. a dry run's>]
<worn.json> is worn.ts's output: the pieces each preset puts on over the starting outfit (one per slot).
"""
import json, sys
from collections import Counter, defaultdict
from pathlib import Path

models, report_p, presets_p, items_p, out = map(Path, sys.argv[1:6])
opts = dict(zip(sys.argv[6::2], sys.argv[7::2]))  # --assume MESH,...  --class light|heavy  --index <assets.json>
assume = set(opts["--assume"].split(",")) if "--assume" in opts else set()
LT = {"light": "Customization.Archetype.Light", "heavy": "Customization.Archetype.Heavy"}[opts.get("--class", "light")]
MD = models / "reconstructed-assemblies-v1"
assets = json.loads(Path(opts.get("--index", MD / "assets.json")).read_text(encoding="utf-8"))
indexed = set(assets["meshes"]) | {m for m in assume}
supported = set(json.loads((MD / "supported-items.json").read_text(encoding="utf-8"))["items"])
face_cos = set(json.loads((MD / "face-cosmetics.json").read_text(encoding="utf-8")).get("items", {}))
report = json.loads(report_p.read_text(encoding="utf-8"))
catalog = {i["id"]: i for i in json.loads(items_p.read_text(encoding="utf-8"))}
presets = json.loads(presets_p.read_text(encoding="utf-8"))
short = lambda m: m.split(".")[-1]

def reason_of(mesh):
    if mesh in report["refused"]:
        probs = report["refused"][mesh]
        if any(p.startswith(("not current in the 17 Nov", "read before the 17 Nov")) for p in probs):
            return "refused: read not current", probs
        if any("skin joints differ" in p for p in probs): return "refused: skin joints differ", probs
        if any("proof 3'" in p or "UVs differ" in p for p in probs): return "refused: UV0 differs (proof 3/3')", probs
        if any("slots" in p for p in probs): return "refused: material slots differ", probs
        return "refused: other proof", probs
    row = report["skipped"].get(mesh)
    if row:
        rs = sorted({r["reason"] for r in row["reasons"]})
        return "skipped: " + "; ".join(rs), rs
    return "not in the report", []

def light_parts(d):
    for part in d.get("properties", {}).get("VisualParts", []) or []:
        mesh = (part.get("SkeletalMesh") or {}).get("AssetPathName") or (part.get("StaticMesh") or {}).get("AssetPathName") or ""
        refusal = None
        for rule in part.get("TagOverrides", []) or []:
            if rule.get("MatchingTags") != [LT]: continue
            if rule.get("bOffsetTransform"):
                p, r, s = rule["OffsetPosition"], rule["OffsetRotation"], rule["OffsetScale"]
                if any(abs(v) > 1e-6 for v in [*p.values(), *r.values()]) or any(abs(v - 1) > 1e-6 for v in s.values()):
                    refusal = "Light offset rule"
            if rule.get("bOverrideMesh"):
                t = (rule.get("ReplacementSkeletalMesh") or {}).get("AssetPathName") or (rule.get("ReplacementStaticMesh") or {}).get("AssetPathName") or ""
                if t: mesh = t
        yield mesh, refusal

defs = {}
def status(item):
    """None when the piece shows on Light, else a list of (blocker key, category)."""
    cat = catalog.get(item, {})
    if cat.get("slot") == "face": return "face"
    if item not in supported:
        return None if (cat.get("decal") or item in face_cos) else [("item:" + item, "not on the source route (Medium-first)")]
    if item not in defs:
        f = models / "reconstructed-assembly-v2" / "items" / f"{item}.json"
        defs[item] = json.loads(f.read_text(encoding="utf-8")) if f.exists() else None
    if defs[item] is None: return [("item:" + item, "no definition")]
    out = []
    for mesh, refusal in light_parts(defs[item]):
        if refusal: out.append(("item:" + item, refusal)); continue
        if mesh and mesh not in indexed:
            out.append((short(mesh), reason_of(mesh)[0]))
    return out or None

rows = []
whole = 0
blocked_by = defaultdict(set)   # blocker -> presets
sole = Counter()                # blocker -> presets it alone holds off
items_by = defaultdict(set)
cat_of = {}
faces = 0
left = Counter()
for p in presets:
    ids = [x["id"] for x in p["worn"]]
    blockers = set()
    for i in ids:
        st = status(i)
        if st == "face": faces += 1; continue
        for key, c in (st or []):
            blockers.add(key); items_by[key].add(i); cat_of[key] = c
    for b in blockers: blocked_by[b].add(p["id"])
    if not blockers: whole += 1
    elif len(blockers) == 1: sole[next(iter(blockers))] += 1
    left[min(len(blockers), 5)] += 1
    rows.append((p["id"], p["name"], p.get("season"), sorted(blockers)))

rank = sorted(blocked_by, key=lambda b: (-sole[b], -len(blocked_by[b]), -len(items_by[b]), b))
out.mkdir(parents=True, exist_ok=False)
with open(out / "blockers.tsv", "w", encoding="utf-8") as f:
    f.write("rank\tblocker\tcategory\tpresetsHeldOffAlone\tpresetsBlocked\titems\n")
    for n, b in enumerate(rank, 1):
        f.write(f"{n}\t{b}\t{cat_of[b]}\t{sole[b]}\t{len(blocked_by[b])}\t{len(items_by[b])}\n")
with open(out / "presets.tsv", "w", encoding="utf-8") as f:
    f.write("preset\tname\tseason\tblockers\n")
    for pid, name, season, bl in rows:
        f.write(f"{pid}\t{name}\t{season}\t{'; '.join(bl)}\n")
bycat = defaultdict(lambda: {"blockers": 0, "presetsHeldOffAlone": 0, "presetsTouched": set()})
for b in rank:
    c = bycat[cat_of[b]]; c["blockers"] += 1; c["presetsHeldOffAlone"] += sole[b]; c["presetsTouched"] |= blocked_by[b]
summary = {"assumed": sorted(assume), "presets": len(presets), "presetsWhole": whole,
           "blockersPerPreset": {("5+" if k == 5 else str(k)): v for k, v in sorted(left.items())},
           "facePiecesNotModelled": faces,
           "byCategory": {k: {**v, "presetsTouched": len(v["presetsTouched"])} for k, v in sorted(bycat.items(), key=lambda kv: -kv[1]["presetsHeldOffAlone"])}}
(out / "summary.json").write_text(json.dumps(summary, indent=1) + "\n", encoding="utf-8")
print(json.dumps(summary, indent=1))
print("top 40:")
for n, b in enumerate(rank[:40], 1):
    print(n, b, "|", cat_of[b], "| alone", sole[b], "| blocks", len(blocked_by[b]), "| items", len(items_by[b]))
