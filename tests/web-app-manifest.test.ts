import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The home-screen app (3 Dec 2026): public/manifest.webmanifest, its icons, and the tags in index.html. The site is served
// from a base path (GitHub Pages: /the-finals-outfit/; other deployments: /), so every URL in the manifest is relative
// to the manifest itself, and index.html names the manifest through Vite's %BASE_URL%.

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "public/manifest.webmanifest"), "utf8")) as {
  id: string; name: string; short_name: string; start_url: string; scope: string; display: string;
  background_color: string; theme_color: string; icons: { src: string; sizes: string; type: string; purpose: string }[];
};
const html = readFileSync(join(root, "index.html"), "utf8");

/** Width and height from a PNG's IHDR chunk. */
function pngSize(path: string): number[] {
  const bytes = readFileSync(path);
  assert.equal(bytes.toString("latin1", 1, 4), "PNG", `${path} is a PNG`);
  return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
}

test("the manifest opens the app at the deployment's own base path, without browser bars", () => {
  assert.equal(manifest.display, "standalone");
  for (const base of ["https://chronohaxx.github.io/the-finals-outfit/", "https://example.pages.dev/"]) {
    const at = new URL("manifest.webmanifest", base);
    assert.equal(new URL(manifest.start_url, at).href, base, `start_url under ${base}`);
    assert.equal(new URL(manifest.scope, at).href, base, `scope under ${base}`);
  }
  // Browsers resolve `id` against the start URL's ORIGIN, not the manifest's folder ("./" was the whole github.io account).
  // It is the app's identity for good: changing it later makes a second app for everyone who installed the first.
  const live = "https://chronohaxx.github.io/the-finals-outfit/";
  assert.equal(new URL(manifest.id, new URL(manifest.start_url, live).origin).href, live);
  // The builder is a hash router: the start URL must not carry a route or a query of its own.
  assert.doesNotMatch(manifest.start_url, /[#?]/);
});

test("every manifest URL is relative, and every icon exists at its stated size", () => {
  for (const url of [manifest.start_url, manifest.scope, ...manifest.icons.map(icon => icon.src)])
    assert.doesNotMatch(url, /^(?:\/|[a-z]+:)/i, `${url} is relative to the manifest`);
  assert.ok(manifest.icons.some(icon => icon.sizes === "192x192" && icon.purpose === "any"), "a 192 icon");
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512" && icon.purpose === "any"), "a 512 icon");
  assert.ok(manifest.icons.some(icon => icon.purpose === "maskable"), "a maskable icon for shaped launchers");
  for (const icon of manifest.icons) {
    const path = join(root, "public", icon.src);
    assert.ok(existsSync(path), icon.src);
    assert.equal(icon.type, "image/png");
    assert.deepEqual(pngSize(path), icon.sizes.split("x").map(Number), icon.src);
  }
});

test("index.html links the manifest and the iOS home-screen tags through the base path", () => {
  assert.match(html, /<link rel="manifest" href="%BASE_URL%manifest\.webmanifest" \/>/);
  const touch = html.match(/<link rel="apple-touch-icon" href="%BASE_URL%([^"]+)" \/>/);
  assert.ok(touch, "apple-touch-icon");
  assert.deepEqual(pngSize(join(root, "public", touch[1])), [180, 180]);
  assert.match(html, /<meta name="apple-mobile-web-app-capable" content="yes" \/>/);
  // The page keeps clear of the translucent status bar with --frame-top (src/index.css); the two go together.
  assert.match(html, /<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" \/>/);
  assert.match(html, /viewport-fit=cover/);
  const css = readFileSync(join(root, "src/index.css"), "utf8");
  assert.match(css, /@media \(display-mode: standalone\) \{\s*--frame-top: env\(safe-area-inset-top, 0px\);/);
  // The theme matches the page, so the status bar and the launch screen do not flash another colour.
  const theme = html.match(/<meta name="theme-color" content="([^"]+)" \/>/)?.[1];
  assert.equal(manifest.theme_color, theme);
  assert.equal(manifest.background_color, theme);
});
