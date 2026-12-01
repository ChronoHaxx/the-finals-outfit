import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectNotices, cssImportedPackages, declaredLicence, mitLicence, packageOf, renderNotices, VENDORED_LIBS,
  vendoredNotice, vendoredOf, viteNotice } from "./third-party-notices";

// The build's third-party-licenses.txt (vite.config.ts): which package a bundled file belongs to, what licence it
// declares, the code a package copied in from elsewhere, Vite's helpers, and a refusal for anything shipped without a
// licence text.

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

test("notices list each package once with its licence text, and refuse a package with no licence text", () => {
  const root = mkdtempSync(join(tmpdir(), "third-party-notices-"));
  try {
    const install = (dir: string, manifest: object, files: Record<string, string> = {}) => {
      mkdirSync(join(root, dir), { recursive: true });
      writeFileSync(join(root, dir, "package.json"), JSON.stringify(manifest));
      for (const [file, text] of Object.entries(files)) writeFileSync(join(root, dir, file), text);
    };
    install("node_modules/zeta", { name: "zeta", version: "1.0.0", license: "MIT" }, { "LICENSE": "MIT text\r\nline two\r\n" });
    install("node_modules/@scope/alpha", { name: "@scope/alpha", version: "2.0.0", license: "MIT",
      repository: { url: "git+https://github.com/scope/alpha.git" } }, { "LICENSE.md": "alpha text" });
    install("node_modules/dual", { name: "dual", version: "3.0.0" }, { "LICENSE-MIT": "mit", "LICENCE-APACHE": "apache", "README.md": "no" });
    install("node_modules/outer/node_modules/zeta", { name: "zeta", version: "1.0.0", license: "MIT" }, { "LICENSE": "MIT text" });
    install("node_modules/nothing", { name: "nothing", version: "0.1.0" });
    // Both declare MIT and ship no licence file: fiber's upstream text is in LICENCE_TEXT_OVERRIDES, the other's is not.
    install("node_modules/@react-three/fiber", { name: "@react-three/fiber", version: "9.0.0", license: "MIT" });
    install("node_modules/declares-only", { name: "declares-only", version: "1.0.0", license: "MIT" });

    const { notices, problems } = collectNotices(["node_modules/zeta", "node_modules/@scope/alpha", "node_modules/dual",
      join(root, "node_modules/outer/node_modules/zeta"), "node_modules/nothing", "node_modules/@react-three/fiber",
      "node_modules/declares-only"], root);
    assert.deepEqual(notices.map(notice => `${notice.name}@${notice.version}`),
      ["@react-three/fiber@9.0.0", "@scope/alpha@2.0.0", "dual@3.0.0", "zeta@1.0.0"]);
    assert.equal(problems.length, 2);
    assert.match(problems[0], /nothing@0\.1\.0 .*has no licence file: add its upstream licence text/);
    assert.match(problems[1], /declares-only@1\.0\.0 .*has no licence file \(it declares MIT\)/);
    assert.equal(notices[0].files[0].text, mitLicence("Copyright (c) 2019-2025 Poimandres"));
    assert.deepEqual(notices.find(notice => notice.name === "dual")?.files.map(file => file.file), ["LICENCE-APACHE", "LICENSE-MIT"]);

    const text = renderNotices(notices);
    assert.match(text, /^Third-party licences\n/);
    assert.match(text, /\nzeta@1\.0\.0\nLicence: MIT\n\nMIT text\nline two\n/, "licence text, with Windows line ends normalised");
    assert.match(text, /\n@scope\/alpha@2\.0\.0\nLicence: MIT\nRepository: https:\/\/github\.com\/scope\/alpha\n\nalpha text\n/);
    assert.match(text, /\ndual@3\.0\.0\nLicence: see the licence text below\n\n--- LICENCE-APACHE ---\n\napache\n\n--- LICENSE-MIT ---\n\nmit\n/);
    assert.ok(text.indexOf("@scope/alpha@2.0.0\nLicence") < text.indexOf("dual@3.0.0\nLicence"), "sorted by name");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("code a package copied in from elsewhere gets its own notice, and an unlisted libs/ file is caught", () => {
  const fflate = VENDORED_LIBS.find(lib => lib.name === "fflate")!;
  const meshopt = VENDORED_LIBS.find(lib => lib.credit === "meshoptimizer")!;
  assert.equal(vendoredOf("E:/site/node_modules/three/examples/jsm/libs/fflate.module.js"), fflate);
  assert.equal(vendoredOf("\0E:\\site\\node_modules\\three\\examples\\jsm\\libs\\meshopt_decoder.module.js?x"), meshopt);
  assert.equal(vendoredOf("E:/site/node_modules/three/examples/jsm/libs/zstddec.module.js"), "unlisted");
  assert.equal(vendoredOf("E:/site/node_modules/three-stdlib/libs/MeshoptDecoder.js"), "unlisted");
  for (const other of ["E:/site/node_modules/three/build/three.module.js", "E:/site/src/libs/x.ts", "\0vite/preload-helper.js"])
    assert.equal(vendoredOf(other), null, other);

  const root = mkdtempSync(join(tmpdir(), "third-party-vendored-"));
  try {
    const shipped = join(root, "fflate.module.js");
    writeFileSync(shipped, "/*!\nfflate - fast JavaScript compression/decompression\nversion 0.8.2\n*/\nvar x = 1;");
    const { notice, problem } = vendoredNotice(fflate, shipped);
    assert.equal(problem, undefined);
    assert.equal(notice?.files[0].text, mitLicence("Copyright (c) 2023 Arjun Barrett"));
    assert.match(renderNotices([notice!]), new RegExp("\\nfflate@0\\.8\\.2\\nLicence: MIT\\n"
      + "Copied into three\\.js as examples/jsm/libs/fflate\\.module\\.js\\.\\n"
      + "Repository: https://github\\.com/101arrowz/fflate\\n\\nMIT License\\n\\nCopyright \\(c\\) 2023 Arjun Barrett\\n"));
    writeFileSync(shipped, "/*!\nfflate\nversion 0.9.0\n*/");
    assert.match(vendoredNotice(fflate, shipped).problem ?? "", /no longer starts with "version 0\.8\.2"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Vite's notice quotes its own licence, and the bundled commonjs plugin's only when its helper ships", () => {
  const root = mkdtempSync(join(tmpdir(), "third-party-vite-"));
  try {
    writeFileSync(join(root, "package.json"), JSON.stringify({ name: "vite", version: "6.0.0" }));
    writeFileSync(join(root, "LICENSE.md"), ["# Vite core license", "Vite is released under the MIT license:", "", "MIT License", "",
      "Copyright (c) Vite", "", "# Licenses of bundled dependencies", "", "## @rollup/plugin-alias, @rollup/plugin-commonjs",
      "License: MIT", "", "MIT License", "", "Copyright (c) Rollup", "", "## anymatch", "License: ISC", ""].join("\r\n"));
    const plain = viteNotice(root, false).notice!;
    assert.deepEqual(plain.files.map(file => file.file), ["LICENSE.md (Vite core licence)"]);
    assert.ok(plain.files[0].text.endsWith("Copyright (c) Vite") && !plain.files[0].text.includes("Rollup"));
    const both = viteNotice(root, true).notice!;
    assert.equal(both.files.length, 2);
    assert.equal(both.files[1].text, "## @rollup/plugin-alias, @rollup/plugin-commonjs\nLicense: MIT\n\nMIT License\n\nCopyright (c) Rollup");
    writeFileSync(join(root, "LICENSE.md"), "# Vite core license\nsomething else");
    assert.match(viteNotice(root, false).problem ?? "", /no longer has the sections/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
