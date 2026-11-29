// Class-UV-sets captures (28 Nov 2026): the UNAPPLIED G1 dry run on active 1eb45412 ($M/class-uv-sets-dryrun-1eb4:
// assets 1862a0b7, list d7fee70f) through the read-only overlay
// (overlay_server.py on 5199 serves the main checkout's public/ with the dry run's index and its 4 Light meshes; vite on
// 5181 from the worktree, .env.local VITE_ASSETS_BASE=http://127.0.0.1:5199/; emotes from the live animations host).
// Light against Medium for the rows whose items are whole on Light after G1 alone:
//   socks  SK_Socks_Quarter_L under cotton (mariachi, cleats, camo shoes) and wool (mariachi lawyerblack, the UV1 -> UV0
//          alias) materials, worn with black basic shorts so the socks show; ankle views, idle, a kick and its landing;
//   tutu   SK_Ballerina_TutuSkirt_L (three colours); full, back and hip views, idle and the kick.
// DemonFishnet_L and SwatVestSamurai_L join the index too, but their items need other Light meshes first (G2, G3), so
// nothing can show them yet.
// Usage: node capture.mjs <out dir> [--only socks|tutu]
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [OUT, ...rest] = process.argv.slice(2);
const only = rest.includes("--only") ? rest[rest.indexOf("--only") + 1] : null;
const BASE = "http://127.0.0.1:5181";
const CAM = {
  full: "0,0.95,5.2,0,0.95,0", back: "0,0.95,-5.2,0,0.95,0", hips: "1.6,1.0,2.6,0,0.9,0",
  feet: "0.9,0.35,1.6,0,0.12,0", feetSide: "2.6,0.55,0.4,0,0.35,0", feetBack: "-0.6,0.35,-1.6,0,0.12,0",
};
const POSES = {
  idle: "anim=outfit-idle&animTime=6",
  kick: "anim=tornado-kick&animTime=2.2",
  landing: "anim=tornado-kick&animTime=3.6",
};
const SHORTS = "casual-basicshorts-cotton-black";
// [group, slot, items, items in every pose and view, cameras, poses, extra slots]
const ROWS = [
  ["socks", "feet", ["mexico-mariachishoes-leather", "mexico-mariachishoes-leather-lawyerblack", "sport-cleats-leather",
    "streetwear-shoes-rubber-camo"], ["mexico-mariachishoes-leather", "mexico-mariachishoes-leather-lawyerblack"],
    ["feet", "feetSide", "feetBack"], ["idle", "kick", "landing"], { lowerBody: SHORTS }],
  ["tutu", "lowerBody", ["ballerina-tutuskirtwithtights-nylon", "ballerina-tutuskirtwithtights-nylon-black",
    "ballerina-tutuskirtwithtights-nylon-red"], ["ballerina-tutuskirtwithtights-nylon"],
    ["full", "back", "hips"], ["idle", "kick"], {}],
];
const url = (slots, archetype, cam, pose) => `${BASE}/?outfit=1.${Buffer.from(JSON.stringify({ slots, archetype }))
  .toString("base64url")}&reconstructed=1&cam=${cam}&fov=28&archetypes=on&${pose}`;

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await (await browser.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1 })).newPage();
let errors = [];
page.on("console", m => { if (m.type() === "error") errors.push(m.text().split("\n")[0]); });
page.on("pageerror", e => errors.push(String(e).split("\n")[0]));
await page.goto(`${BASE}/?reconstructed=1&archetypes=on&anim=0`, { waitUntil: "domcontentloaded", timeout: 180000 });
await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
const start = await page.evaluate(async () => (await import("/src/store/useBuildStore.ts")).startingOutfit());
fs.mkdirSync(OUT, { recursive: true });
const report = [];
for (const [group, slot, items, full, cams, poses, extra] of ROWS) {
  if (only && only !== group) continue;
  for (const item of items) for (const pose of (full.includes(item) ? poses : ["idle"])) for (const archetype of ["light", "medium"])
    for (const cam of (full.includes(item) ? cams : cams.slice(0, 1))) {
      errors = [];
      const slots = { ...start, ...extra, [slot]: item };
      await page.goto(url(slots, archetype, CAM[cam], POSES[pose]), { waitUntil: "domcontentloaded", timeout: 180000 });
      await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 300000 });
      await page.waitForTimeout(1500);
      const notice = await page.evaluate(() => document.querySelector("[data-class-notice]")?.textContent ?? null);
      const meshes = await page.evaluate(() => [...performance.getEntriesByType("resource")].map(e => e.name)
        .filter(u => /SK_(Socks_Quarter|Ballerina_TutuSkirt)_[LM]\.glb/.test(u)).map(u => u.split("/").pop()));
      await page.evaluate(() => {
        const canvas = document.querySelector("canvas"); const host = canvas?.parentElement?.parentElement;
        if (!host) throw new Error("Viewer canvas not found");
        for (let el = canvas; el && el !== document.body; el = el.parentElement)
          for (const sibling of el.parentElement?.children ?? []) if (sibling !== el) sibling.style.visibility = "hidden";
        Object.assign(host.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "9999", background: "#d3d8df" });
        window.dispatchEvent(new Event("resize"));
      });
      await page.waitForTimeout(2500);
      const file = `${group}.${item}.${pose}.${cam}.${archetype}.png`;
      await page.locator("canvas").first().screenshot({ path: path.join(OUT, file) });
      const missing = notice ? (notice.match(/yet: ([^.]*)\./)?.[1] ?? "").split(", ").filter(Boolean) : [];
      const row = { group, item, pose, cam, archetype, meshes: [...new Set(meshes)], notOnClass: missing,
        errors: [...new Set(errors)], file };
      report.push(row);
      console.log(item, pose, cam, archetype, "meshes", row.meshes.join(",") || "-", "notOnClass", missing.join(" | ") || "-",
        "errors", row.errors.length);
    }
}
fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 1) + "\n");
await browser.close();
