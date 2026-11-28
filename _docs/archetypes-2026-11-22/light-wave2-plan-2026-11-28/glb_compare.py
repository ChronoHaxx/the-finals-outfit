"""Identity-order comparison of a class GLB with its Medium (read only): positions at the class scale, normals, each
UV set, joints by name and weights. Usage: python -I glb_compare.py <medium.glb> <class.glb> <scale>"""
import json, struct, sys
import numpy as np
from pathlib import Path
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
N = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
def load(p):
    b = Path(p).read_bytes(); n = struct.unpack("<I", b[12:16])[0]; j = json.loads(b[20:20 + n])
    binc = b[20 + n + 8:]
    def acc(i):
        a = j["accessors"][i]; v = j["bufferViews"][a["bufferView"]]; dt = np.dtype(CT[a["componentType"]]); k = N[a["type"]]
        off = v.get("byteOffset", 0) + a.get("byteOffset", 0); stride = v.get("byteStride") or dt.itemsize * k
        raw = np.frombuffer(binc, dtype=np.uint8, count=stride * (a["count"] - 1) + dt.itemsize * k, offset=off)
        out = np.lib.stride_tricks.as_strided(raw, shape=(a["count"], dt.itemsize * k), strides=(stride, 1)).copy()
        x = out.view(dt).reshape(a["count"], k).astype(np.float64)
        if a.get("normalized"): x = x / np.iinfo(dt).max
        return x
    skin = j["skins"][0]; names = [j["nodes"][q]["name"] for q in skin["joints"]]
    prims = []
    for m in j["meshes"]:
        for pr in m["primitives"]:
            prims.append({k: acc(v) for k, v in pr["attributes"].items()} | {"indices": acc(pr["indices"]).ravel()})
    return prims, names
(pm, nm), (pc, nc) = load(sys.argv[1]), load(sys.argv[2]); s = float(sys.argv[3])
for i, (a, b) in enumerate(zip(pm, pc)):
    print("prim", i, "vertices", len(a["POSITION"]), len(b["POSITION"]), "indices equal", np.array_equal(a["indices"], b["indices"]))
    if len(a["POSITION"]) != len(b["POSITION"]): continue
    print("  position max m", np.abs(a["POSITION"] * s - b["POSITION"]).max(), "normal max", np.abs(a["NORMAL"] - b["NORMAL"]).max())
    for k in sorted(set(a) | set(b)):
        if k.startswith("TEXCOORD"):
            print("  ", k, "medium" if k in a else "-", "class" if k in b else "-",
                  ("max diff %.3g" % np.abs(a[k] - b[k]).max()) if k in a and k in b else "")
    def dense(p, names):
        W = np.zeros((len(p["POSITION"]), len(set(nm) | set(nc))))
        allnames = sorted(set(nm) | set(nc)); col = {n: c for c, n in enumerate(allnames)}
        for jk, wk in (("JOINTS_0", "WEIGHTS_0"), ("JOINTS_1", "WEIGHTS_1")):
            if jk in p:
                for c in range(4):
                    np.add.at(W, (np.arange(len(W)), [col[names[int(q)]] for q in p[jk][:, c]]), p[wk][:, c])
        return W
    dw = np.abs(dense(a, nm) - dense(b, nc)).max(axis=1)
    print("  weights: vertices differing > 1/255:", int((dw > 1 / 255 + 1e-6).sum()), "max", round(float(dw.max()), 4))
print("joints only medium", sorted(set(nm) - set(nc))[:8], "only class", sorted(set(nc) - set(nm))[:8])
