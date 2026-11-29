// One-off: is a Light body grounded on the live site? Starting outfit, idle at 6 s, Light then Medium, full view.
// Usage: node live-ground.mjs <outfits.json> <out dir>
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [OUTFITS, OUT] = process.argv.slice(2);
const start = JSON.parse(fs.readFileSync(OUTFITS, "utf8")).find(o => o.id === "starting-outfit").slots;
const BASE = "https://chronohaxx.github.io/the-finals-outfit/";
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await (await browser.newContext({ viewport: { width: 1500, height: 1100 } })).newPage();
  for (const archetype of ["light", "medium"]) {
    const outfit = Buffer.from(JSON.stringify({ slots: start, archetype })).toString("base64url");
    await page.goto(`${BASE}?outfit=1.${outfit}&cam=0,0.95,5.2,0,0.95,0&fov=28&anim=outfit-idle&animTime=6`,
      { waitUntil: "domcontentloaded", timeout: 120000 });
    await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 240000 }).catch(() => {});
    await page.waitForTimeout(4000);
    await page.locator("canvas").first().screenshot({ path: path.join(OUT, `live.${archetype}.png`) });
    console.log(archetype, "shot");
  }
} finally { await browser.close(); }
