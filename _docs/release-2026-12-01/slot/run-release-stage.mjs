// The finals-release-stage steward slot (1 Dec 2026): runs stage-local.sh (plan v21, gate, leaves 1-2 staged by
// hard-link). Local only: no upload, nothing live. Queue position 8 (the steward, 1 Dec ~05:40Z).
// Start condition (all must hold; the steward's rules):
//   1. heavy-kit-apply.done newer than heavy-kit-apply.started, AND the coordinator's check has passed
//      (COORD_OK, written by the Light/Heavy session when the coordinator's message arrives);
//   2. wuwa-design-measure.done newer than its .started, OR now past WUWA_GIVE_UP (10:30Z);
//   3. no other .started open in the slot dir (no newer .done); a .started older than 6 h counts as crashed;
//   4. no pause (PAUSE_CHECK, the slot-pause-resume convention, added when it is sent).
// Then: write .started, wait 10 s; if a rival claimed in that window, write .done "BACKED OFF" and wait again.
// The job runs under a hard stop; .done is always written (pass, fail, hard stop, kill signal).
// Usage: node run-release-stage.mjs   (TEST=1 with SLOT_DIR, COORD_OK, STAGE_CMD for a dry test)
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const TEST = process.env.TEST === "1";
const JOB = "finals-release-stage";
const SLOT = process.env.SLOT_DIR ?? "E:/Coding/_ops/pc-steward/slot";
const WT = "E:/Coding/the-finals-outfit/.claude/worktrees/jovial-fermat-65dc6d";
const GEN = `${WT}/scripts/generated/release-2026-12-01`;
// The coordinator's check of the Heavy kit apply: slot/heavy-kit-apply.checked, written by the coordinator (or by the
// Light/Heavy session relaying its OK), and newer than heavy-kit-apply.done so a stale check never counts.
const COORD_OK = process.env.COORD_OK ?? path.join(SLOT, "heavy-kit-apply.checked");
// Re-armed after the 05:17Z shutdown (queue position 5, the steward 09:3xZ): the WuWa give-up is this session's choice.
const WUWA_GIVE_UP = Date.parse(process.env.WUWA_GIVE_UP ?? "2026-12-01T16:00:00Z");
const GIVE_UP = Date.parse(process.env.GIVE_UP ?? "2026-12-02T09:00:00Z");
// The slot pause (slot-pause-resume, being built 1 Dec): any PAUSE* file in the slot dir, or the command in
// PAUSE_FILE (read every loop, so the convention can be added without relaunching; exit 0 = paused).
const PAUSE_FILE = path.join(GEN, "pause-check.txt");
const HARD_STOP_MIN = Number(process.env.HARD_STOP_MIN ?? 150);
const STALE_MS = 6 * 3600000;
const POLL = TEST ? 100 : 30000, TIEBREAK = TEST ? 150 : 10000;
const BASH = "C:/Program Files/Git/bin/bash.exe";
const STAGE_CMD = process.env.STAGE_CMD ? JSON.parse(process.env.STAGE_CMD)
  : [BASH, [`${WT}/_docs/release-2026-12-01/stage-local.sh`]];
const PAUSE_CHECK = process.env.PAUSE_CHECK ?? null;   // a command; exit 0 = paused (set when the convention arrives)

fs.mkdirSync(GEN, { recursive: true });
const LOG = path.join(TEST ? SLOT : GEN, "slot-runner.log");
const log = (...a) => { const l = `${new Date().toISOString()} ${a.join(" ")}`; console.log(l); fs.appendFileSync(LOG, l + "\n"); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mtime = f => { try { return fs.statSync(path.join(SLOT, f)).mtimeMs; } catch { return null; } };
const doneAfterStart = j => { const d = mtime(`${j}.done`), s = mtime(`${j}.started`); return d !== null && s !== null && d > s; };
const writeAtomic = (file, data) => { fs.writeFileSync(file + ".tmp", data); fs.renameSync(file + ".tmp", file); };
const MARKER = path.join(SLOT, `${JOB}.started`), DONE = path.join(SLOT, `${JOB}.done`);
const finish = r => { writeAtomic(DONE, JSON.stringify({ job: JOB, ...r, finishedAt: new Date().toISOString() }, null, 1) + "\n");
  log("done marker:", JSON.stringify(r)); };

function otherOpen() {
  const open = [];
  for (const f of fs.readdirSync(SLOT)) {
    if (!f.endsWith(".started") || f === `${JOB}.started`) continue;
    const j = f.slice(0, -8), s = mtime(f), d = mtime(`${j}.done`);
    if (s === null || (d !== null && d > s)) continue;
    if (Date.now() - s > STALE_MS) continue;          // crashed (a future-dated pause.started is never stale)
    open.push(j);
  }
  return open;
}
// The steward's pause (slot\pause-all.ps1, 1 Dec) writes slot\pause.started dated 7 days ahead: an open .started that
// otherOpen() already treats as busy. (A PAUSE* filename rule matched pause-all.ps1 itself, so it was removed.)
function paused() {
  let cmd = PAUSE_CHECK;
  try { cmd = fs.readFileSync(PAUSE_FILE, "utf8").trim() || cmd; } catch {}
  if (!cmd) return false;
  try { execSync(cmd, { stdio: "ignore" }); return true; } catch { return false; }
}
function blockers() {
  const b = [];
  if (!doneAfterStart("heavy-kit-apply")) b.push("heavy-kit-apply not done");
  const ok = (() => { try { return fs.statSync(COORD_OK).mtimeMs; } catch { return null; } })();
  if (ok === null || ok <= (mtime("heavy-kit-apply.done") ?? Infinity)) b.push("no coordinator check of the apply yet");
  if (!doneAfterStart("wuwa-design-measure") && Date.now() < WUWA_GIVE_UP) b.push(`wuwa-design-measure not done (gives up ${new Date(WUWA_GIVE_UP).toISOString().slice(11, 16)}Z)`);
  const open = otherOpen(); if (open.length) b.push("open: " + open.join(","));
  if (paused()) b.push("slot paused");
  return b;
}

log("armed", JSON.stringify({ COORD_OK, WUWA_GIVE_UP: new Date(WUWA_GIVE_UP).toISOString(), GIVE_UP: new Date(GIVE_UP).toISOString(),
  HARD_STOP_MIN, PAUSE_CHECK }));
let said = "";
for (;;) {
  const b = blockers();
  if (b.length) {
    if (b.join("; ") !== said) { said = b.join("; "); log("waiting:", said); }
    if (Date.now() > GIVE_UP) { log("gave up waiting; nothing started, no marker written"); process.exit(3); }
    await sleep(POLL); continue;
  }
  writeAtomic(MARKER, JSON.stringify({ startedAt: new Date().toISOString(), by: "Finals Light/Heavy session",
    hardStopMinutes: HARD_STOP_MIN }) + "\n");
  await sleep(TIEBREAK);
  const rivals = otherOpen();
  if (!rivals.length) break;
  finish({ status: "BACKED OFF", rivals });
  said = "";
}
log("started");

let child = null, hardStopped = false, ended = false;
const end = (r) => { if (ended) return; ended = true; finish(r); process.exit(0); };
const killTree = () => { if (child) try { execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" }); } catch {} };
for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"]) process.on(sig, () => { killTree(); end({ status: "killed", signal: sig }); });
const t0 = Date.now();
child = spawn(STAGE_CMD[0], STAGE_CMD[1], { cwd: WT, windowsHide: true, env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
let tail = "";
for (const s of [child.stdout, child.stderr]) s.on("data", d => { tail = (tail + d).slice(-4000); fs.appendFileSync(LOG, `  [stage] ${d}`); });
const timer = setTimeout(() => { hardStopped = true; log("hard stop"); killTree(); }, HARD_STOP_MIN * 60000);
child.on("exit", code => {
  clearTimeout(timer);
  const minutes = Math.round((Date.now() - t0) / 6000) / 10;
  end({ status: hardStopped ? "hard stop" : code === 0 ? "ok" : "fail", exitCode: code, minutes,
    tail: tail.split(/\r?\n/).filter(Boolean).slice(-12) });
});
