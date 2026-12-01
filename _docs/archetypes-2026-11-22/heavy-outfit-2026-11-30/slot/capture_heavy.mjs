// Heavy outfit captures (30 Nov 2026, adapted from the G2 capture): an UNAPPLIED Heavy preview build through the
// read-only overlay on 5199 (vite dev on 5181 from the worktree; .env.local VITE_ASSETS_BASE=http://127.0.0.1:5199/;
// emotes from the live animations host). Heavy against Medium: the starting outfit, then each pick over it. Idle front
// and back, and the Tornado Warning kick front. picks.json: heavy_picks.py (up to two items per listed Heavy mesh that
// are whole on Heavy once the listed meshes are in).
// What to look at: skin through; gaps at the neck, wrists, waist and ankles; the reweighted areas in the kick; the
// starter's T-shirt (reshaped, its own mask) and tall sneakers (tangent split).
// Usage: node capture_heavy.mjs <out dir> <picks.json>   (rerun with the same out dir to resume after a kill)
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [OUT, PICKS] = process.argv.slice(2);
const BASE = "http://127.0.0.1:5181";
const CAM = { full: "0,0.95,5.2,0,0.95,0", back: "0,0.95,-5.2,0,0.95,0" };
const POSES = { idle: "anim=outfit-idle&animTime=6", kick: "anim=tornado-kick&animTime=2.2" };
const url = (slots, archetype, cam, pose) => `${BASE}/?outfit=1.${Buffer.from(JSON.stringify({ slots, archetype }))
  .toString("base64url")}&reconstructed=1&cam=${cam}&fov=28&archetypes=on&${pose}`;

const picks = [{ id: null, slot: null, mesh: "starter" }, ...JSON.parse(fs.readFileSync(PICKS, "utf8"))];
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1 })).newPage();
let errors = [];
page.on("console", m => { if (m.type() === "error") errors.push(m.text().split("\n")[0]); });
page.on("pageerror", e => errors.push(String(e).split("\n")[0]));
await page.goto(`${BASE}/?reconstructed=1&archetypes=on&anim=0`, { waitUntil: "domcontentloaded", timeout: 180000 });
await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
const start = await page.evaluate(async () => (await import("/src/store/useBuildStore.ts")).startingOutfit());
fs.mkdirSync(OUT, { recursive: true });
const REPORT = path.join(OUT, "report.json");
const writeAtomic = (file, data) => { fs.writeFileSync(file + ".tmp", data); fs.renameSync(file + ".tmp", file); };
const report = (fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, "utf8")) : [])
  .filter(r => fs.existsSync(path.join(OUT, r.file)));
const done = new Set(report.map(r => r.file));
if (done.size) console.log("resuming:", done.size, "shots already done");

for (const p of picks) for (const [pose, cam] of [["idle", "full"], ["idle", "back"], ["kick", "full"]])
  for (const archetype of ["heavy", "medium"]) {
    const file = `${p.mesh}.${p.id ?? "start"}.${pose}.${cam}.${archetype}.png`;
    if (done.has(file)) continue;
    errors = [];
    // `with` swaps other starter slots for this pick (30 Nov: the starter T-shirt activates HideMesh.WearingLongJacket,
    // which hides the holster-pouch pants' waist pouches, as in the game; so that pick wears a top without the tag).
    const slots = p.slot ? { ...start, ...(p.with ?? {}), [p.slot]: p.id } : start;
    await page.goto(url(slots, archetype, CAM[cam], POSES[pose]), { waitUntil: "domcontentloaded", timeout: 180000 });
    await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
    await page.waitForTimeout(1500);
    const notice = await page.evaluate(() => document.querySelector("[data-class-notice]")?.textContent ?? null);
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
    report.push({ mesh: p.mesh, id: p.id, slot: p.slot, pose, cam, archetype, notOnClass: missing, errors: [...new Set(errors)], file });
    writeAtomic(REPORT, JSON.stringify(report, null, 1) + "\n");
    console.log(p.mesh, p.id ?? "start", pose, cam, archetype, "notOnClass", missing.join(" | ") || "-", "errors", errors.length);
  }
await browser.close();
