/// <reference types="vite/client" />

interface ImportMetaEnv {
  // Optional base URL for off-repo 3D model assets (GLBs + colormask PNGs). When set,
  // modelUrl() resolves model paths against it; unset falls back to the app base.
  readonly VITE_MODELS_BASE?: string;
  // Optional base URL for reconstruction files (models/reconstructed/ and
  // models/reconstructed-*/). Unset or blank keeps them on the models/asset host.
  readonly VITE_RECONSTRUCTION_BASE?: string;
  readonly VITE_RECONSTRUCTION_ROUTES?: string;
  // Optional origin of the link-preview Worker (workers/share-preview). Unset turns preview links off.
  readonly VITE_SHARE_PREVIEW_BASE?: string;
  // Product analytics (src/lib/track.ts, docs/analytics-tracking-plan.md): the usage-counter collector's URL. Unset
  // turns events off. VITE_BUILD is the deployed commit, sent with each batch.
  readonly VITE_EVENTS_URL?: string;
  readonly VITE_BUILD?: string;
  // Gated meshes (workers/site): every .glb is fetched from here, normally "/m/" on the site's own origin, after a
  // Turnstile check with this site key. Unset leaves meshes on the public hosts above.
  readonly VITE_MESH_BASE?: string;
  readonly VITE_TURNSTILE_SITEKEY?: string;
  // Showcase animation clip set (scripts/anim-export). Unset falls back to animations/ next to the app.
  readonly VITE_ANIMATIONS_BASE?: string;
  // The Chinals emote set (src/lib/site-mode.ts). Unset or blank keeps Chinals mode off.
  readonly VITE_CHINALS_ANIMATIONS_BASE?: string;
  // In-game scene backdrops (src/lib/scenes.ts). Unset falls back to scenes/ next to the app.
  readonly VITE_SCENES_BASE?: string;
  // AR Quick Look on iPhone and iPad (src/lib/ar-support.ts): "on", "query" (only with ?arquicklook=1), else off. Off by
  // default: Quick Look lets the visitor save and share the USDZ it is given, a new downloadable copy of the outfit.
  readonly VITE_AR_QUICK_LOOK?: string;
}

// Emitted by the catalog-assets plugin in vite.config.ts: one URL per catalog JSON file.
declare module "virtual:catalog-assets" {
  export const CATALOG_URLS: Readonly<Record<import("./lib/catalog-files").CatalogFileKey, string>>;
}

// Emitted by the roadmap plugin in vite.config.ts: ROADMAP.md, parsed and checked at build time.
declare module "virtual:roadmap" {
  export const ROADMAP: import("./lib/roadmap").Roadmap;
}
