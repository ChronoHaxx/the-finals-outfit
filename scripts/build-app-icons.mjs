// Home-screen icons for the web app manifest (public/manifest.webmanifest) and iOS's apple-touch-icon, drawn from the
// site's own favicon (public/favicon.svg). Re-run after the favicon changes: node scripts/build-app-icons.mjs
//
// - icon-192/512: the favicon as it is ("any" purpose), its cut corner transparent.
// - icon-maskable-512: on the page colour, inside the maskable safe zone (the middle 80% circle), for Android's shaped
//   launcher icons.
// - apple-touch-icon (180): on the page colour; iOS rounds the corners itself and would fill transparency with black.
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const svg = readFileSync(join(root, "public/favicon.svg"));
const out = join(root, "public/icons");
const PAGE = "#09090b"; // --color-ink-950, the manifest's background_color
mkdirSync(out, { recursive: true });

const render = (size) => sharp(svg, { density: Math.ceil(72 * size / 32) }).resize(size, size).png();

async function plain(size, name) {
  await render(size).toFile(join(out, name));
}

async function onPage(size, inner, name) {
  const art = await render(Math.round(size * inner)).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: PAGE } })
    .composite([{ input: art, gravity: "centre" }]).png().toFile(join(out, name));
}

await plain(192, "icon-192.png");
await plain(512, "icon-512.png");
await onPage(512, 0.6, "icon-maskable-512.png");
await onPage(180, 0.7, "apple-touch-icon.png");
console.log(`wrote 4 icons to ${out}`);
