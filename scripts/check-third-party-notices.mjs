// After `npm run build`: the licence notices the Credits page links to were written, and every package they list has
// its licence text. The build itself fails on shipped code it cannot credit (vite.config.ts, thirdPartyNotices); this
// catches a build that skipped the plugin or wrote an empty or malformed file.
// Usage: node scripts/check-third-party-notices.mjs [dist]
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve(process.argv[2] ?? "dist");
const path = resolve(dist, "third-party-licenses.txt");
const fail = message => { console.error(`third-party-licenses.txt: ${message}`); process.exit(1); };

if (!existsSync(path)) fail(`missing from ${dist}`);
const [header, ...entries] = readFileSync(path, "utf8").split(`\n\n${"=".repeat(80)}\n`);
const count = Number(header.match(/\n(\d+) packages:\n/)?.[1]);
if (!count) fail("no package count in the header");
const listed = header.split(/\n\d+ packages:\n/)[1]?.split("\n")
  .map(line => line.match(/^ {2}(\S+@\S+) \(.+\)$/)?.[1] ?? `malformed line "${line}"`) ?? [];
const malformed = listed.find(name => name.startsWith("malformed"));
if (malformed) fail(`the header has a ${malformed}`);
if (listed.length !== count || entries.length !== count)
  fail(`the header says ${count} packages, lists ${listed.length} and has ${entries.length} entries`);
entries.forEach((entry, index) => {
  const [name, licence] = entry.split("\n");
  if (name !== listed[index]) fail(`entry ${index + 1} is ${name}, but the header lists ${listed[index]} there`);
  if (!licence?.startsWith("Licence: ")) fail(`${name} has no licence line`);
  const body = entry.split("\n\n").slice(1).join("\n\n");
  if (body.length < 300 || !/licen[cs]e|permission/i.test(body)) fail(`${name} has no licence text`);
});
for (const required of ["three@", "react@", "vite@"])
  if (!listed.some(name => name.startsWith(required))) fail(`${required.slice(0, -1)} is not listed, though every build ships it`);
console.log(`third-party-licenses.txt: ${count} packages, each with its licence text`);
