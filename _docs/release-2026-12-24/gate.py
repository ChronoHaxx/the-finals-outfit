"""Release v22 gate: the plan diff against v21 must be exactly the applies since v21, plus named rewrites and removals.

  python -I gate.py                    # lists only: check each list's sha and rows, print the union
  python -I gate.py PREDICTED          # also compare tools/predict-diff.mjs's output (light, no planner run), and
                                       # freeze every new file's size in expected-lists.tsv for the real gate
  python -I gate.py --listing REPORT   # is scripts/check-in-place.py's report about v21's plan, the E: source and v21's
                                       # hashing time, all as release.json has them?
  python -I gate.py PLAN PLAN_DIFF listed REPORT     # the real gate: plan v22 and its diff against v21, which files stay
                                       # on v21's hosts, and that report again
  python -I gate.py PLAN PLAN_DIFF read|upload       # the same without a report: every file was read; upload is a full release

Everything release-specific is in release.json, so a late apply is a data edit: add its publish list to lists/, append it
to "lists", update "controls", and name what it re-points.
  controls    the active index files v22 must be planned from; all four are checked, not only the rewritten ones
  lists       one path per line, prefixed public/, pinned by sha256 and row count; a later list may repeat an earlier path
  rewrites    files allowed in the diff without a list row (the index files an apply rewrites in place)
  removals    files that leave the plan because an apply points the index elsewhere, each with its reason
  superseded  files an earlier list added and a later apply stopped using, so they never ship, each with its reason
  republished unchanged files that go to the new hosts all the same, because they load something that changed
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


def listing(rel, report):
    """The report the planner trusted instead of reading files. The planner checks that it is complete and about a plan;
    only release.json knows which plan, which folder and since when."""
    previous = rel["previous"]
    norm = lambda p: str(p).replace("\\", "/").rstrip("/").lower()
    want = {"plan": hashlib.sha256(Path(previous["plan"]).read_bytes()).hexdigest(), "since": previous["hashedFrom"], "publicDir": norm(rel["source"])}
    got = {"plan": report.get("plan"), "since": report.get("since"), "publicDir": norm(report.get("publicDir"))}
    wrong = [f"  listing {key}: {got[key]}, expected {want[key]}" for key in want if got[key] != want[key]]
    if report.get("folders") != report.get("allFolders"):
        wrong.append(f"  listing covers {report.get('folders')} of {report.get('allFolders')} folders")
    if wrong:
        sys.exit("GATE FAIL\n" + "\n".join(wrong))
    print(f"listing: {report['checked']} files in {report['publicDir']}, since {report['since']}, against v21's plan")


def hosts(rel, rows, plan, mode):
    """Which host serves what: new and changed files on the new hosts, everything else where v21 published it."""
    new, frozen = plan["shards"], plan.get("frozen", [])
    if mode == "upload":
        if frozen:
            sys.exit("GATE FAIL a full release must not use earlier hosts")
        print(f"full release: {len(new)} new hosts")
        return
    labels = {f["baseUrl"].split("//")[1].split(".")[0] for f in frozen}
    problems = [f"frozen host is not one of v21's: {h}" for h in sorted(labels - set(rel["previous"]["hosts"].values()))]
    problems += [f"v21 host is not used: {h}" for h in sorted(set(rel["previous"]["hosts"].values()) - labels)]
    if len(new) != 2:
        problems.append(f"{len(new)} new hosts, expected the control and one leaf")
    folder = "models/reconstructed-assemblies-v1/"
    own = {p for p, i in plan["owners"].items() if i < len(new) and not p.startswith(folder)}
    named = set(rel["republished"])
    problems += [f"published again, though unchanged: {p}" for p in sorted(own - set(rows) - named)]
    problems += [f"new file left on an old host: {p}" for p in sorted(set(rows) - own) if not p.startswith(folder)]
    problems += [f"named republished file is not on a new host: {p}" for p in sorted(named - own)]
    kept = sum(1 for i in plan["owners"].values() if i >= len(new))
    print(f"hosts: {kept} files stay on {', '.join(sorted(labels))}; {len(own)} go to the new leaf and "
          f"{len(plan['owners']) - kept - len(own)} (the control folder) to the new control")
    if problems:
        print("GATE FAIL")
        for line in problems[:40]:
            print("  " + line)
        sys.exit(1)


def load(path):
    return json.loads(Path(path).read_text("utf-8"))


if __name__ == "__main__":
    rel = load(HERE / "release.json")
    args = sys.argv[1:]
    if args[:1] == ["--listing"] and len(args) == 2:
        listing(rel, load(args[1]))
        sys.exit(0)
    rows = read_lists(rel)
    if len(args) > 1:
        mode = args[2] if len(args) > 2 else ""
        if len(args) != {"listed": 4, "read": 3, "upload": 3}.get(mode):
            sys.exit("FAIL give the mode, and with listed the report: PLAN PLAN_DIFF listed REPORT | read | upload")
        if mode == "listed":
            listing(rel, load(args[3]))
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
        hosts(rel, rows, plan, mode)
        gate(rel, rows, set(diff["added"]), set(diff["changed"]), set(diff["removed"]),
             {p: n["sha256"] for p, n in plan["nodes"].items() if p in rel["controls"]}, f"plan {plan['version']}")
    else:
        predicted = load(args[0]) if args else None
        sizes = {r["path"]: r["bytes"] for r in predicted["added"]} if predicted else {}
        if predicted:
            gate(rel, rows, set(sizes), set(predicted["changed"]), {r["path"] for r in predicted["removed"]},
                 {p: c["after"] for p, c in predicted["controls"].items()}, "prediction (no file hashed but the index)")
            with open(HERE / "expected-lists.tsv", "w", encoding="utf-8", newline="\n") as f:
                for p, name in sorted(rows.items()):
                    f.write(f"{p}\t{name}\t{sizes[p]}\n")
            print("wrote expected-lists.tsv (path, list, bytes)")
