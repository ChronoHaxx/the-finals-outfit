"""Has any file v22 reuses from v21 been edited or replaced on this PC since v21 was hashed?

  python -I check-in-place.py PLAN PATHS.txt PUBLIC_DIR SINCE OUT.json [--dirs N]

PATHS.txt is every file the release needs (predict-diff.mjs); only those in PLAN (v21's) are checked here. SINCE is when
v21's planner started hashing. Folder listings give each file's size and its three dates (created, written, changed)
without opening the file. Windows moves the "changed" time when a file is written, copied, linked or renamed into place,
and copying an old date onto a file doesn't undo that.

A file is suspect when its size differs from the plan or any of the three dates is later than SINCE. Suspects are then read
and hashed. OUT.json lists them: "changed" (other bytes, or missing: the gate fails) and "touched" (dates moved, same
bytes: fine). --dirs N checks N folders spread over the release, to time it.
"""
import ctypes, hashlib, json, os, sys, time
from ctypes import wintypes
from datetime import datetime, timezone

k32 = ctypes.WinDLL("kernel32", use_last_error=True)
k32.CreateFileW.restype = wintypes.HANDLE
k32.CreateFileW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, wintypes.LPVOID, wintypes.DWORD, wintypes.DWORD, wintypes.HANDLE]
k32.GetFileInformationByHandleEx.argtypes = [wintypes.HANDLE, ctypes.c_int, wintypes.LPVOID, wintypes.DWORD]
k32.CloseHandle.argtypes = [wintypes.HANDLE]
LIST_DIRECTORY, SHARE_ALL, OPEN_EXISTING, BACKUP_SEMANTICS = 1, 7, 3, 0x02000000
FULL_INFO, FULL_RESTART, NO_MORE_FILES = 14, 15, 18  # FileFullDirectoryInfo
EPOCH = 116444736000000000  # 1 Jan 1970 in Windows' 100 ns ticks


def listing(folder):
    """{name: (size, latest of created/written/changed as unix seconds)} from one folder listing; None if there is no folder."""
    handle = k32.CreateFileW("\\\\?\\" + os.path.abspath(folder), LIST_DIRECTORY, SHARE_ALL, None, OPEN_EXISTING, BACKUP_SEMANTICS, None)
    if handle in (None, wintypes.HANDLE(-1).value):
        if ctypes.get_last_error() in (2, 3):
            return None
        raise ctypes.WinError(ctypes.get_last_error())
    out, buf, kind = {}, ctypes.create_string_buffer(1 << 16), FULL_RESTART
    try:
        while k32.GetFileInformationByHandleEx(handle, kind, buf, len(buf)):
            kind, at, raw = FULL_INFO, 0, buf.raw
            while True:
                num = lambda o, n: int.from_bytes(raw[at + o:at + o + n], "little")
                name = raw[at + 68:at + 68 + num(60, 4)].decode("utf-16-le")
                created, written, changed = num(8, 8), num(24, 8), num(32, 8)
                if not num(56, 4) & 0x10:  # not a folder
                    out[name] = (num(40, 8), (max(created, written, changed) - EPOCH) / 1e7)
                step = num(0, 4)
                if not step:
                    break
                at += step
        if ctypes.get_last_error() != NO_MORE_FILES:
            raise ctypes.WinError(ctypes.get_last_error())
    finally:
        k32.CloseHandle(handle)
    return out


def main(argv):
    limit = int(argv[argv.index("--dirs") + 1]) if "--dirs" in argv else None
    plan_path, paths_file, public, since, out = argv[:5]
    if os.path.exists(out):
        sys.exit(f"refusing to overwrite {out}")
    plan = json.load(open(plan_path, encoding="utf-8"))
    nodes, controls = plan["nodes"], set(plan["controls"])
    paths = [p for p in open(paths_file, encoding="utf-8").read().split() if p in nodes and p not in controls]
    after = datetime.fromisoformat(since.replace("Z", "+00:00")).timestamp()
    folders = {}
    for p in paths:
        folders.setdefault(p.rpartition("/")[0], []).append(p)
    chosen = sorted(folders)
    if limit:
        chosen = chosen[::max(1, len(chosen) // limit)][:limit]
    started, suspects, checked = time.time(), [], 0
    for folder in chosen:
        # Windows file names ignore case; a name that differs only in case is still the same file.
        found = {name.lower(): row for name, row in (listing(os.path.join(public, folder)) or {}).items()}
        for p in folders[folder]:
            row = found.get(p.rpartition("/")[2].lower())
            checked += 1
            if row is None:
                suspects.append((p, "missing"))
            elif row[0] != nodes[p]["bytes"]:
                suspects.append((p, f"size {row[0]}, v21 had {nodes[p]['bytes']}"))
            elif row[1] > after:
                suspects.append((p, "dated " + datetime.fromtimestamp(row[1], timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")))
    listed = time.time() - started
    changed, touched, read = [], [], 0
    for p, why in suspects:
        same = False
        if why != "missing":
            data = open(os.path.join(public, p), "rb").read()
            read += len(data)
            same = hashlib.sha256(data).hexdigest() == nodes[p]["sha256"]
        (touched if same else changed).append({"path": p, "why": why})
    report = {"since": since, "folders": len(chosen), "allFolders": len(folders), "checked": checked, "listSeconds": round(listed, 1),
              "hashedBytes": read, "changed": changed, "touched": touched}
    with open(out, "x", encoding="utf-8", newline="\n") as f:
        json.dump(report, f, indent=1)
        f.write("\n")
    print(json.dumps({**report, "changed": len(changed), "touched": len(touched)}))
    for row in changed[:20]:
        print(f"  changed: {row['path']} ({row['why']})")


main(sys.argv[1:])
