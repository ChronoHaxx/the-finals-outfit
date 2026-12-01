import { readFileSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { DEVELOPER_CATALOG_PATH } from "./src/lib/catalog-mode";
import { CATALOG_FILES, shippedCatalogJson, type CatalogFileKey } from "./src/lib/catalog-files";
import { parseReconstructionRoutes } from "./src/lib/asset-routing.mjs";
import { loadRoadmap } from "./src/lib/roadmap";
import { lintPublicText, parseDenylist } from "./src/lib/public-text";
import { featureGuideStrings } from "./src/data/feature-guide";
import { THIRD_PARTY_NOTICES_PATH } from "./src/data/credits";
import { collectNotices, cssImportedPackages, packageOf, renderNotices } from "./scripts/lib/third-party-notices";

const CATALOG_MODULE = "virtual:catalog-assets";
const ROADMAP_MODULE = "virtual:roadmap";

// The Roadmap page renders ROADMAP.md, parsed and checked here: the page has no copy that could
// drift, and a malformed roadmap, or one not re-read since the newest patch note or catalog update,
// fails the build (and shows Vite's error overlay in dev). See src/lib/roadmap.ts.
// The roadmap and the patch notes are also checked for internal detail (src/lib/public-text.ts),
// including the private denylist in PUBLIC_TEXT_DENYLIST: a repository secret in CI, unset locally.
function roadmap(): Plugin {
  let path = "";
  return {
    name: "roadmap",
    configResolved(config) { path = normalizePath(resolve(config.root, "ROADMAP.md")); },
    resolveId: id => id === ROADMAP_MODULE ? `\0${ROADMAP_MODULE}` : undefined,
    load(id) {
      if (id !== `\0${ROADMAP_MODULE}`) return;
      this.addWatchFile(path);
      const privateTerms = parseDenylist(process.env.PUBLIC_TEXT_DENYLIST);
      return `export const ROADMAP = ${JSON.stringify(loadRoadmap(readFileSync(path, "utf8"), undefined, { privateTerms }))};`;
    },
    handleHotUpdate({ file, server }) {
      if (normalizePath(file) !== path) return;
      const module = server.moduleGraph.getModuleById(`\0${ROADMAP_MODULE}`);
      if (!module) return;
      server.moduleGraph.invalidateModule(module);
      return [module];
    },
  };
}

// The "What you can do" guide (src/data/feature-guide.ts) is public text as well: the same rules and private denylist
// as the roadmap and the patch notes, checked when a build or the dev server starts.
function featureGuideText(): Plugin {
  return {
    name: "feature-guide-text",
    buildStart() {
      const privateTerms = parseDenylist(process.env.PUBLIC_TEXT_DENYLIST);
      const problems = featureGuideStrings().flatMap(({ text, where }) => lintPublicText(text, where, privateTerms));
      if (problems.length) this.error(["Public text problems:", ...problems].join("\n"));
    },
  };
}

// third-party-licenses.txt (the Credits page links to it): every npm package whose code or files ship in this build,
// with its licence text (scripts/lib/third-party-notices.ts). Packages come from the output chunks' modules that render
// code (this.getModuleIds() also lists every module tree-shaking removed: 23 packages more, none of them shipped, on
// 1 Dec 2026), from stylesheets, from the source files of assets (the font files a stylesheet pulls in) and from the
// bare @imports of the app's own stylesheets, which Tailwind inlines so the bundle never sees them as modules. A shipped
// package with no licence fails the build.
function thirdPartyNotices(): Plugin {
  let root = process.cwd(), base = "/";
  return {
    name: "third-party-notices",
    configResolved(config) { ({ root, base } = config); },
    // The dev server bundles nothing, so there is nothing to list: say so instead of serving the app.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] !== `${base}${THIRD_PARTY_NOTICES_PATH}`) return next();
        res.setHeader("content-type", "text/plain; charset=utf-8");
        res.end("The licence texts are collected when the site is built (npm run build).\n");
      });
    },
    generateBundle(_options, bundle) {
      const dirs = new Set<string>();
      const add = (id: string) => { const found = packageOf(id); if (found) dirs.add(found.dir); };
      const isCss = (id: string) => id.split("?")[0].endsWith(".css");
      for (const file of Object.values(bundle)) {
        if (file.type === "asset") file.originalFileNames.forEach(add);
        else for (const [id, module] of Object.entries(file.modules)) if (module.renderedLength > 0 || isCss(id)) add(id);
      }
      for (const id of this.getModuleIds()) {
        if (id.startsWith("\0") || !isCss(id) || packageOf(id)) continue;
        for (const name of cssImportedPackages(readFileSync(id.split("?")[0], "utf8"))) dirs.add(`node_modules/${name}`);
      }
      const { notices, problems } = collectNotices(dirs, root);
      if (problems.length) this.error(["Third-party licence problems:", ...problems].join("\n"));
      this.emitFile({ type: "asset", fileName: THIRD_PARTY_NOTICES_PATH, source: renderNotices(notices) });
    },
  };
}

// Ships the catalog JSON as separate content-hashed files instead of inside the entry
// chunk (src/lib/catalog-load.ts fetches them), and preloads them from index.html so they
// download in parallel with the JavaScript. What ships is defined in catalog-files.ts:
// validated, minified and cut down to the fields the app reads.
function catalogAssets(): Plugin {
  let command = "build", base = "/", root = process.cwd();
  const keys = Object.keys(CATALOG_FILES) as CatalogFileKey[];
  const sourcePaths = new Set(keys.map(key => CATALOG_FILES[key].path));
  const shipped = (key: CatalogFileKey) =>
    shippedCatalogJson(key, readFileSync(resolve(root, CATALOG_FILES[key].path), "utf8"));
  const devUrl = (key: CatalogFileKey) => `${base}__catalog/${key}.json`;
  return {
    name: "catalog-assets",
    configResolved(config) { ({ command, base, root } = config); },
    // Dev serves the same projection as a build, re-read on every request.
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const key = keys.find(key => req.url?.split("?")[0] === devUrl(key));
        if (!key) return next();
        res.setHeader("content-type", "application/json");
        res.end(shipped(key));
      });
    },
    resolveId: id => id === CATALOG_MODULE ? `\0${CATALOG_MODULE}` : undefined,
    load(id) {
      if (id !== `\0${CATALOG_MODULE}`) return;
      const urls = keys.map(key => {
        if (command === "serve") return `${JSON.stringify(key)}: ${JSON.stringify(devUrl(key))}`;
        const { path } = CATALOG_FILES[key];
        this.addWatchFile(resolve(root, path));
        const ref = this.emitFile({ type: "asset", name: basename(path), originalFileName: path, source: shipped(key) });
        return `${JSON.stringify(key)}: import.meta.ROLLUP_FILE_URL_${ref}`;
      });
      return `export const CATALOG_URLS = { ${urls.join(", ")} };`;
    },
    transformIndexHtml: { order: "post", handler(_html, { bundle }) {
      if (!bundle) return;
      const assets = Object.values(bundle).filter(file => file.type === "asset"
        && file.originalFileNames.some(name => sourcePaths.has(name)));
      if (assets.length !== keys.length) throw new Error(`Expected ${keys.length} catalog assets, found ${assets.length}`);
      // `as="fetch"` with `crossorigin` matches fetch()'s default CORS request and
      // same-origin credentials; any mismatch and the browser downloads the file twice.
      return assets.map(file => ({ tag: "link", injectTo: "head" as const,
        attrs: { rel: "preload", href: base + file.fileName, as: "fetch", crossorigin: "" } }));
    } },
  };
}

// The reconstruction host map outgrew Windows' 32,767-character environment
// variable limit (87% release, 547 prefixes), so a release can name a committed
// routes file instead. It becomes the same VITE_RECONSTRUCTION_ROUTES string the
// app already reads; naming both is refused rather than guessing which one wins.
function reconstructionRoutesDefine(env: Record<string, string>) {
  const file = env.VITE_RECONSTRUCTION_ROUTES_FILE?.trim();
  if (!file) return {};
  if (env.VITE_RECONSTRUCTION_ROUTES?.trim())
    throw new Error("Set VITE_RECONSTRUCTION_ROUTES or VITE_RECONSTRUCTION_ROUTES_FILE, not both");
  // Relative to this project, like the validator's RECONSTRUCTION_ROUTES_FILE, not to the shell's directory.
  const routes = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), file), "utf8").trim();
  parseReconstructionRoutes(routes); // refuse a malformed map at build time
  return { "import.meta.env.VITE_RECONSTRUCTION_ROUTES": JSON.stringify(routes) };
}

// On GH Pages the site is served from /<repo>/ unless a custom domain is set.
// Override at build time via VITE_BASE (set in the deploy workflow).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    base: env.VITE_BASE ?? "/",
    define: reconstructionRoutesDefine(env),
    plugins: [react(), tailwindcss(), catalogAssets(), roadmap(), featureGuideText(), thirdPartyNotices(), {
      name: "developer-catalog-entry",
      enforce: "post",
      generateBundle(_options, bundle) {
        const entry = bundle["index.html"];
        if (!entry || entry.type !== "asset" || typeof entry.source !== "string") throw new Error("Missing app HTML entry");
        // noindex, and no canonical link: a noindex page that names the production page as its canonical
        // sends search engines conflicting signals.
        const canonical = /\s*<link rel="canonical"[^>]*>/;
        if (!canonical.test(entry.source)) throw new Error("App HTML entry has no canonical link to strip");
        this.emitFile({ type: "asset", fileName: `${DEVELOPER_CATALOG_PATH}/index.html`,
          source: entry.source.replace("<head>", '<head>\n    <meta name="robots" content="noindex, nofollow" />')
            .replace(canonical, "")
            .replace(/<title>.*?<\/title>/, '<title>Developer cosmetic catalog</title>') });
      },
    }],
    // Expose the dev server on the LAN so a phone on the same network can reach it.
    server: { host: true },
  };
});
