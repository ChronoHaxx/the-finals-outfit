"""SK_Casual_TallSneakers_H against its Medium (30 Nov 2026): is the vertex-count refusal only duplicate vertices?

Usage: python -I tallsneakers_dup.py <source-glb dir>   (light-bulk-v2/source-glb)

Keys every vertex by (UV0, UV1), the way the meshes are authored. Prints the key and triangle-set comparison, the
position test |H - 1.15 M| on uniquely keyed pairs, joint order, the largest weight difference, and every key where the
Heavy mesh holds more vertices than the Medium.
"""
import collections
import json
import struct
import sys

import numpy as np

CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}


def load(p):
    b = open(p, "rb").read()
    n = struct.unpack("<I", b[12:16])[0]
    j = json.loads(b[20:20 + n])
    binary = b[20 + n + 8:]

    def acc(i):
        a = j["accessors"][i]
        v = j["bufferViews"][a["bufferView"]]
        off = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        x = np.frombuffer(binary, CT[a["componentType"]], count=a["count"] * NC[a["type"]], offset=off)
        x = x.reshape(a["count"], NC[a["type"]])
        return x.astype(np.float64) / 255 if a.get("normalized") and a["componentType"] == 5121 else x

    pr = j["meshes"][0]["primitives"][0]
    names = [j["nodes"][k]["name"] for k in j["skins"][0]["joints"]]
    return {k: acc(v) for k, v in pr["attributes"].items()}, acc(pr["indices"]).reshape(-1, 3).astype(np.int64), names


def main(src):
    am, im, jm = load(f"{src}/SK_Casual_TallSneakers_M.glb")
    ah, ih, jh = load(f"{src}/SK_Casual_TallSneakers_H.glb")
    key = lambda a, i: (tuple(np.round(a["TEXCOORD_0"][i], 5)), tuple(np.round(a["TEXCOORD_1"][i], 5)))
    km, kh = collections.defaultdict(list), collections.defaultdict(list)
    for i in range(len(am["POSITION"])):
        km[key(am, i)].append(i)
    for i in range(len(ah["POSITION"])):
        kh[key(ah, i)].append(i)
    print("vertices M/H:", len(am["POSITION"]), len(ah["POSITION"]), "| triangles M/H:", len(im), len(ih))
    print("UV keys M/H:", len(km), len(kh), "| only in H:", sum(k not in km for k in kh), "| only in M:",
          sum(k not in kh for k in km))
    tm = collections.Counter(frozenset(key(am, v) for v in t) for t in im)
    th = collections.Counter(frozenset(key(ah, v) for v in t) for t in ih)
    print("triangles only in H:", sum((th - tm).values()), "| only in M:", sum((tm - th).values()))
    pairs = [(kh[k][0], km[k][0]) for k in kh if k in km and len(kh[k]) == 1 and len(km[k]) == 1]
    h, m = np.array([p[0] for p in pairs]), np.array([p[1] for p in pairs])
    print("unique pairs:", len(pairs), "| max |H - 1.15 M| (m):", float(np.abs(ah["POSITION"][h] - 1.15 * am["POSITION"][m]).max()))
    print("joints, same names in the same order:", jm == jh)

    def weights(a, i, names):
        d = collections.defaultdict(float)
        for jj, w in zip(a["JOINTS_0"][i], a["WEIGHTS_0"][i]):
            if w > 0:
                d[names[int(jj)]] += float(w)
        return d

    worst = 0.0
    for k, hs in kh.items():
        for hv in hs:
            mv = min(km[k], key=lambda x: np.linalg.norm(ah["POSITION"][hv] - 1.15 * am["POSITION"][x]))
            a, b = weights(ah, hv, jh), weights(am, mv, jm)
            worst = max(worst, max(abs(a.get(x, 0) - b.get(x, 0)) for x in set(a) | set(b)))
    print("largest weight difference:", worst)
    for k, hs in kh.items():
        if len(hs) > len(km[k]):
            differ = sorted(att for att in ah if any(not np.array_equal(ah[att][hs[0]], ah[att][x]) for x in hs))
            print("extra vertices at", k, "H", hs, "M", km[k], "| attributes that differ between them:", differ)
    # Every Heavy vertex against a Medium twin: equal in every attribute but position, which is 1.15x.
    lonely = []
    for k, hs in kh.items():
        for hv in hs:
            twins = [x for x in km[k] if np.abs(ah["POSITION"][hv] - 1.15 * am["POSITION"][x]).max() < 1e-6]
            if not any(all(np.allclose(ah[a][hv], am[a][x], atol=1e-6) for a in ah if a != "POSITION") for x in twins):
                lonely.append(hv)
    print("Heavy vertices without a full Medium twin:", lonely)


if __name__ == "__main__":
    main(sys.argv[1])
