// Third-party licence notices for the site build (the thirdPartyNotices plugin in vite.config.ts writes them to
// third-party-licenses.txt, linked from the Credits page). Every npm package whose code or files ship in the bundle is
// listed with its version, its declared licence and the text of its licence file(s). A shipped package that declares no
// licence and has no licence file is a problem: the build fails rather than ship code it cannot credit.
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const MARKER = "node_modules/";
const LICENCE_FILE = /^(?:licen[cs]e|copying)(?:[.\-_].*)?$/i;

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
  /** Who and where, from package.json: the notice's only attribution when the package ships no licence file. */
  author?: string;
  repository?: string;
}

const personOf = (value: unknown) => typeof value === "string" ? value.trim()
  : value && typeof value === "object" && typeof (value as { name?: unknown }).name === "string" ? (value as { name: string }).name.trim() : "";
const repositoryOf = (value: unknown) => {
  const url = typeof value === "string" ? value
    : value && typeof value === "object" && typeof (value as { url?: unknown }).url === "string" ? (value as { url: string }).url : "";
  return url.trim().replace(/^git\+/, "").replace(/\.git$/, "").replace(/^github:/, "https://github.com/")
    .replace(/^([\w.-]+\/[\w.-]+)$/, "https://github.com/$1");
};

/** Reads each package directory (relative ones against `root`) into one notice per name@version, sorted by name. */
export function collectNotices(dirs: Iterable<string>, root: string): { notices: Notice[]; problems: string[] } {
  const byKey = new Map<string, Notice>();
  const problems: string[] = [];
  for (const dir of new Set(dirs)) {
    const path = resolve(root, dir);
    let manifest: { name?: unknown; version?: unknown; license?: unknown; licenses?: unknown; author?: unknown; repository?: unknown };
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
    if (!licence && !files.length) {
      problems.push(`${key} (${dir}) ships in the bundle but declares no licence and has no licence file`);
      continue;
    }
    const author = personOf(manifest.author), repository = repositoryOf(manifest.repository);
    byKey.set(key, { name, version, licence, files, ...(author ? { author } : {}), ...(repository ? { repository } : {}) });
  }
  const notices = [...byKey.values()].sort((a, b) =>
    a.name < b.name ? -1 : a.name > b.name ? 1 : a.version < b.version ? -1 : a.version > b.version ? 1 : 0);
  return { notices, problems };
}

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
    const body = notice.files.length === 0 ? [
      "The package ships no licence file. Its package.json declares the licence above.",
      ...(notice.author ? [`Author: ${notice.author}`] : []),
      ...(notice.repository ? [`Repository: ${notice.repository}`] : []),
    ]
      : notice.files.length === 1 ? [notice.files[0].text]
      : notice.files.flatMap(({ file, text }, index) => [...(index ? [""] : []), `--- ${file} ---`, "", text]);
    return [RULE, `${notice.name}@${notice.version}`, `Licence: ${notice.licence ?? "see the licence text below"}`, "", ...body].join("\n");
  });
  return `${[header, ...entries].join("\n\n")}\n`;
}
