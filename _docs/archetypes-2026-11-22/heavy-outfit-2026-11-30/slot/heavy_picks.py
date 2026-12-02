"""Heavy outfit capture picks (30 Nov 2026, from g2_picks.py): for each listed Heavy mesh, up to two catalog items that wear it and are whole on Heavy
once the listed meshes are in, as light_wave_rank.py judges an item (supported, every Heavy part's mesh indexed, no
Heavy offset rule).
Usage: python -I g2_picks.py <models> <assets.json> <items.json> <MESH,...> <out picks.json>"""
import json, sys
from pathlib import Path

models, index_p, items_p, meshes, out = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4], Path(sys.argv[5])
LT = "Customization.Archetype.Heavy"
MD = models / "reconstructed-assemblies-v1"
listed = {m.strip() for m in meshes.split(",") if m.strip()}
indexed = set(json.loads(index_p.read_text(encoding="utf-8"))["meshes"]) | listed
supported = set(json.loads((MD / "supported-items.json").read_text(encoding="utf-8"))["items"])
catalog = json.loads(items_p.read_text(encoding="utf-8"))


def light_parts(d):
    for part in d.get("properties", {}).get("VisualParts", []) or []:
        mesh = (part.get("SkeletalMesh") or {}).get("AssetPathName") or (part.get("StaticMesh") or {}).get("AssetPathName") or ""
        offset = False
        for rule in part.get("TagOverrides", []) or []:
            if rule.get("MatchingTags") != [LT]:
                continue
            if rule.get("bOffsetTransform"):
                p, r, s = rule["OffsetPosition"], rule["OffsetRotation"], rule["OffsetScale"]
                offset |= any(abs(v) > 1e-6 for v in [*p.values(), *r.values()]) or any(abs(v - 1) > 1e-6 for v in s.values())
            if rule.get("bOverrideMesh"):
                t = (rule.get("ReplacementSkeletalMesh") or {}).get("AssetPathName") or (rule.get("ReplacementStaticMesh") or {}).get("AssetPathName") or ""
                if t:
                    mesh = t
        yield mesh, offset


picks, wearers = [], {m: [] for m in listed}
for item in sorted(catalog, key=lambda i: i["id"]):
    if item["id"] not in supported or item.get("slot") == "face":
        continue
    f = models / "reconstructed-assembly-v2" / "items" / f"{item['id']}.json"
    if not f.exists():
        continue
    parts = list(light_parts(json.loads(f.read_text(encoding="utf-8"))))
    whole = all(not off and (not mesh or mesh in indexed) for mesh, off in parts)
    for mesh, _ in parts:
        if mesh in wearers and whole:
            wearers[mesh].append(item)
for mesh in sorted(listed):
    chosen = wearers[mesh][:2]
    print(mesh.rsplit(".", 1)[-1], len(wearers[mesh]), "whole wearers;", ", ".join(i["id"] for i in chosen) or "NONE")
    picks += [{"id": i["id"], "slot": i["slot"], "mesh": mesh.rsplit(".", 1)[-1]} for i in chosen]
out.write_text(json.dumps(picks, indent=1) + "\n", encoding="utf-8")
print(len(picks), "picks")
