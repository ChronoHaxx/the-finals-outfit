// Third-party licence notices for the site build (the thirdPartyNotices plugin in vite.config.ts writes them to
// third-party-licenses.txt, linked from the Credits page). Every npm package whose code or files ship in the bundle is
// listed with its version, its declared licence and the text of its licence file(s). So is code a package copied in
// from another project (VENDORED_LIBS) and the bundler's own runtime helpers (viteNotice). Anything shipped that cannot
// be credited is a problem, and the build fails rather than ship it: a package with no licence text, a copied-in libs/
// file nobody listed, or a virtual module nobody identified.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const MARKER = "node_modules/";
const LICENCE_FILE = /^(?:licen[cs]e|copying)(?:[.\-_].*)?$/i;

const MIT_TERMS = `Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

/** The MIT licence with one copyright line, word for word as the upstream projects below publish it. */
export const mitLicence = (copyright: string) => `MIT License\n\n${copyright}\n\n${MIT_TERMS}`;

/** Upstream licence text for a shipped package that declares MIT but ships no licence file (MIT needs the copyright
 *  line, which package.json does not carry). Taken from the project's repository, 1 Dec 2026. */
export const LICENCE_TEXT_OVERRIDES: Readonly<Record<string, { copyright: string; source: string }>> = {
  "@react-three/fiber": { copyright: "Copyright (c) 2019-2025 Poimandres",
    source: "https://github.com/pmndrs/react-three-fiber/blob/master/LICENSE" },
};

/** Code one package copied in from another project. three.js ships these under examples/jsm/libs/, so the bundle
 *  files them under three, whose licence does not cover them. `header` must still appear at the top of the shipped
 *  copy: when a three.js update changes the copy, the build fails until its version and licence are re-checked here.
 *  `credit` names its entry in the Credits page's libraries section (src/data/credits.ts). */
export interface VendoredLib {
  file: string;
  name: string;
  version: string;
  copyright: string;
  repository: string;
  header: string;
  credit: string;
  /** Which part of the project was copied, when not all of it. */
  part?: string;
}

export const VENDORED_LIBS: readonly VendoredLib[] = [
  { file: "three/examples/jsm/libs/meshopt_decoder.module.js", name: "meshoptimizer", part: "Its decoder", version: "1.1",
    copyright: "Copyright (c) 2016-2026 Arseny Kapoulkine", repository: "https://github.com/zeux/meshoptimizer",
    header: "Built from meshoptimizer 1.1", credit: "meshoptimizer" },
  { file: "three/examples/jsm/libs/fflate.module.js", name: "fflate", version: "0.8.2",
    copyright: "Copyright (c) 2023 Arjun Barrett", repository: "https://github.com/101arrowz/fflate",
    header: "version 0.8.2", credit: "fflate" },
];

/** A shipped file inside a package's libs/ folder: the listed copy it is, "unlisted" for one nobody has credited yet,
 *  or null for anything else. */
export function vendoredOf(id: string): VendoredLib | "unlisted" | null {
  const path = id.replace(/^\0/, "").split("?")[0].replace(/\\/g, "/");
  const found = packageOf(path);
  if (!found || !path.slice(found.dir.length).split("/").includes("libs")) return null;
  return VENDORED_LIBS.find(lib => path.endsWith(`${MARKER}${lib.file}`)) ?? "unlisted";
}

/** The notice for a copied-in file, after checking the shipped copy still matches what was credited. */
export function vendoredNotice(lib: VendoredLib, shippedPath: string): { notice?: Notice; problem?: string } {
  const top = readFileSync(shippedPath, "utf8").slice(0, 600);
  if (!top.includes(lib.header))
    return { problem: `${lib.file} no longer starts with "${lib.header}": re-check its version and licence in VENDORED_LIBS` };
  return { notice: { name: lib.name, version: lib.version, licence: "MIT", repository: lib.repository,
    note: `${lib.part ? `${lib.part}, copied` : "Copied"} into three.js as ${lib.file.replace(/^three\//, "")}.`,
    files: [{ file: "LICENSE", text: mitLicence(lib.copyright) }] } };
}

/** Vite's licence for its runtime helpers that ship in the bundle (the module preload helper and polyfill, ids
 *  "\0vite/…"), plus the bundled @rollup/plugin-commonjs licence when its helper ("\0commonjsHelpers.js") ships. Vite's
 *  LICENSE.md also lists every dependency bundled into the build tool itself; only these sections apply to the site. */
export function viteNotice(viteDir: string, withCommonjs: boolean): { notice?: Notice; problem?: string } {
  const manifest = JSON.parse(readFileSync(resolve(viteDir, "package.json"), "utf8")) as { version?: string };
  const text = readFileSync(resolve(viteDir, "LICENSE.md"), "utf8").replace(/\r\n?/g, "\n");
  const core = text.split("\n# Licenses of bundled dependencies")[0].trim();
  const commonjs = text.split(/\n(?=## )/).find(section => /^## [^\n]*@rollup\/plugin-commonjs/.test(section))?.trim();
  if (!core.includes("MIT License") || (withCommonjs && !commonjs?.includes("MIT License")))
    return { problem: `vite@${manifest.version}: LICENSE.md no longer has the sections the notice quotes (viteNotice)` };
  return { notice: { name: "vite", version: manifest.version ?? "unknown", licence: "MIT",
    note: "Vite's runtime helpers (module preloading) ship in the site's code.",
    files: [{ file: "LICENSE.md (Vite core licence)", text: core },
      ...(withCommonjs ? [{ file: "LICENSE.md (@rollup/plugin-commonjs, bundled in Vite)", text: commonjs! }] : [])] } };
}

/** The installed package a module id or file path belongs to: its directory ("…/node_modules/@scope/pkg", relative
 *  paths stay relative) and the name taken from that path. null for the app's own files and virtual modules. Nested
 *  installs resolve to the innermost package. */
export function packageOf(id: string): { dir: string; name: string } | null {
  const path = id.replace(/^\0/, "").split("?")[0].replace(/\\/g, "/");
  const at = path.lastIndexOf(MARKER);
  if (at < 0 || (at > 0 && path[at - 1] !== "/")) return null;
  const [first, second] = path.slice(at + MARKER.length).split("/");
  const name = first?.startsWith("@") ? (second ? `${first}/${second}` : "") : first;
  if (!name || name.startsWith(".")) return null;
  return { dir: path.slice(0, at + MARKER.length) + name, name };
}

/** The packages a stylesheet pulls in with a bare `@import "pkg/…"`. Tailwind inlines those imports, so the bundle never
 *  sees them as modules (Tailwind's own base styles arrive this way). */
export function cssImportedPackages(css: string): string[] {
  const names = new Set<string>();
  for (const [, specifier] of css.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)) {
    if (/^(?:[./]|[a-z]+:)/i.test(specifier)) continue; // relative, absolute or a URL
    const parts = specifier.split("/");
    names.add(specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]);
  }
  return [...names];
}

/** A package.json's licence: the SPDX `license` string, or the older `{ type }` object and `licenses` array forms. */
export function declaredLicence(manifest: { license?: unknown; licenses?: unknown }): string | null {
  const type = (value: unknown) => typeof value === "string" ? value.trim()
    : value && typeof value === "object" && typeof (value as { type?: unknown }).type === "string" ? (value as { type: string }).type.trim() : "";
  const single = type(manifest.license);
  if (single) return single;
  const list = Array.isArray(manifest.licenses) ? manifest.licenses.map(type).filter(Boolean) : [];
  return list.length ? list.join(" OR ") : null;
}

export interface Notice {
  name: string;
  version: string;
  licence: string | null;
  files: { file: string; text: string }[];
  /** Where the code came from, when that is not the package itself (a copied-in file, the bundler's helpers). */
  note?: string;
  repository?: string;
}

const repositoryOf = (value: unknown) => {
  const url = typeof value === "string" ? value
    : value && typeof value === "object" && typeof (value as { url?: unknown }).url === "string" ? (value as { url: string }).url : "";
  return url.trim().replace(/^git\+/, "").replace(/\.git$/, "").replace(/^github:/, "https://github.com/")
    .replace(/^([\w.-]+\/[\w.-]+)$/, "https://github.com/$1");
};

/** Reads each package directory (relative ones against `root`) into one notice per name@version, sorted by name. A
 *  package with no licence file takes its text from LICENCE_TEXT_OVERRIDES; one with neither is a problem. */
export function collectNotices(dirs: Iterable<string>, root: string): { notices: Notice[]; problems: string[] } {
  const byKey = new Map<string, Notice>();
  const problems: string[] = [];
  for (const dir of new Set(dirs)) {
    const path = resolve(root, dir);
    let manifest: { name?: unknown; version?: unknown; license?: unknown; licenses?: unknown; repository?: unknown };
    try {
      manifest = JSON.parse(readFileSync(resolve(path, "package.json"), "utf8"));
    } catch (error) {
      problems.push(`${dir}: no readable package.json (${(error as Error).message})`);
      continue;
    }
    const name = typeof manifest.name === "string" && manifest.name ? manifest.name : dir;
    const version = typeof manifest.version === "string" ? manifest.version : "unknown";
    const key = `${name}@${version}`;
    if (byKey.has(key)) continue;
    const files = readdirSync(path, { withFileTypes: true })
      .filter(entry => entry.isFile() && LICENCE_FILE.test(entry.name))
      .map(entry => entry.name).sort()
      .map(file => ({ file, text: readFileSync(resolve(path, file), "utf8").replace(/\r\n?/g, "\n").trim() }));
    const licence = declaredLicence(manifest);
    const override = LICENCE_TEXT_OVERRIDES[name];
    const fromUpstream = !files.length && override && licence === "MIT";
    if (fromUpstream) files.push({ file: "LICENSE", text: mitLicence(override.copyright) });
    if (!files.length) {
      problems.push(`${key} (${dir}) ships in the bundle but has no licence file${licence ? ` (it declares ${licence})` : ""}: `
        + "add its upstream licence text to LICENCE_TEXT_OVERRIDES");
      continue;
    }
    const repository = repositoryOf(manifest.repository);
    byKey.set(key, { name, version, licence, files, ...(repository ? { repository } : {}),
      ...(fromUpstream && override ? { note: `The package ships no licence file; this is the licence text from ${override.source}.` } : {}) });
  }
  return { notices: sortNotices(byKey.values()), problems };
}

export const sortNotices = (notices: Iterable<Notice>) => [...notices].sort((a, b) =>
  a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : a.version > b.version ? 1 : 0);

const RULE = "=".repeat(80);

/** The notices file: a short header, then each package as name@version, its licence and its licence text. */
export function renderNotices(notices: readonly Notice[]): string {
  const header = [
    "Third-party licences",
    "",
    "Open-source packages whose code or files ship in this site, with their licences.",
    "Generated when the site is built, from what the build bundles. The Credits page",
    "(#/credits) lists the people, projects and tools the site builds on.",
    "",
    `${notices.length} packages:`,
    ...notices.map(notice => `  ${notice.name}@${notice.version} (${notice.licence ?? "see its licence text"})`),
  ].join("\n");
  const entries = notices.map(notice => {
    const body = notice.files.length === 1 ? [notice.files[0].text]
      : notice.files.flatMap(({ file, text }, index) => [...(index ? [""] : []), `--- ${file} ---`, "", text]);
    return [RULE, `${notice.name}@${notice.version}`, `Licence: ${notice.licence ?? "see the licence text below"}`,
      ...(notice.note ? [notice.note] : []), ...(notice.repository ? [`Repository: ${notice.repository}`] : []),
      "", ...body].join("\n");
  });
  return `${[header, ...entries].join("\n\n")}\n`;
}
