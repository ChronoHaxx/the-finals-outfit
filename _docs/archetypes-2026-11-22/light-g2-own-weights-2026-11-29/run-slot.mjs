// Unattended capture run for the PC steward's slot (29 Nov 2026). In order:
//   1. writes <slot>/archetypes-captures.started;
//   2. starts the read-only overlay (5199, the g1-heavy-preview build) and vite dev (5181, the worktree);
//   3. the G1 capture, with a kill-and-resume test: the first run is killed after 3 shots and restarted;
//   4. the Heavy review capture.
// Then in every outcome it stops vite, the overlay and any Edge its capture runs left (only processes it started),
// and writes <slot>/archetypes-captures.done (JSON status). Both capture scripts resume from the last finished shot,
// so a rerun of this runner continues where a kill left off.
// Usage: node run_captures.mjs            (RUNNER_TEST=1 swaps in fake children, for the cleanup test)
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WT = "E:/Coding/the-finals-outfit/.claude/worktrees/jovial-fermat-65dc6d";
const DOCS = `${WT}/_docs/archetypes-2026-11-22`;
const TEST = process.env.RUNNER_TEST === "1";
// MODE=groundcheck (29 Nov, PR #138): only the ground check, markers archetypes-groundcheck.*.
// MODE=g2 (29 Nov): the G2 captures on the g2-preview overlay, markers archetypes-g2.*.
const MODE = process.env.MODE ?? "captures";
const SLOT = process.env.SLOT_DIR ?? "E:/Coding/_ops/pc-steward/slot";
const OUT = process.env.CAP_OUT ?? "E:/Coding/the-finals-outfit/scripts/generated/archetypes/captures-2026-11-29";
const PORTS = TEST ? { overlay: 5299, vite: 5281 } : { overlay: 5199, vite: 5181 };
const fake = (...a) => ["node", [path.join(HERE, "fake_child.mjs"), ...a]];
const CMD = TEST ? {
  overlay: fake("server", PORTS.overlay), vite: fake("server", PORTS.vite),
  g1: fake("capture", `${OUT}/g1`, "8"), heavy: fake("capture", `${OUT}/heavy`, "6", process.env.FAKE_HEAVY_FAIL ?? ""),
} : {
  overlay: ["python", ["-I", path.join(HERE, "overlay_server.py"), MODE === "g2" ? "g2-preview" : "g1-heavy-preview"]],
  vite: ["npx.cmd", ["vite", "--host", "127.0.0.1", "--port", String(PORTS.vite), "--strictPort"]],
  g1: ["node", [`${DOCS}/light-class-uv-sets-2026-11-28/capture.mjs`, `${OUT}/g1`]],
  heavy: ["node", [`${DOCS}/heavy-body-2026-11-29/capture.mjs`, `${OUT}/heavy`,
    `${DOCS}/heavy-body-2026-11-29/outfits.json`, `${DOCS}/heavy-body-2026-11-29/picks.json`]],
};

fs.mkdirSync(OUT, { recursive: true });
const LOG = fs.createWriteStream(path.join(OUT, "runner.log"), { flags: "a" });
const log = (...a) => { const line = `${new Date().toISOString()} ${a.join(" ")}`; console.log(line); LOG.write(line + "\n"); };
const writeAtomic = (file, data) => { fs.writeFileSync(file + ".tmp", data); fs.renameSync(file + ".tmp", file); };
const started = [];  // every child pid, for the cleanup
const kill = pid => { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" }); } catch {} };
const portOpen = port => new Promise(res => {
  const s = net.connect(port, "127.0.0.1"); s.once("connect", () => { s.destroy(); res(true); });
  s.once("error", () => res(false));
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

function run(name, [cmd, args], cwd = WT) {
  const child = spawn(cmd, args, { cwd, windowsHide: true, shell: cmd.endsWith(".cmd") });
  started.push({ name, pid: child.pid });
  let text = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", d => {
    text += d; for (const line of String(d).split(/\r?\n/)) if (line.trim()) LOG.write(`  [${name}] ${line}\n`);
  });
  const exit = new Promise(res => child.on("exit", code => res(code)));
  return { child, exit, text: () => text };
}

const rows = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, "report.json"), "utf8")).length; } catch { return 0; } };

async function main() {
  for (const [name, port] of Object.entries(PORTS))
    if (await portOpen(port)) throw new Error(`port ${port} (${name}) is already in use; not starting over another process`);
  run("overlay", CMD.overlay, HERE);
  run("vite", CMD.vite);
  for (const [name, port] of Object.entries(PORTS)) {
    const t0 = Date.now();
    while (!(await portOpen(port))) {
      if (Date.now() - t0 > 180000) throw new Error(`${name} did not open port ${port} in 3 minutes`);
      await sleep(1000);
    }
    log(name, "up on", port);
  }
  const status = {};
  if (MODE === "g2") {
    // G2 (29 Nov): the 11 own-weights rows' picks, Light against Medium, on the g2-preview overlay (resumable).
    const g2 = run("g2", ["node", [`${DOCS}/light-g2-own-weights-2026-11-29/capture.mjs`, `${OUT}/g2`,
      `${DOCS}/light-g2-own-weights-2026-11-29/picks.json`]]);
    status.g2 = { exit: await g2.exit, shots: rows(`${OUT}/g2`) };
    if (status.g2.exit !== 0) throw Object.assign(new Error("the G2 capture failed"), { status });
    return status;
  }
  if (MODE === "groundcheck") {
    const ground = run("ground", ["node", [`${DOCS}/first-clip-scale-2026-11-29/ground-check.mjs`, `${OUT}/ground`,
      `${DOCS}/heavy-body-2026-11-29/outfits.json`]]);
    status.ground = { exit: await ground.exit };
    // The steward's rule: a failed ground check skips the G1 re-shoot.
    if (status.ground.exit !== 0) throw Object.assign(new Error("the ground check failed; G1 re-shoot skipped"), { status });
    // Then the G1 shots again on the fixed build (resumable), for the user's A/B page.
    const g1fixed = run("g1-fixed", ["node", [`${DOCS}/light-class-uv-sets-2026-11-28/capture.mjs`, `${OUT}/g1-fixed`]]);
    status.g1fixed = { exit: await g1fixed.exit, shots: rows(`${OUT}/g1-fixed`) };
    if (status.ground.exit !== 0 || status.g1fixed.exit !== 0)
      throw Object.assign(new Error("the ground check or the G1 re-capture failed"), { status });
    return status;
  }
  // The kill-and-resume test, on a fresh G1 out dir only (a rerun of the runner just resumes).
  const g1 = `${OUT}/g1`;
  if (rows(g1) === 0) {
    const first = run("g1-first", CMD.g1);
    while (rows(g1) < 3) {
      if (await Promise.race([first.exit.then(() => true), sleep(2000).then(() => false)])) break;
    }
    kill(first.child.pid);
    await first.exit;
    status.resumeTest = { killedAfterShots: rows(g1) };
    log("resume test: killed the first G1 run after", rows(g1), "shots");
  }
  const g1run = run("g1", CMD.g1);
  const g1code = await g1run.exit;
  if (status.resumeTest) status.resumeTest.resumedLine = (g1run.text().match(/resuming: \d+ shots already done/) ?? [null])[0];
  status.g1 = { exit: g1code, shots: rows(g1) };
  log("G1 exit", g1code, "shots", rows(g1));
  const heavy = run("heavy", CMD.heavy);
  const heavyCode = await heavy.exit;
  status.heavy = { exit: heavyCode, shots: rows(`${OUT}/heavy`) };
  log("Heavy exit", heavyCode, "shots", rows(`${OUT}/heavy`));
  if (g1code !== 0 || heavyCode !== 0) throw Object.assign(new Error("a capture run failed"), { status });
  return status;
}

function cleanup() {
  for (const { name, pid } of started) kill(pid);
  // Edge a crashed capture run left: only msedge processes whose parent is one of this runner's children.
  const ours = started.map(s => s.pid).join(",");
  try {
    const out = execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='msedge.exe'\\" | ` +
      `Where-Object { @(${ours}) -contains $_.ParentProcessId } | ForEach-Object { $_.ProcessId }"`, { encoding: "utf8" });
    for (const pid of out.split(/\s+/).filter(Boolean)) { kill(pid); log("stopped a leftover Edge", pid); }
  } catch {}
  return Promise.all(Object.entries(PORTS).map(async ([name, port]) => [name, await portOpen(port)]));
}

// The steward's guard (29 Nov): start only after 2 straight minutes with no msedge or chrome-headless-shell process
// and nothing listening on 4173 or 5173-5179 (another slot's run), checked every 30 s, for at most 30 minutes.
// Otherwise write .done "not started" and start nothing.
function busyNow() {
  const names = execSync("tasklist /FO CSV /NH", { encoding: "utf8" }).split(/\r?\n/)
    .map(l => l.split('","')[0].replace(/^"/, "").toLowerCase())
    .filter(n => n === "msedge.exe" || n === "chrome-headless-shell.exe");
  const ports = execSync("netstat -ano", { encoding: "utf8" }).split(/\r?\n/).filter(l => /^\s*TCP\b.*LISTENING/.test(l))
    .map(l => Number(l.trim().split(/\s+/)[1].split(":").pop())).filter(p => p === 4173 || (p >= 5173 && p <= 5179));
  return [...[...new Set(names)].map(n => `${n} x${names.filter(x => x === n).length}`),
    ...[...new Set(ports)].map(p => `port ${p}`)];
}
async function quietMachine() {
  const step = Number(process.env.GUARD_STEP_MS ?? 30000), quiet = Number(process.env.GUARD_QUIET_MS ?? 120000);
  const max = Number(process.env.GUARD_MAX_MS ?? 1800000), since = Date.now();
  let quietSince = null;
  for (;;) {
    const busy = busyNow();
    if (busy.length) { quietSince = null; log("guard: waiting,", busy.join(", ")); }
    else if ((quietSince ??= Date.now()) && Date.now() - quietSince >= quiet) { log("guard: quiet for", quiet / 1000, "s"); return true; }
    if (Date.now() - since >= max) return false;
    await sleep(step);
  }
}
if (!(await quietMachine())) {
  const result = { status: "not started", reason: "the machine was not quiet for 2 minutes within 30 minutes",
    busy: busyNow(), finishedAt: new Date().toISOString() };
  writeAtomic(path.join(SLOT, `archetypes-${MODE}.done`), JSON.stringify(result, null, 1) + "\n");
  log("not started:", JSON.stringify(result));
  LOG.end();
  process.exit(0);
}
const t0 = new Date().toISOString();
writeAtomic(path.join(SLOT, `archetypes-${MODE}.started`), JSON.stringify({ startedAt: t0, out: OUT }) + "\n");
log("started; marker written");
let result;
try {
  result = { status: "ok", ...(await main()) };
} catch (e) {
  result = { status: "failed", error: String(e.message ?? e), ...(e.status ?? {}) };
  log("FAILED:", result.error);
} finally {
  const still = await cleanup();
  result.portsStillOpen = still.filter(([, open]) => open).map(([name]) => name);
  result.startedAt = t0;
  result.finishedAt = new Date().toISOString();
  writeAtomic(path.join(SLOT, `archetypes-${MODE}.done`), JSON.stringify(result, null, 1) + "\n");
  log("done marker written:", JSON.stringify(result));
  LOG.end();
}
