import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectNotices, cssImportedPackages, declaredLicence, packageOf, renderNotices } from "./third-party-notices";

// The build's third-party-licenses.txt (vite.config.ts): which package a bundled file belongs to, what licence it
// declares, and a refusal for a shipped package that declares none.

test("a bundled file maps to its innermost installed package", () => {
  assert.deepEqual(packageOf("E:/site/node_modules/react/cjs/react.production.js"),
    { dir: "E:/site/node_modules/react", name: "react" });
  assert.deepEqual(packageOf("\0E:\\site\\node_modules\\@react-three\\fiber\\dist\\index.js?commonjs-proxy"),
    { dir: "E:/site/node_modules/@react-three/fiber", name: "@react-three/fiber" });
  assert.deepEqual(packageOf("/s/node_modules/@react-three/drei/node_modules/three-stdlib/index.js"),
    { dir: "/s/node_modules/@react-three/drei/node_modules/three-stdlib", name: "three-stdlib" });
  assert.deepEqual(packageOf("node_modules/@fontsource-variable/saira/files/saira-latin-wdth-normal.woff2"),
    { dir: "node_modules/@fontsource-variable/saira", name: "@fontsource-variable/saira" });
  for (const own of ["E:/site/src/main.tsx", "\0vite/preload-helper.js", "E:/my_node_modules/x/y.js", "/s/node_modules/.vite/deps/a.js"])
    assert.equal(packageOf(own), null, own);
});

test("a stylesheet's bare @imports name the packages it inlines", () => {
  const css = `@import "tailwindcss";\n@import "@fontsource-variable/saira/wdth.css";\n@import url("./local.css");\n`
    + `@import 'https://fonts.example/x.css';\n@import "/abs.css";`;
  assert.deepEqual(cssImportedPackages(css), ["tailwindcss", "@fontsource-variable/saira"]);
});

test("the declared licence reads every package.json form", () => {
  assert.equal(declaredLicence({ license: "MIT" }), "MIT");
  assert.equal(declaredLicence({ license: { type: "ISC" } }), "ISC");
  assert.equal(declaredLicence({ licenses: [{ type: "MIT" }, { type: "Apache-2.0" }] }), "MIT OR Apache-2.0");
  assert.equal(declaredLicence({ license: " " }), null);
  assert.equal(declaredLicence({}), null);
});

test("notices list each package once with its licence text, and refuse a package with no licence at all", () => {
  const root = mkdtempSync(join(tmpdir(), "third-party-notices-"));
  try {
    const install = (dir: string, manifest: object, files: Record<string, string> = {}) => {
      mkdirSync(join(root, dir), { recursive: true });
      writeFileSync(join(root, dir, "package.json"), JSON.stringify(manifest));
      for (const [file, text] of Object.entries(files)) writeFileSync(join(root, dir, file), text);
    };
    install("node_modules/zeta", { name: "zeta", version: "1.0.0", license: "MIT" }, { "LICENSE": "MIT text\r\nline two\r\n" });
    install("node_modules/@scope/alpha", { name: "@scope/alpha", version: "2.0.0", license: "MIT",
      author: { name: "A. Author" }, repository: { url: "git+https://github.com/scope/alpha.git" } });
    install("node_modules/dual", { name: "dual", version: "3.0.0" }, { "LICENSE-MIT": "mit", "LICENCE-APACHE": "apache", "README.md": "no" });
    install("node_modules/outer/node_modules/zeta", { name: "zeta", version: "1.0.0", license: "MIT" }, { "LICENSE": "MIT text" });
    install("node_modules/nothing", { name: "nothing", version: "0.1.0" });

    const { notices, problems } = collectNotices(["node_modules/zeta", "node_modules/@scope/alpha", "node_modules/dual",
      join(root, "node_modules/outer/node_modules/zeta"), "node_modules/nothing"], root);
    assert.deepEqual(notices.map(notice => `${notice.name}@${notice.version}`), ["@scope/alpha@2.0.0", "dual@3.0.0", "zeta@1.0.0"]);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /nothing@0\.1\.0 .*declares no licence and has no licence file/);
    assert.deepEqual(notices.find(notice => notice.name === "dual")?.files.map(file => file.file), ["LICENCE-APACHE", "LICENSE-MIT"]);

    const text = renderNotices(notices);
    assert.match(text, /^Third-party licences\n/);
    assert.match(text, /\nzeta@1\.0\.0\nLicence: MIT\n\nMIT text\nline two\n/, "licence text, with Windows line ends normalised");
    assert.match(text, /\n@scope\/alpha@2\.0\.0\nLicence: MIT\n\nThe package ships no licence file\..*\nAuthor: A\. Author\nRepository: https:\/\/github\.com\/scope\/alpha\n/);
    assert.match(text, /\ndual@3\.0\.0\nLicence: see the licence text below\n\n--- LICENCE-APACHE ---\n\napache\n\n--- LICENSE-MIT ---\n\nmit\n/);
    assert.ok(text.indexOf("@scope/alpha@2.0.0\nLicence") < text.indexOf("dual@3.0.0\nLicence"), "sorted by name");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
