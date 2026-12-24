"""Release v22 gate: the plan diff against v21 must be exactly the applies since v21, plus named rewrites and removals.

  python -I gate.py                    # lists only: check each list's sha and rows, print the union
  python -I gate.py PREDICTED          # also compare tools/predict-diff.mjs's output (light, no planner run), and
                                       # freeze every new file's size in expected-lists.tsv for the real gate
  python -I gate.py PREDICTED --in-place REPORT    # and tools/check-in-place.py's report: a reused file with other bytes
                                                   # than v21's counts as an unexplained change
  python -I gate.py PLAN PLAN_DIFF     # the real gate: plan v22 (every file hashed) and its diff against v21

Everything release-specific is in release.json, so a late apply is a data edit: add its publish list to lists/, append it
to "lists", update "controls", and name what it re-points.
  controls    the active index files v22 must be planned from; all four are checked, not only the rewritten ones
  lists       one path per line, prefixed public/, pinned by sha256 and row count; a later list may repeat an earlier path
  rewrites    files allowed in the diff without a list row (the index files an apply rewrites in place)
  removals    files that leave the plan because an apply points the index elsewhere, each with its reason
  superseded  files an earlier list added and a later apply stopped using, so they never ship, each with its reason
Anything else added, changed or removed fails and is printed, to be explained and named there, never ignored.
"""
import hashlib, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def read_lists(rel):
    rows = {}  # plan path -> name of the last list that has it
    for entry in rel["lists"]:
        raw = (HERE / "lists" / entry["file"]).read_bytes()
        got = hashlib.sha256(raw).hexdigest()
        if got != entry["sha256"]:
            sys.exit(f"FAIL {entry['name']}: {entry['file']} sha {got[:16]}, expected {entry['sha256'][:16]}")
        paths = [p for p in raw.decode("utf-8").replace("\r", "").split("\n") if p.strip()]
        for p in paths:
            if not p.startswith("public/"):
                sys.exit(f"FAIL {entry['name']}: row without public/ prefix: {p}")
        paths = [p[len("public/"):] for p in paths]
        if len(paths) != entry["rows"] or len(set(paths)) != len(paths):
            sys.exit(f"FAIL {entry['name']}: {len(paths)} rows, {len(set(paths))} distinct, expected {entry['rows']}")
        again = [p for p in paths if p in rows]
        rows.update({p: entry["name"] for p in paths})
        print(f"{entry['name']}: {entry['file']} sha {got[:16]} ok, {len(paths)} rows"
              + (f", {len(again)} also in an earlier list" if again else ""))
    for p in rel["superseded"]:
        if rows.pop(p, None) is None:
            sys.exit(f"FAIL superseded path is in no list: {p}")
    print(f"union: {len(rows)} files ship, {len(rel['superseded'])} superseded")
    return rows


def gate(rel, rows, added, changed, removed, control_sha, title):
    rewrites, removals = set(rel["rewrites"]), set(rel["removals"])
    problems = []
    problems += [f"unexplained added: {p}" for p in sorted(added - set(rows))]
    problems += [f"unexplained changed: {p}" for p in sorted(changed - rewrites)]
    problems += [f"listed but not added: {p} ({rows[p]})" for p in sorted(set(rows) - added)]
    problems += [f"named rewrite not changed: {p}" for p in sorted(rewrites - changed)]
    problems += [f"unexplained removed: {p}" for p in sorted(removed - removals)]
    problems += [f"named removal not in the diff: {p}" for p in sorted(removals - removed)]
    for p, want in rel["controls"].items():
        if control_sha.get(p) != want:
            problems.append(f"control {p}: plan {str(control_sha.get(p))[:16]}, expected {want[:16]}")
    print(f"{title}: added {len(added)}, changed {len(changed)}, removed {len(removed)}; "
          f"expected {len(rows)}, {len(rewrites)} and {len(removals)}")
    if problems:
        print("GATE FAIL")
        for line in problems:
            print("  " + line)
        sys.exit(1)
    print("GATE PASS")


def load(path):
    return json.loads(Path(path).read_text("utf-8"))


if __name__ == "__main__":
    rel = load(HERE / "release.json")
    rows = read_lists(rel)
    args, in_place = sys.argv[1:], None
    if "--in-place" in args:
        at = args.index("--in-place")
        in_place = load(args[at + 1])
        del args[at:at + 2]
        if not args or in_place["folders"] != in_place["allFolders"]:
            sys.exit("FAIL --in-place needs a prediction, and a report that covers every folder")
    if len(args) == 2:
        plan, diff = load(args[0]), load(args[1])
        if plan["version"] != rel["name"]:
            sys.exit(f"FAIL plan is {plan['version']}, expected {rel['name']}")
        sizes = {}
        expected = HERE / "expected-lists.tsv"
        for line in expected.read_text("utf-8").splitlines():
            path, _, size = line.split("\t")
            sizes[path] = int(size) if size else None
        wrong = [p for p in rows if sizes.get(p) is not None and p in plan["nodes"] and plan["nodes"][p]["bytes"] != sizes[p]]
        if wrong:
            sys.exit("GATE FAIL\n" + "\n".join(f"  size changed since the lists were frozen: {p}" for p in sorted(wrong)))
        gate(rel, rows, set(diff["added"]), set(diff["changed"]), set(diff["removed"]),
             {p: n["sha256"] for p, n in plan["nodes"].items() if p in rel["controls"]}, f"plan {plan['version']}")
    else:
        predicted = load(args[0]) if args else None
        sizes = {r["path"]: r["bytes"] for r in predicted["added"]} if predicted else {}
        if predicted:
            changed = set(predicted["changed"])
            if in_place:
                changed |= {r["path"] for r in in_place["changed"]}
                print(f"in place since {in_place['since']}: {in_place['checked']} reused files checked, {len(in_place['changed'])} changed, "
                      f"{len(in_place['touched'])} touched but the same")
                for r in in_place["changed"] + in_place["touched"]:
                    print(f"  {r['path']}: {r['why']}")
            gate(rel, rows, set(sizes), changed, {r["path"] for r in predicted["removed"]},
                 {p: c["after"] for p, c in predicted["controls"].items()}, "prediction (no file hashed but the index)")
            with open(HERE / "expected-lists.tsv", "w", encoding="utf-8", newline="\n") as f:
                for p, name in sorted(rows.items()):
                    f.write(f"{p}\t{name}\t{sizes[p]}\n")
            print("wrote expected-lists.tsv (path, list, bytes)")
