import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CREDIT_SECTIONS, LIBRARY_PACKAGES, NAME_GAME_FILE_TOOLS, THIRD_PARTY_NOTICES_PATH, creditSections, creditStrings,
  creditsLintExempt } from "../src/data/credits";
import { builderHashParams, creditsPath, modeOfPath } from "../src/lib/site-mode";
import { lintPublicText, parseDenylist } from "../src/lib/public-text";
import { VENDORED_LIBS } from "../scripts/lib/third-party-notices";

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

test("code that three.js copies in from other projects is credited in the libraries section too", () => {
  const credited = new Set(libraries?.credits.map(credit => credit.name));
  for (const lib of VENDORED_LIBS) assert.ok(credited.has(lib.credit), `${lib.file}: no "${lib.credit}" library credit`);
});

// The page is public text. With the game-file tools named it may break only that one rule; without them it passes every
// rule. CI sets PUBLIC_TEXT_DENYLIST, so the private denylist is checked there with no exemption.
test("both forms of the page pass the public-text check, and only the named form names the game-file tools", () => {
  const privateTerms = parseDenylist(process.env.PUBLIC_TEXT_DENYLIST);
  const toolNames = /FModel|CUE4Parse|UEFormat|fmodel\.app/i;
  for (const named of [false, true]) {
    const sections = creditSections(named);
    const problems = creditStrings(sections).flatMap(({ text, where }) => lintPublicText(text, where, privateTerms, creditsLintExempt(named)));
    assert.deepEqual(problems, [], `named=${named}`);
    assert.equal(toolNames.test(JSON.stringify(sections)), named, `named=${named}: tool names, links included`);
  }

  assert.deepEqual(CREDIT_SECTIONS, creditSections(NAME_GAME_FILE_TOOLS));
  assert.deepEqual(creditsLintExempt(false), []);
});

// Review of PR #158: the page described iPhone AR that the default build does not have. The Quick Look credit is there
// only in a build that carries Quick Look (src/lib/ar-flag.ts); both forms pass the public-text check.
test("the AR Quick Look credit shows only in a build with Quick Look, and both forms are clean", () => {
  const names = (quickLook: boolean) => creditSections(NAME_GAME_FILE_TOOLS, quickLook).flatMap(s => s.credits.map(c => c.name));
  assert.ok(!names(false).includes("model-viewer"), "default build: no iPhone AR to credit");
  assert.ok(names(true).includes("model-viewer"), "a build with Quick Look credits the pattern it follows");
  assert.ok(!CREDIT_SECTIONS.flatMap(s => s.credits).some(c => /Quick Look|iPhone/.test(c.what)), "this build (flag unset): no iPhone AR claim");
  for (const quickLook of [false, true]) {
    const problems = creditStrings(creditSections(NAME_GAME_FILE_TOOLS, quickLook))
      .flatMap(({ text, where }) => lintPublicText(text, where, parseDenylist(process.env.PUBLIC_TEXT_DENYLIST), creditsLintExempt()));
    assert.deepEqual(problems, [], `quickLook=${quickLook}`);
  }
});

// 24 Dec 2026: Android's View in AR shows only at a test address, so only there does three.js's credit describe it.
test("three.js's credit names View in AR only where the page offers it", () => {
  const what = (webXrAr?: boolean) => creditSections(NAME_GAME_FILE_TOOLS, false, webXrAr).flatMap(s => s.credits)
    .find(c => c.name === "three.js")!.what;
  assert.equal(what(), "3D rendering.", "an ordinary visit");
  assert.match(what(true), /^3D rendering\. .*View in AR/);
  const problems = creditStrings(creditSections(NAME_GAME_FILE_TOOLS, true, true))
    .flatMap(({ text, where }) => lintPublicText(text, where, parseDenylist(process.env.PUBLIC_TEXT_DENYLIST), creditsLintExempt()));
  assert.deepEqual(problems, []);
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
