// Body-type review captures (6 Nov 2026): every review outfit in every Medium body type, on the live-index server and
// the Season 12 preview server, from fixed cameras. A capture never judges; the sheets are for looking at full size.
//
//   node scripts/body-types/capture-review.mjs OUT_DIR [--only outfitId] [--servers live,s12]
//
// Needs serve-preview.mjs running on 5191 (live) and 5192 (--preview s12-bodytype-preview-v1). Each shot writes
// <server>/<outfit>/<bodyType>-<camera>.png and a .json record: the rig's source meshes with the morphs applied to each,
// the mesh files the page requested, and any console errors.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [OUT, ...rest] = process.argv.slice(2);
// --resume continues an interrupted run in the same folder: a shot whose .png and .json both exist is kept as it is
// and never retaken; the summary is rebuilt from every shot's .json.
const resume = rest.includes("--resume");
if (!OUT || (fs.existsSync(OUT) && !resume)) throw new Error(`Provide a new output folder (preserve ${OUT})`);
const option = (name) => { const i = rest.indexOf(name); return i >= 0 ? rest[i + 1] : undefined; };
const only = option("--only");

// --ports live=5193,s12=5194: other servers than stage 1's (whole-catalogue refresh, 6 Nov 2026).
const PORTS = Object.fromEntries((option("--ports") ?? "live=5191,s12=5192").split(",").map(p => p.split("=")));
const ALL_SERVERS = { live: `http://127.0.0.1:${PORTS.live}`, s12: `http://127.0.0.1:${PORTS.s12}` };
const SERVERS = Object.fromEntries(Object.entries(ALL_SERVERS)
  .filter(([name]) => (option("--servers") ?? "live,s12").split(",").includes(name)));
const BASE = { face: "head-face-01-base", lowerBody: "casual-loosejeans-denim-darkblue", feet: "casual-tallsneakers-canvas" };
// --outfits FILE: {name: slots} replaces the stage 1 set below.
const STAGE1_OUTFITS = {
  "default-tee": { ...BASE, upperBody: "casual-basictshirt-cotton-black" },
  "zip-hoodie": { ...BASE, upperBody: "casual-hoodiezipup-cotton-black" },
  "bomber": { ...BASE, upperBody: "streetwear-oversizedbomberjacket-nylon-vanguard" },
  "padded-shirt": { ...BASE, upperBody: "sport-paddedshirt-nylon-vaiiya" },
  "rolled-sleeves": { ...BASE, upperBody: "casual-shirtrolledupsleeves-cotton" },
  "short-dress": { ...BASE, upperBody: "casual-shortdress-cotton" },
  "tech-crop-top": { ...BASE, upperBody: "streetwear-techcroptop-nylon-ivada" },
};
export const OUTFITS = option("--outfits") ? JSON.parse(fs.readFileSync(option("--outfits"), "utf8")) : STAGE1_OUTFITS;
// --body-types masculine,feminine picks a subset (default: all three).
const BODY_TYPES = ["masculine", "feminine", "androgynous"]
  .filter(type => (option("--body-types") ?? "masculine,feminine,androgynous").split(",").includes(type));
// Waist cameras (front and back at hip height) look at waistbands and hems up close; --cameras picks a subset.
// back and sideleft (S12 item refresh tier 1, 12 Nov 2026): both sides and both hands.
const ALL_CAMERAS = { front: "0,1.25,1.9,0,1.25,0", side: "1.9,1.25,0,0,1.25,0", full: "0,0.95,4.3,0,0.95,0",
  waist: "0,1.0,1.5,0,1.0,0", waistback: "0,1.0,-1.5,0,1.0,0", back: "0,1.25,-1.9,0,1.25,0",
  sideleft: "-1.9,1.25,0,0,1.25,0",
  // Feet cameras (tier 2, 23 Nov 2026): the others frame head to thigh, so footwear was never in view.
  feet: "0,0.45,1.3,0,0.2,0", feetback: "0,0.45,-1.3,0,0.2,0", feetside: "-1.3,0.45,0,0,0.2,0",
  // The right foot's outer side (C0b review, 25 Nov 2026): sneaker prints sit on both outer sides.
  feetright: "1.3,0.45,0,0,0.2,0",
  // Close on the right shoe's outer side, a little from the front and above, like the feet icons.
  shoeright: "-0.86,0.35,0.25,-0.11,0.1,0.05",
  // Hand close-ups (S12 tier 2 C3, 1 Dec 2026). r = the character's right hand (mesh −x; the character faces +z).
  // The still pose (anim=0) is not the bind pose: the arms sweep down and back, and triangulating the front and side
  // shots puts each hand near (±0.47, 0.99, −0.30) and the wrist near (±0.45, 1.05, −0.27), with the palm facing in
  // and back. Each camera aims at (±0.45, 1.05, −0.26) from 1.0 m (a 0.5 × 0.68 m view at fov 28, so a 10 cm error
  // stays in frame): front from the front; out from the outer side (the back of the hand); in from behind on the
  // inner side, below the shoulder line (the palm).
  handrfront: "-0.45,1.15,0.74,-0.45,1.05,-0.26", handrout: "-1.43,1.15,-0.46,-0.45,1.05,-0.26", handrin: "0.15,1.15,-1.06,-0.45,1.05,-0.26",
  handlfront: "0.45,1.15,0.74,0.45,1.05,-0.26", handlout: "1.43,1.15,-0.46,0.45,1.05,-0.26", handlin: "-0.15,1.15,-1.06,0.45,1.05,-0.26",
  // Head close-ups (re-convert Mohawk check, 1 Dec 2026): about 0.95 m from the head (a 0.47 m view, y 1.52 to 2.0:
  // the chin is near 1.6 and Mohawk spikes reach about 1.96 in the still shots), front, and a three-quarter view
  // from the character's right front like the hair icons (T_UI_Hairs_*).
  head: "0,1.78,0.95,0,1.76,0", head34r: "-0.55,1.82,0.75,0,1.76,0" };
// --camera-scale s (S12 tier 2 C3, 1 Dec 2026): multiply every camera's position and target by s. The Light and Heavy
// archetypes scale the whole character about the origin (skeletonScale 0.85 / 1.15), so the close cameras need it.
const CAMERA_SCALE = Number(option("--camera-scale") ?? 1);
if (!(CAMERA_SCALE > 0)) throw new Error("--camera-scale must be a positive number");
const CAMERAS = Object.fromEntries(Object.entries(ALL_CAMERAS)
  .filter(([name]) => (option("--cameras") ?? "front,side,full").split(",").includes(name))
  .map(([name, cam]) => [name, CAMERA_SCALE === 1 ? cam : cam.split(",").map(v => +(Number(v) * CAMERA_SCALE).toFixed(4)).join(",")]));
// --query "anim=outfit-idle&animTime=6&sway=0": extra viewer switches for every shot. Main plays the outfit idle by
// default but holds still in automated browsers; ?anim=<clip>&animTime=<s> holds a clip paused at that time, so two
// servers capture the same frame (AnimationControls.tsx).
const QUERY = option("--query") ? `&${option("--query")}` : "";
// --archetype light|heavy (S12 tier 2 C2, 27 Nov 2026): every outfit carries that archetype; pass archetypes=on in
// --query for the gated preview. The ?outfit= link this tool opens reads the archetype only from the outfit itself:
// `ar=` belongs to the short links, so `--query "ar=l"` alone still captures Medium.
const ARCHETYPE = option("--archetype");

const outfitUrl = (base, slots, bodyType, cam) => `${base}/?outfit=1.${Buffer.from(JSON.stringify({ slots,
  ...(ARCHETYPE ? { archetype: ARCHETYPE } : {}) })).toString("base64url")}&reconstructed=1&bodyType=${bodyType}&cam=${cam}&fov=28${QUERY}`;

const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({ viewport: { width: 1500, height: 1100 }, deviceScaleFactor: 1 });
const page = await context.newPage();
let errors = [];
page.on("console", m => { if (m.type() === "error") errors.push(m.text().split("\n")[0]); });
page.on("pageerror", e => errors.push(String(e).split("\n")[0]));
// Mesh requests per shot, from the browser's request log. (performance.getEntriesByType keeps 250 entries by
// default, and the material files fill it before the meshes load.) The app caches meshes it has already fetched, so
// a later shot on the same origin lists only new files; the summary unions them per server and outfit.
let meshRequests = [];
page.on("request", r => { if (/\.glb(\?|$)/.test(r.url())) meshRequests.push(new URL(r.url()).pathname); });

const summary = [];
for (const [server, base] of Object.entries(SERVERS))
  for (const [outfit, slots] of Object.entries(OUTFITS)) {
    if (only && outfit !== only) continue;
    for (const bodyType of BODY_TYPES) for (const [camera, cam] of Object.entries(CAMERAS)) {
      const file = path.join(OUT, server, outfit, `${bodyType}-${camera}.png`);
      const recordFile = file.replace(/\.png$/, ".json");
      if (resume && fs.existsSync(file) && fs.existsSync(recordFile)) {
        summary.push(JSON.parse(fs.readFileSync(recordFile, "utf8")));
        continue;
      }
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // One retry: a page reload under the shot (a dev-server full reload) loses the page context mid-screenshot.
      for (let attempt = 1; ; attempt++) {
        try {
          summary.push(await shoot(server, base, outfit, slots, bodyType, camera, cam, file));
          break;
        } catch (e) {
          if (attempt >= 2) throw e;
          console.log(server, outfit, bodyType, camera, "retry after", String(e).split("\n")[0]);
        }
      }
    }
  }
fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify({ at: new Date().toISOString(), shots: summary }, null, 1) + "\n");
await browser.close();

async function shoot(server, base, outfit, slots, bodyType, camera, cam, file) {
      errors = []; meshRequests = [];
      await page.goto(outfitUrl(base, slots, bodyType, cam), { waitUntil: "domcontentloaded", timeout: 180000 });
      await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: 180000 });
      // The viewer's own container goes full window, so the capture is the render surface only and large.
      await page.evaluate(() => {
        const canvas = document.querySelector("canvas");
        const host = canvas?.parentElement?.parentElement;
        if (!host) throw new Error("Viewer canvas not found");
        // Hide everything that is not on the canvas's own ancestor chain (panels, overlays, menus).
        for (let el = canvas; el && el !== document.body; el = el.parentElement)
          for (const sibling of el.parentElement?.children ?? []) if (sibling !== el) sibling.style.visibility = "hidden";
        // The canvas is transparent; one uniform light backdrop replaces the panel's own (left at its old size).
        Object.assign(host.style, { position: "fixed", inset: "0", width: "100vw", height: "100vh", zIndex: "9999",
          background: "#d3d8df" });
        document.body.style.background = "#14191f";
        window.dispatchEvent(new Event("resize"));
      });
      await page.waitForTimeout(2500); // resize, then let the temporal accumulator converge
      await page.locator("canvas").first().screenshot({ path: file });
      const record = await page.evaluate(() => {
        const meshes = [];
        window.__rigRoot.traverse(o => {
          if (o.isMesh && (o.userData.sourceMesh || o.userData.sourceBody) && !meshes.some(m => m.name === o.name))
            meshes.push({ name: o.name, morphs: o.userData.sourceFittingMorphs ?? [] });
        });
        return { meshes };
      });
      const row = { server, outfit, bodyType, camera, file: path.relative(OUT, file).replaceAll("\\", "/"),
        ...record, meshRequests: [...new Set(meshRequests)], errors: [...new Set(errors)] };
      fs.writeFileSync(file.replace(/\.png$/, ".json"), JSON.stringify(row, null, 1) + "\n");
      console.log(server, outfit, bodyType, camera, "meshes", record.meshes.length, "errors", row.errors.length);
      return row;
}
