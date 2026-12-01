"""Release v21 gate (1 Dec 2026): the plan diff against v20 must be exactly the applies since v20, plus named rewrites.

  python -I gate.py                      # lists only: check each list's sha, print the union (expected-lists.tsv)
  python -I gate.py PLAN PLAN_DIFF       # full gate against plan v21 and its diff against v20 (d23d45b8)

The chain (checked by the coordinator against each apply's before/ backup, 1 Dec):
  v20 b5327514 -> G1 -> 197731c2 -> Heavy body -> d99554ca -> tiger -> d429acb3 -> G2 -> 03822381 -> Heavy kit -> 3d495267
Each list is read from the main checkout's _docs (read-only) and must have its recorded sha. Paths are normalised to the
plan's form (relative to public/): tsv lists carry the destination in column 2, relative to models/; the tiger list is
one column prefixed public/. CRLF is stripped.

NAMED_REWRITES are the only files allowed in the diff without a list row: they are rewritten in place by every apply.
Anything else added, changed or removed fails the gate and is printed, to be explained and named here, never ignored.
"""
import hashlib, json, sys
from pathlib import Path

DOCS = Path("E:/Coding/the-finals-outfit/_docs")
LISTS = [  # (name, path, sha256 prefix, kind)
    ("G1", "archetypes-2026-11-22/light-g1-apply-2026-11-29/publish-list.tsv", "dfff77a9", "tsv"),
    ("Heavy body", "archetypes-2026-11-22/heavy-apply-2026-11-29/publish-list.tsv", "ae33ccc3", "tsv"),
    ("tiger", "s12-refresh-tier2-2026-11-22/tiger-apply-2026-11-29/tiger-patch-on-d99554ca.publish.txt", "5e9ca842", "public"),
    ("G2", "archetypes-2026-11-22/light-g2-apply-2026-11-30/publish-list.lf.tsv", "881a48e8", "tsv"),
    ("Heavy kit", "archetypes-2026-11-22/heavy-kit-apply-2026-12-01/publish-list.kit.tsv", "efa92b05", "tsv"),
]
EXPECTED_ROWS = 754
# Rewritten in place by every apply (the active index). Its expected sha after the Heavy kit: 3d495267...
NAMED_REWRITES = {"models/reconstructed-assemblies-v1/assets.json": "3d4952676d27c5d9"}
# Files that leave the plan because an apply re-pointed the index away from them (as v20's 9 re-pointed S12 files).
# The tiger apply (29 Nov, tiger-patch-on-d99554ca.json "materials") moved both tiger TeamLTM materials from the S12
# C1/C2 folders to reconstructed-tiger-teamcolour-v1. Checked 1 Dec: 0 references in the active index 3d495267 or in
# src at 49782a9; the files stay on disk, and the v20 hosts keep serving them to any old cached index.
NAMED_REMOVALS = {
    "models/reconstructed-s12-c1-v1/materials/mi-streetwear-hoodie-tiger-teamltm.json": "tiger re-point",
    "models/reconstructed-s12-c1-v1/materials/mi-streetwear-hoodie-tiger-teamltm.glsl": "tiger re-point",
    "models/reconstructed-s12-c2-v1/materials/mi-starterset-pants-tiger-teamltm.json": "tiger re-point",
    "models/reconstructed-s12-c2-v1/materials/mi-starterset-pants-tiger-teamltm.glsl": "tiger re-point",
}


def read_lists():
    rows = {}  # plan path -> (list name, source sha or None)
    for name, rel, want, kind in LISTS:
        raw = (DOCS / rel).read_bytes()
        got = hashlib.sha256(raw).hexdigest()
        if not got.startswith(want):
            sys.exit(f"FAIL {name}: {rel} sha {got[:16]}, expected {want}")
        n = 0
        for line in raw.decode("utf-8").replace("\r", "").split("\n"):
            if not line.strip():
                continue
            if kind == "tsv":
                cols = line.split("\t")
                path, sha = "models/" + cols[1], (cols[2] if len(cols) > 2 else None)
            else:
                if not line.startswith("public/"):
                    sys.exit(f"FAIL {name}: row without public/ prefix: {line}")
                path, sha = line[len("public/"):], None
            if path in rows:
                sys.exit(f"FAIL {name}: {path} already listed by {rows[path][0]}")
            rows[path] = (name, sha)
            n += 1
        print(f"{name}: {rel} sha {got[:16]} ok, {n} rows")
    if len(rows) != EXPECTED_ROWS:
        sys.exit(f"FAIL union has {len(rows)} rows, expected {EXPECTED_ROWS}")
    print(f"union: {len(rows)} distinct destinations")
    return rows


def gate(rows, plan_path, diff_path):
    plan = json.loads(Path(plan_path).read_text("utf-8"))
    diff = json.loads(Path(diff_path).read_text("utf-8"))
    touched = set(diff["added"]) | set(diff["changed"])
    expected = set(rows) | set(NAMED_REWRITES)
    problems = []
    for p in sorted(touched - expected):
        problems.append(f"unexplained {'added' if p in diff['added'] else 'changed'}: {p}")
    for p in sorted(expected - touched):
        problems.append(f"listed but not in the diff: {p}")
    removed = set(diff["removed"])
    for p in sorted(removed - set(NAMED_REMOVALS)):
        problems.append(f"removed: {p}")
    for p in sorted(set(NAMED_REMOVALS) - removed):
        problems.append(f"named removal not in the diff: {p}")
    for p, (name, sha) in sorted(rows.items()):
        node = plan["nodes"].get(p)
        if node and sha and node["sha256"] != sha:
            problems.append(f"sha differs ({name}): {p} plan {node['sha256'][:16]} list {sha[:16]}")
    for p, want in NAMED_REWRITES.items():
        node = plan["nodes"].get(p)
        if not node or not node["sha256"].startswith(want):
            problems.append(f"named rewrite {p}: plan {node and node['sha256'][:16]}, expected {want}")
    print(f"plan {plan.get('version')}: added {len(diff['added'])}, changed {len(diff['changed'])}, "
          f"removed {len(diff['removed'])}; expected {len(expected)} ({len(rows)} listed + {len(NAMED_REWRITES)} named) "
          f"and {len(NAMED_REMOVALS)} named removals")
    if problems:
        print("GATE FAIL")
        for line in problems:
            print("  " + line)
        sys.exit(1)
    print("GATE PASS")


if __name__ == "__main__":
    rows = read_lists()
    out = Path(__file__).with_name("expected-lists.tsv")
    if len(sys.argv) == 1:
        with open(out, "w", encoding="utf-8", newline="\n") as f:
            for p, (name, sha) in sorted(rows.items()):
                f.write(f"{p}\t{name}\t{sha or ''}\n")
        print(f"wrote {out}")
    else:
        gate(rows, *sys.argv[1:3])
