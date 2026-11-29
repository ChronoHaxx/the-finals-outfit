// Heavy review captures (29 Nov 2026): the UNAPPLIED combined preview build ($M/g1-heavy-preview on active 1eb45412:
// Heavy +713 with its body, Light +5; assets 0348a940, list 280d5a26) through the read-only overlay (overlay_server.py on
// 5199 serves the main checkout's public/ with the build's index and meshes; vite on 5181 from the worktree,
// .env.local VITE_ASSETS_BASE=http://127.0.0.1:5199/; emotes from the live animations host).
// Heavy against Medium:
//   outfits  the starting outfit and the five unflag-bar presets (outfits.json from
//            _docs/archetypes-2026-11-22/light-unflag-bar-2026-11-28/outfits.ts), idle and the Tornado Warning kick,
//            front and back;
//   items    22 items whole on Heavy, two per slot, body-masked ones first (picks.json), over the starting outfit: idle
//            front and back, the kick front.
// What to look at: the head scale and its sockets (hair, headwear, facewear, eyewear), the hair, and the body masks.
// Usage: node capture.mjs <out dir> <outfits.json> <picks.json> [--only outfits|items]
//        (rerun with the same out dir to resume after a kill)
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [OUT, OUTFITS, PICKS, ...rest] = process.argv.slice(2);
const only = rest.includes("--only") ? rest[rest.indexOf("--only") + 1] : null;
const BASE = "http://127.0.0.1:5181";
const CAM = { full: "0,0.95,5.2,0,0.95,0", back: "0,0.95,-5.2,0,0.95,0" };
const POSES = { idle: "anim=outfit-idle&animTime=6", kick: "anim=tornado-kick&animTime=2.2" };
const url = (slots, archetype, cam, pose) => `${BASE}/?outfit=1.${Buffer.from(JSON.stringify({ slots, archetype }))
  .toString("base64url")}&reconstructed=1&cam=${cam}&fov=28&archetypes=on&${pose}`;

const outfits = JSON.parse(fs.readFileSync(OUTFITS, "utf8"));
const picks = JSON.parse(fs.readFileSync(PICKS, "utf8"));
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1 })).newPage();
let errors = [];
page.on("console", m => { if (m.type() === "error") errors.push(m.text().split("\n")[0]); });
page.on("pageerror", e => errors.push(String(e).split("\n")[0]));
await page.goto(`${BASE}/?reconstructed=1&archetypes=on&anim=0`, { waitUntil: "domcontentloaded", timeout: 180000 });
await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
const start = await page.evaluate(async () => (await import("/src/store/useBuildStore.ts")).startingOutfit());
fs.mkdirSync(OUT, { recursive: true });
// Resumable: a shot is done once its PNG and its report row are both on disk. Each is written to a .tmp file and
// renamed, so a killed run leaves no half-written file. A rerun with the same out dir skips the done shots.
const REPORT = path.join(OUT, "report.json");
const writeAtomic = (file, data) => { fs.writeFileSync(file + ".tmp", data); fs.renameSync(file + ".tmp", file); };
const report = (fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, "utf8")) : [])
  .filter(r => fs.existsSync(path.join(OUT, r.file)));
const done = new Set(report.map(r => r.file));
if (done.size) console.log("resuming:", done.size, "shots already done");

const jobs = [];
if (only !== "items")
  for (const o of outfits) for (const pose of ["idle", "kick"]) for (const cam of ["full", "back"])
    jobs.push({ group: "outfits", id: o.id, slots: o.slots, pose, cam });
if (only !== "outfits")
  for (const p of picks) for (const [pose, cam] of [["idle", "full"], ["idle", "back"], ["kick", "full"]])
    jobs.push({ group: "items", id: p.id, slots: { ...start, [p.slot]: p.id }, pose, cam });

for (const job of jobs) for (const archetype of ["heavy", "medium"]) {
  const file = `${job.group}.${job.id}.${job.pose}.${job.cam}.${archetype}.png`;
  if (done.has(file)) continue;
  errors = [];
  await page.goto(url(job.slots, archetype, CAM[job.cam], POSES[job.pose]), { waitUntil: "domcontentloaded", timeout: 180000 });
  await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
  await page.waitForTimeout(1500);
  const notice = await page.evaluate(() => document.querySelector("[data-class-notice]")?.textContent ?? null);
  const heavyMeshes = await page.evaluate(() => [...performance.getEntriesByType("resource")].map(e => e.name)
    .filter(u => /_H\.glb/.test(u)).length);
  await page.evaluate(() => {
    const canvas = document.querySelector("canvas"); const host = canvas?.parentElement?.parentElement;
    if (!host) throw new Error("Viewer canvas not found");
    for (let el = canvas; el && el !== document.body; el = el.parentElement)
      for (const sibling of el.parentElement?.children ?? []) if (sibling !== el) sibling.style.visibility = "hidden";
    Object.assign(host.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "9999", background: "#d3d8df" });
    window.dispatchEvent(new Event("resize"));
  });
  await page.waitForTimeout(2500);
  writeAtomic(path.join(OUT, file), await page.locator("canvas").first().screenshot());
  const missing = notice ? (notice.match(/yet: ([^.]*)\./)?.[1] ?? "").split(", ").filter(Boolean) : [];
  const row = { ...job, slots: undefined, archetype, heavyMeshesLoaded: heavyMeshes, notOnClass: missing,
    errors: [...new Set(errors)], file };
  report.push(row);
  writeAtomic(REPORT, JSON.stringify(report, null, 1) + "\n");
  console.log(job.group, job.id, job.pose, job.cam, archetype, "_H loaded", heavyMeshes, "notOnClass",
    missing.join(" | ") || "-", "errors", row.errors.length);
}
await browser.close();
