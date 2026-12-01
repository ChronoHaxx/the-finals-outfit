// Tests the heavy-outfit runner's open-marker rule in RUNNER_TEST mode (fake children, a scratch slot dir).
// A: another job's open .started holds it until that job's .done.  B: a stale open .started is ignored.
// C: a rival .started written during the tie-break makes it yield, then it runs after the rival's .done.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const RUNNER = "E:/Coding/the-finals-outfit/.claude/worktrees/jovial-fermat-65dc6d/scripts/generated/heavy-outfit-slot/run-heavy-slot.mjs";
const ROOT = path.join(os.tmpdir(), "heavy-slot-marker-tests");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (f, ms, what) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("timed out: " + what); await sleep(25); } };
let failures = 0;
const check = (ok, msg) => { console.log(ok ? "PASS" : "FAIL", msg); if (!ok) failures++; };

function start(slot, env = {}) {
  fs.rmSync(slot, { recursive: true, force: true }); fs.mkdirSync(slot, { recursive: true });
  fs.writeFileSync(path.join(slot, "heavy-outfit.go"), "test\n");
  return slot;
}
function launch(slot, env = {}) {
  const child = spawn("node", [RUNNER], { env: { ...process.env, RUNNER_TEST: "1", SLOT_DIR: slot, WAIT_FOR: "",
    GIVE_UP: "2099-01-01T00:00:00Z", HARD_STOP_MIN: "5", ...env } });
  let out = ""; child.stdout.on("data", d => out += d); child.stderr.on("data", d => out += d);
  const exit = new Promise(r => child.on("exit", r));
  return { out: () => out, exit };
}
const doneStatus = slot => { try { return JSON.parse(fs.readFileSync(path.join(slot, "heavy-outfit.done"), "utf8")).status; } catch { return null; } };

// A
{
  const slot = start(path.join(ROOT, "A"));
  fs.writeFileSync(path.join(slot, "other.started"), "x\n");
  const r = launch(slot);
  await sleep(2500);
  check(!fs.existsSync(path.join(slot, "heavy-outfit.started")), "A: no start while other.started is open");
  check(/waiting for open job\(s\): other/.test(r.out()), "A: logs the open job");
  fs.writeFileSync(path.join(slot, "other.done"), "x\n");
  await r.exit;
  check(doneStatus(slot) === "ok", `A: runs after other.done (status ${doneStatus(slot)})`);
}
// B
{
  const slot = start(path.join(ROOT, "B"));
  const f = path.join(slot, "crashed.started"); fs.writeFileSync(f, "x\n");
  const old = new Date(Date.now() - 7 * 3600000); fs.utimesSync(f, old, old);
  const r = launch(slot);
  await r.exit;
  check(/ignoring a stale open crashed\.started/.test(r.out()), "B: logs the stale marker");
  check(doneStatus(slot) === "ok", `B: runs despite a stale open marker (status ${doneStatus(slot)})`);
}
// C
{
  const slot = start(path.join(ROOT, "C"));
  const r = launch(slot, { TIEBREAK_MS: "1500" });
  const mine = path.join(slot, "heavy-outfit.started");
  await until(() => fs.existsSync(mine), 20000, "first marker");
  fs.writeFileSync(path.join(slot, "rival.started"), "x\n");
  await until(() => /yielded to rival/.test(r.out()), 10000, "yield");
  check(!fs.existsSync(mine), "C: own marker removed on yield");
  await sleep(1000);
  check(!fs.existsSync(mine), "C: still waiting while rival is open");
  fs.writeFileSync(path.join(slot, "rival.done"), "x\n");
  await r.exit;
  check(doneStatus(slot) === "ok", `C: runs after the rival's .done (status ${doneStatus(slot)})`);
  check(fs.existsSync(mine), "C: marker written again for the real start");
}
console.log(failures ? `${failures} failure(s)` : "all passed");
process.exit(failures ? 1 : 0);
