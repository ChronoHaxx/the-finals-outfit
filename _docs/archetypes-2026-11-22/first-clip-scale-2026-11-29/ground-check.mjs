// Real-app check for PR #138 (29 Nov 2026): after the fix, do Light, Medium and Heavy bodies stand on the floor at idle?
// vite dev on 5181 from the worktree (the fix branch), the read-only overlay on 5199 serving the g1-heavy-preview build
// (Heavy +713 with its body), emotes from the live animations host. Starting outfit, idle at 6 s, each archetype: a
// full front view and a low view of the feet, plus the world heights (m) of the pelvis and the foot and ball bones from
// the dev harness's __rigRoot. Before the fix the first idle on a class body kept the Medium pelvis height.
// Usage: node ground-check.mjs <out dir> <outfits.json>
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [OUT, OUTFITS] = process.argv.slice(2);
const BASE = "http://127.0.0.1:5181";
const CAM = { full: "0,0.95,5.2,0,0.95,0", feet: "0,0.2,3.2,0,0.15,0" };
const start = JSON.parse(fs.readFileSync(OUTFITS, "utf8")).find(o => o.id === "starting-outfit").slots;
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
const report = [];
try {
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 1100 } })).newPage();
  for (const archetype of ["light", "medium", "heavy"]) for (const cam of ["full", "feet"]) {
    const outfit = Buffer.from(JSON.stringify({ slots: start, archetype })).toString("base64url");
    await page.goto(`${BASE}/?outfit=1.${outfit}&reconstructed=1&archetypes=on&cam=${CAM[cam]}&fov=28` +
      "&anim=outfit-idle&animTime=6", { waitUntil: "domcontentloaded", timeout: 180000 });
    await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
    await page.waitForTimeout(2500);
    const heights = await page.evaluate(() => {
      const root = window.__rigRoot, THREE = window.__THREE, out = {};
      root.updateMatrixWorld(true);
      root.traverse(o => {
        if (o.isBone && /^(pelvis|foot_[lr]|ball_[lr])$/i.test(o.name) && !(o.name in out))
          out[o.name] = +o.getWorldPosition(new THREE.Vector3()).y.toFixed(4);
      });
      return out;
    });
    await page.evaluate(() => {
      const canvas = document.querySelector("canvas"); const host = canvas.parentElement.parentElement;
      for (let el = canvas; el && el !== document.body; el = el.parentElement)
        for (const sibling of el.parentElement?.children ?? []) if (sibling !== el) sibling.style.visibility = "hidden";
      Object.assign(host.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "9999", background: "#d3d8df" });
      window.dispatchEvent(new Event("resize"));
    });
    await page.waitForTimeout(2000);
    const file = `ground.${archetype}.${cam}.png`;
    await page.locator("canvas").first().screenshot({ path: path.join(OUT, file) });
    report.push({ archetype, cam, heights, file });
    console.log(archetype, cam, JSON.stringify(heights));
  }
} finally {
  await browser.close();
}
// The verdict: with every bone translation at the class scale, the pelvis at idle stands at the class scale of Medium's
// height. Before the fix the first idle kept the Medium height (ratio ~1.0 on Light). Exit 2 when either class is off by
// more than 0.02, or the pelvis is missing.
const pelvis = a => report.find(r => r.archetype === a && r.cam === "full")?.heights?.pelvis;
const verdict = {};
for (const [archetype, scale] of [["light", 0.85], ["heavy", 1.15]]) {
  const ratio = pelvis(archetype) / pelvis("medium");
  verdict[archetype] = { scale, ratio: +ratio.toFixed(4), pass: Number.isFinite(ratio) && Math.abs(ratio - scale) <= 0.02 };
}
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify({ verdict, shots: report }, null, 1) + "\n");
console.log("verdict", JSON.stringify(verdict));
process.exit(Object.values(verdict).every(v => v.pass) ? 0 : 2);
