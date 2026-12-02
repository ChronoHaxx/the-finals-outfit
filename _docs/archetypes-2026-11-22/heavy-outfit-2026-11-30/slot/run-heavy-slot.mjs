// The heavy-outfit steward slot (30 Nov 2026): a Heavy preview with the listed rows, the T-shirt's own Heavy mask, the
// final preview, and captures. Nothing here applies, merges or deploys: every build goes to a new folder under
// scripts/generated/archetypes, and the overlay serves it read-only.
// In order:
//   0. waits for its turn: slot/heavy-outfit.go (the steward's), or every WAIT_FOR job's .done newer than its .started;
//      gives up at GIVE_UP (ISO). Then it waits while another job's .started is open (1 Dec, as 602's jobs do), and
//      the steward's quiet guard (2 quiet minutes within 30).
//   1. writes slot/heavy-outfit.started (and yields if another job started in the same moment); checks the worktree
//      is clean at WT_HEAD;
//   2. the preview build (the pinned builder here) on the active index, with --reshaped for the T-shirt;
//   3. the overlay on its reshaped-preview, and vite; the mask generator: the Medium check, then --archetype heavy;
//   4. the final build with the masks; the overlay on it; the captures (capture_heavy.mjs, picks.json);
//   5. in every outcome: stops what it started (overlay, vite, their Edge), writes slot/heavy-outfit.done (JSON).
// A hard stop (HARD_STOP_MIN after the start) ends the job and still writes .done.
// Usage: node run-heavy-slot.mjs   (RUNNER_TEST=1 swaps in fake children and a test slot dir, for the cleanup test)
import { spawn, execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAIN = "E:/Coding/the-finals-outfit";
const WT = `${MAIN}/.claude/worktrees/jovial-fermat-65dc6d`;
const M = `${MAIN}/scripts/generated/archetypes`;
const ACTIVE = `${MAIN}/public/models/reconstructed-assemblies-v1/assets.json`;
const TEST = process.env.RUNNER_TEST === "1";
const JOB = "heavy-outfit";
const SLOT = process.env.SLOT_DIR ?? (TEST ? path.join(HERE, "test-slot") : "E:/Coding/_ops/pc-steward/slot");
const WAIT_FOR = (process.env.WAIT_FOR ?? "g2-apply,wuwa-release").split(",").filter(Boolean);
const GIVE_UP = Date.parse(process.env.GIVE_UP ?? "2026-12-01T18:00:00Z");
const HARD_STOP_MIN = Number(process.env.HARD_STOP_MIN ?? 120);
const APP_BASE = process.env.APP_BASE ?? "1e80195";   // origin/main when armed (30 Nov)
const APP_PATHS = ["src", "index.html", "vite.config.ts", "package.json", "package-lock.json", "scripts/shader-probe"];
const PORTS = TEST ? { overlay: 5299, vite: 5281 } : { overlay: 5199, vite: 5181 };
const OW = "SK_Sneakers_H,SK_StarterSet_TShirt_H,SK_Casual_Sweater_H,SK_Casual_Tshirt_H,SK_Halloween_VampireCapelet_H," +
  "SK_Medieval_KnightCape_H,SK_Military_WaistPouches_H,SK_SciFi_PantswithStraps_H,SK_Space_SpacePilotHipRadioUltimate_H," +
  "SK_Space_SpaceSoldierBandolier_H,SK_Streetwear_BoilerSuitTorso_H,SK_Streetwear_TechBoots_H,SK_Streetwear_TechPants_H";
const CUV = "SK_Socks_Quarter_H,SK_Ballerina_TutuSkirt_H,SK_Medieval_DemonFishnet_H,SK_Samurai_SwatVestSamurai_H";
const SHARED = ["--models", `${MAIN}/public/models`, "--staging", `${M}/light-bulk-v3`, "--staging", `${M}/light-bulk-v2`,
  "--live-equal-medium", "--same-surface-permuted", "--proven", `${M}/light-bulk-v2/inputs/nov17-proof-v1.json`,
  "--publish-dir", "reconstructed-archetypes-v1", "--classes", "heavy", "--own-weights", OW, "--class-uv-sets", CUV,
  "--tangent-split", "SK_Casual_TallSneakers_H", "--reshaped", "SK_Casual_BasicTshirt_H"];
const ITEM = "casual-basictshirt-cotton-alfaacta";
const fake = (...a) => ["node", [path.join(HERE, "fake_child.mjs"), ...a]];

const LOGDIR = TEST ? path.join(HERE, "test-out") : path.join(HERE, "logs");
fs.mkdirSync(LOGDIR, { recursive: true });
const LOG = fs.createWriteStream(path.join(LOGDIR, "runner.log"), { flags: "a" });
const log = (...a) => { const line = `${new Date().toISOString()} ${a.join(" ")}`; console.log(line); LOG.write(line + "\n"); };
const writeAtomic = (file, data) => { fs.writeFileSync(file + ".tmp", data); fs.renameSync(file + ".tmp", file); };
const started = [];
const kill = pid => { try { execSync(`taskkill /PID ${pid} /T /F`, { stdio: "ignore" }); } catch {} };
const portOpen = port => new Promise(res => {
  const s = net.connect(port, "127.0.0.1"); s.once("connect", () => { s.destroy(); res(true); });
  s.once("error", () => res(false));
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sha16 = f => crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 16);

function run(name, [cmd, args], { cwd = WT, env = {} } = {}) {
  const child = spawn(cmd, args, { cwd, windowsHide: true, shell: cmd.endsWith(".cmd"), env: { ...process.env, ...env } });
  started.push({ name, pid: child.pid });
  let text = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", d => {
    text += d; for (const line of String(d).split(/\r?\n/)) if (line.trim()) LOG.write(`  [${name}] ${line}\n`);
  });
  const exit = new Promise(res => child.on("exit", code => res(code)));
  return { child, exit, text: () => text };
}
async function waitPort(name, port) {
  const t0 = Date.now();
  while (!(await portOpen(port))) {
    if (Date.now() - t0 > 180000) throw new Error(`${name} did not open port ${port} in 3 minutes`);
    await sleep(1000);
  }
  log(name, "up on", port);
}
async function step(name, cmd, opts) {
  log("step", name);
  const r = run(name, cmd, opts);
  const code = await r.exit;
  log("step", name, "exit", code);
  if (code !== 0) throw Object.assign(new Error(`${name} exited ${code}`), { tail: r.text().split(/\r?\n/).slice(-8) });
  return r.text();
}
const fresh = dir => { if (fs.existsSync(dir)) throw new Error(`${dir} exists; a run never reuses a folder`); return dir; };

async function main(status) {
  if (!TEST) {
    // The app vite serves (and the mask generator drives) must be main's, with no edits: the files under APP_PATHS
    // equal APP_BASE's and carry no uncommitted change. Other paths (docs, builder branches) may differ.
    const head = execSync(`git -C "${WT}" rev-parse HEAD`, { encoding: "utf8" }).trim();
    const differs = execSync(`git -C "${WT}" diff --name-only ${APP_BASE} -- ${APP_PATHS.join(" ")}`, { encoding: "utf8" })
      .split(/\r?\n/).filter(Boolean);
    const dirty = execSync(`git -C "${WT}" status --porcelain -- ${APP_PATHS.join(" ")}`, { encoding: "utf8" })
      .split(/\r?\n/).filter(Boolean);
    status.worktree = { head, appBase: APP_BASE, differs, dirty };
    if (differs.length || dirty.length) throw new Error(`the worktree's app is not ${APP_BASE}'s: ${[...differs, ...dirty].join("; ")}`);
  }
  for (const [name, port] of Object.entries(PORTS))
    if (await portOpen(port)) throw new Error(`port ${port} (${name}) is already in use; not starting over another process`);
  const active = TEST ? "test0000test0000" : sha16(ACTIVE);
  const tag = active.slice(0, 8);
  status.active = active;
  const PREV = TEST ? path.join(LOGDIR, "prev") : fresh(`${M}/heavy-outfit-preview-${tag}`);
  const MASKS = TEST ? path.join(LOGDIR, "masks") : fresh(`${M}/heavy-tshirt-masks-${tag}`);
  const FINAL = TEST ? path.join(LOGDIR, "final") : fresh(`${M}/heavy-outfit-final-${tag}`);
  const CAPS = TEST ? path.join(LOGDIR, "caps") : fresh(`${M}/captures-heavy-outfit-${tag}`);
  status.folders = { PREV, MASKS, FINAL, CAPS };
  const builder = path.join(HERE, "build-archetype-index.py");
  status.builderSha256 = sha16(builder);

  // 2. The preview build.
  if (!TEST) { fs.mkdirSync(PREV, { recursive: true }); fs.copyFileSync(ACTIVE, path.join(PREV, "reviewed-active.json")); }
  await step("preview-build", TEST ? fake("capture", PREV, "2") : ["python", ["-I", builder, "--out", PREV, ...SHARED]]);
  if (!TEST && !fs.existsSync(path.join(PREV, "reshaped-preview", "assets.json")))
    throw new Error("the preview build wrote no reshaped-preview (the T-shirt did not reach the mask step)");

  // 3. The overlay on the reshaped preview, vite, and the two mask runs.
  let overlay = run("overlay", TEST ? fake("server", PORTS.overlay) : ["python", ["-I", path.join(HERE, "overlay_server.py"),
    path.join(PREV, "reshaped-preview")]], { cwd: HERE });
  run("vite", TEST ? fake("server", PORTS.vite) : ["npx.cmd", ["vite", "--host", "127.0.0.1", "--port", String(PORTS.vite), "--strictPort"]]);
  await waitPort("overlay", PORTS.overlay);
  await waitPort("vite", PORTS.vite);
  if (!TEST) fs.mkdirSync(MASKS, { recursive: true });
  const gen = archetype => TEST ? fake("capture", path.join(MASKS, archetype), "1") : ["node", [
    `${WT}/scripts/shader-probe/build-companion-masks.mjs`, "--all", "--items", ITEM, "--models-url",
    `http://127.0.0.1:${PORTS.overlay}/models`, ...(archetype === "heavy" ? ["--archetype", "heavy"] : []),
    "--output", path.relative(MAIN, path.join(MASKS, archetype)).replaceAll("\\", "/")]];
  const genOpts = { cwd: MAIN, env: { APP_ROOT: WT, APP_URL: `http://127.0.0.1:${PORTS.vite}` } };
  await step("mask-medium-check", gen("medium-check"), genOpts);
  await step("mask-heavy", gen("heavy"), genOpts);
  kill(overlay.child.pid);
  await overlay.exit;
  while (await portOpen(PORTS.overlay)) await sleep(500);

  // 4. The final build with the masks, the overlay on it, and the captures.
  if (!TEST) { fs.mkdirSync(FINAL, { recursive: true }); fs.copyFileSync(ACTIVE, path.join(FINAL, "reviewed-active.json")); }
  await step("final-build", TEST ? fake("capture", FINAL, "2") : ["python", ["-I", builder, "--out", FINAL, ...SHARED,
    "--reshaped-masks", path.join(MASKS, "heavy", "derived-coverage.json"),
    "--reshaped-mask-check", path.join(MASKS, "medium-check", "derived-coverage.json")]]);
  if (!TEST) {
    const r = JSON.parse(fs.readFileSync(path.join(FINAL, "report.json"), "utf8"));
    status.final = { assets: sha16(path.join(FINAL, "assets.json")), publishList: sha16(path.join(FINAL, "publish-list.tsv")),
      addedHeavy: (r.added.heavy ?? []).map(k => k.split(".").pop()), activeAtBuild: r.activeSha256.slice(0, 16) };
    if (sha16(ACTIVE) !== active) throw new Error("the active index moved during the slot; captures skipped");
  }
  overlay = run("overlay-final", TEST ? fake("server", PORTS.overlay) : ["python", ["-I", path.join(HERE, "overlay_server.py"),
    FINAL]], { cwd: HERE });
  await waitPort("overlay-final", PORTS.overlay);
  await step("captures", TEST ? fake("capture", CAPS, "6", process.env.FAKE_FAIL ?? "") : ["node", [
    path.join(HERE, "capture_heavy.mjs"), CAPS, path.join(HERE, "picks.json")]]);
  const rows = JSON.parse(fs.readFileSync(path.join(CAPS, "report.json"), "utf8"));
  status.captures = { shots: rows.length, withErrors: rows.filter(r => r.errors?.length).length };
  return status;
}

function cleanup() {
  for (const { pid } of started) kill(pid);
  const ours = started.map(s => s.pid).join(",");
  try {
    const out = execSync(`powershell -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='msedge.exe'\\" | ` +
      `Where-Object { @(${ours}) -contains $_.ParentProcessId } | ForEach-Object { $_.ProcessId }"`, { encoding: "utf8" });
    for (const pid of out.split(/\s+/).filter(Boolean)) { kill(pid); log("stopped a leftover Edge", pid); }
  } catch {}
  return Promise.all(Object.entries(PORTS).map(async ([name, port]) => [name, await portOpen(port)]));
}

// 0. Its turn in the queue, then the steward's quiet guard.
const mtime = f => { try { return fs.statSync(f).mtimeMs; } catch { return null; } };
function turn() {
  if (fs.existsSync(path.join(SLOT, `${JOB}.go`))) return `${JOB}.go`;
  // Strict (the steward, 30 Nov): the .done must be newer than that job's own .started, so a stale .done never counts.
  const done = WAIT_FOR.every(j => { const d = mtime(path.join(SLOT, `${j}.done`)), s = mtime(path.join(SLOT, `${j}.started`));
    return d !== null && s !== null && d > s; });
  return WAIT_FOR.length && done ? `${WAIT_FOR.map(j => j + ".done").join(" + ")}` : null;
}
function busyNow() {
  const names = execSync("tasklist /FO CSV /NH", { encoding: "utf8" }).split(/\r?\n/)
    .map(l => l.split('","')[0].replace(/^"/, "").toLowerCase())
    .filter(n => n === "msedge.exe" || n === "chrome-headless-shell.exe" || n === "blender.exe");
  const ports = execSync("netstat -ano", { encoding: "utf8" }).split(/\r?\n/).filter(l => /^\s*TCP\b.*LISTENING/.test(l))
    .map(l => Number(l.trim().split(/\s+/)[1].split(":").pop())).filter(p => p === 4173 || (p >= 5173 && p <= 5179));
  return [...[...new Set(names)].map(n => `${n} x${names.filter(x => x === n).length}`), ...[...new Set(ports)].map(p => `port ${p}`)];
}
async function quietMachine() {
  const stepMs = TEST ? 200 : 30000, quiet = TEST ? 400 : 120000, max = TEST ? 5000 : 1800000, since = Date.now();
  let quietSince = null;
  for (;;) {
    const busy = TEST ? [] : busyNow();
    if (busy.length) { quietSince = null; log("guard: waiting,", busy.join(", ")); }
    else if ((quietSince ??= Date.now()) && Date.now() - quietSince >= quiet) { log("guard: quiet"); return true; }
    if (Date.now() - since >= max) return false;
    await sleep(stepMs);
  }
}
fs.mkdirSync(SLOT, { recursive: true });
const finish = (result) => {
  writeAtomic(path.join(SLOT, `${JOB}.done`), JSON.stringify(result, null, 1) + "\n");
  log("done marker written:", JSON.stringify(result));
};
log("armed; waiting for", `${JOB}.go`, "or", WAIT_FOR.map(j => j + ".done").join(" + "), "; gives up", new Date(GIVE_UP).toISOString());
const giveUpIfLate = () => {
  if (Date.now() > GIVE_UP) { log("gave up waiting; nothing started, no marker written"); LOG.end(); process.exit(3); }
};
// Another job's open .started (no .done newer than it) holds this one, as 602's g2-pouch-check does for others
// (1 Dec). A .started older than STALE_H hours with no .done is a crashed job's and is ignored (logged once).
const STALE_MS = Number(process.env.STALE_H ?? 6) * 3600000;
const staleSeen = new Set();
function otherOpen() {
  const open = [];
  for (const f of fs.readdirSync(SLOT)) {
    if (!f.endsWith(".started") || f === `${JOB}.started`) continue;
    const j = f.slice(0, -".started".length), s = mtime(path.join(SLOT, f)), d = mtime(path.join(SLOT, `${j}.done`));
    if (s === null || (d !== null && d > s)) continue;
    if (Date.now() - s > STALE_MS) { if (!staleSeen.has(j)) { staleSeen.add(j); log("ignoring a stale open", f); } continue; }
    open.push(j);
  }
  return open;
}
async function waitForOtherJobs() {
  let said = "";
  for (let open; (open = otherOpen()).length;) {
    if (open.join() !== said) { said = open.join(); log("waiting for open job(s):", said); }
    giveUpIfLate();
    await sleep(TEST ? 200 : 30000);
  }
}
let why = null;
while (!(why = turn())) { giveUpIfLate(); await sleep(TEST ? 200 : 30000); }
log("turn:", why);
const MARKER = path.join(SLOT, `${JOB}.started`);
const TIEBREAK_MS = Number(process.env.TIEBREAK_MS ?? (TEST ? 200 : 10000));
let t0;
for (;;) {
  await waitForOtherJobs();
  const quiet = await quietMachine();
  if (otherOpen().length) continue;          // another job started during the guard: wait for it, then guard again
  if (!quiet) {
    finish({ status: "not started", reason: "the machine was not quiet for 2 minutes within 30 minutes", busy: busyNow(),
      finishedAt: new Date().toISOString() });
    LOG.end();
    process.exit(0);
  }
  t0 = new Date().toISOString();
  writeAtomic(MARKER, JSON.stringify({ startedAt: t0, by: "Finals bodies session", after: why,
    hardStopMinutes: HARD_STOP_MIN }) + "\n");
  // A job that checked for open markers at the same moment may have started too: this one yields (removes its own
  // marker, which nothing has acted on yet) and queues behind it.
  await sleep(TIEBREAK_MS);
  const rivals = otherOpen();
  if (!rivals.length) break;
  fs.unlinkSync(MARKER);
  log("yielded to", rivals.join(", "), "which started at the same time; marker removed");
}
log("started; marker written");
let result, stopped = false;
const status = {};
const hard = new Promise(res => setTimeout(() => { stopped = true; res("hard stop"); }, HARD_STOP_MIN * 60000));
try {
  const r = await Promise.race([main(status), hard]);
  if (r === "hard stop") throw new Error(`hard stop after ${HARD_STOP_MIN} minutes`);
  result = { status: "ok", ...r };
} catch (e) {
  result = { status: "failed", error: String(e.message ?? e), tail: e.tail, ...status };
  log("FAILED:", result.error);
} finally {
  const still = await cleanup();
  result.portsStillOpen = still.filter(([, open]) => open).map(([name]) => name);
  result.startedAt = t0;
  result.finishedAt = new Date().toISOString();
  finish(result);
  LOG.end();
  process.exit(stopped ? 1 : 0);
}
