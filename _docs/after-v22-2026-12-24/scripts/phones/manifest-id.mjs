import { readFileSync } from "node:fs";
const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
const start = new URL(m.start_url, "https://chronohaxx.github.io/the-finals-outfit/manifest.webmanifest");
// W3C Web App Manifest, "id member": parsed against start_url's ORIGIN (not the manifest's URL); absent: start_url itself.
console.log("start_url:", start.href, "\nid as browsers resolve it:", new URL(m.id, start.origin).href, "\nid if the member is removed:", start.href);
