"""Items made whole on Light by assuming the listed meshes in, on the active index (29 Nov). Same test as g2_picks.py.
Usage (Git Bash: MSYS_NO_PATHCONV=1): python -I g2_newly_whole.py <models> <items.json> <MESH,...>"""
import json, sys, hashlib
from pathlib import Path
models, items_p, listed = Path(sys.argv[1]), Path(sys.argv[2]), set(sys.argv[3].split(","))
LT = "Customization.Archetype.Light"; MD = models/"reconstructed-assemblies-v1"
base = set(json.loads((MD/"assets.json").read_text(encoding="utf-8"))["meshes"])
supported = set(json.loads((MD/"supported-items.json").read_text(encoding="utf-8"))["items"])
def parts(d):
    for part in d.get("properties", {}).get("VisualParts", []) or []:
        m = (part.get("SkeletalMesh") or {}).get("AssetPathName") or (part.get("StaticMesh") or {}).get("AssetPathName") or ""; off = False
        for r in part.get("TagOverrides", []) or []:
            if r.get("MatchingTags") != [LT]: continue
            if r.get("bOffsetTransform"):
                p, q, s = r["OffsetPosition"], r["OffsetRotation"], r["OffsetScale"]
                off |= any(abs(v) > 1e-6 for v in [*p.values(), *q.values()]) or any(abs(v-1) > 1e-6 for v in s.values())
            if r.get("bOverrideMesh"):
                t = (r.get("ReplacementSkeletalMesh") or {}).get("AssetPathName") or (r.get("ReplacementStaticMesh") or {}).get("AssetPathName") or ""
                if t: m = t
        yield m, off
fam = {}
for it in json.loads(items_p.read_text(encoding="utf-8")):
    if it["id"] not in supported or it.get("slot") == "face": continue
    f = models/"reconstructed-assembly-v2"/"items"/f"{it['id']}.json"
    if not f.exists(): continue
    ps = list(parts(json.loads(f.read_text(encoding="utf-8"))))
    ok = lambda idx: all(not o and (not m or m in idx) for m, o in ps)
    if not ok(base) and ok(base | listed):
        for m, _ in ps:
            if m in listed: fam.setdefault(m.split(".")[-1], []).append(it.get("name", it["id"]))
print(len({n for v in fam.values() for n in v}), "items newly whole on Light; active", hashlib.sha256((MD/"assets.json").read_bytes()).hexdigest()[:8])
for k in sorted(m.split(".")[-1] for m in listed):
    print(k, len(fam.get(k, [])), "|", "; ".join(fam.get(k, [])))
