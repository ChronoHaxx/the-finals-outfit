import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CREDIT_SECTIONS, LIBRARY_PACKAGES, THIRD_PARTY_NOTICES_PATH } from "../src/data/credits";
import { builderHashParams, creditsPath, modeOfPath } from "../src/lib/site-mode";

// The Credits page (#/credits, 1 Dec 2026), following the owner's rule of 30 Nov 2026: everyone the site builds on gets
// credit, and every open-source library that runs in it is named. These checks keep the list from falling behind.

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { dependencies: Record<string, string> };
const credits = CREDIT_SECTIONS.flatMap(section => section.credits);
const libraries = CREDIT_SECTIONS.find(section => section.id === "libraries");

test("every runtime dependency is credited in the libraries section", () => {
  assert.ok(libraries, "a libraries section");
  const credited = new Set(libraries.credits.map(credit => credit.name));
  for (const name of Object.keys(LIBRARY_PACKAGES))
    assert.ok(credited.has(name), `LIBRARY_PACKAGES names "${name}", which is not a credit in the libraries section`);
  for (const dependency of Object.keys(manifest.dependencies)) {
    const credit = Object.entries(LIBRARY_PACKAGES).find(([, packages]) => packages.includes(dependency))?.[0];
    assert.ok(credit, `package.json depends on ${dependency}, but no library credit lists it (src/data/credits.ts)`);
  }
});

test("every credit says what it is for, and links only over https", () => {
  for (const credit of credits) {
    assert.ok(credit.name.trim(), "a name");
    assert.ok(credit.what.trim(), `${credit.name}: what it is for`);
    if (credit.url !== undefined) assert.match(credit.url, /^https:\/\/[^\s]+$/, `${credit.name}: an https link`);
  }
});

test("sections and credits are unique, so the page's ids and keys are", () => {
  const ids = CREDIT_SECTIONS.map(section => section.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const section of CREDIT_SECTIONS) {
    const names = section.credits.map(credit => credit.name);
    assert.equal(new Set(names).size, names.length, section.id);
  }
});

test("the credits route follows the site mode and is never read as an outfit link", () => {
  assert.deepEqual([creditsPath("global"), creditsPath("chinals")], ["/credits", "/chinals/credits"]);
  assert.equal(modeOfPath("/chinals/credits"), "chinals");
  assert.equal(modeOfPath("/credits"), "global");
  // The page carries the outfit's ?o= for its Back link; reloading it must not open that as a link.
  assert.equal(builderHashParams("#/credits?o=2.1"), null);
  assert.equal(builderHashParams("#/chinals/credits?o=2.1"), null);
  assert.equal(THIRD_PARTY_NOTICES_PATH, "third-party-licenses.txt");
});
