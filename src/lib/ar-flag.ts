// Who sees View in AR (lib/ar-support.ts), apart from React so the build config, the feature guide and the credits can
// read it. Each route has its own flag: "on" for every visitor, "query" only for an address that asks, "off" for nobody.
//
// - WebXR (Android): WEBXR_FLAG below. "query" until someone has used it on a real phone: https://<site>/?arview=1 shows
//   the button. It makes no file, so its code is in every build. To offer it to everyone, change that one line to "on".
// - AR Quick Look (iPhone, iPad): VITE_AR_QUICK_LOOK, with ?arquicklook=1. It hands visitors a file of the outfit, so
//   vite.config.ts defines it as one of the three words, and a build with it off leaves its code out entirely
//   (CharacterViewer.tsx QUICK_LOOK_IN_BUILD). The dev server also honours the parameter.
//
// The Guide and the Credits page describe only the routes this page offers. Share links drop both parameters
// (share-url.ts), so a test address never spreads by being shared.

export type ArFlag = "on" | "query" | "off";
export type QuickLookFlag = ArFlag;

/** Android's View in AR. Never tried on a real phone yet (24 Dec 2026). */
export const WEBXR_FLAG: ArFlag = "query";

export const WEBXR_PARAM = "arview", QUICK_LOOK_PARAM = "arquicklook";
export const AR_PARAMS: readonly string[] = [WEBXR_PARAM, QUICK_LOOK_PARAM];

const asks = (query: string, param: string) => ["1", "on"].includes(new URLSearchParams(query).get(param) ?? "");

export function webXrAllowed(flag: ArFlag, query: string): boolean {
  return flag === "on" || (flag === "query" && asks(query, WEBXR_PARAM));
}

/** The build's Quick Look setting. Unknown values are off: a typo never ships the file route. */
export function quickLookFlag(value: string | undefined): QuickLookFlag {
  const flag = value?.trim().toLowerCase();
  return flag === "on" || flag === "query" ? flag : "off";
}

/** Whether this page may offer Quick Look: the build turned it on, or allows it per visit and the address asks. */
export function quickLookAllowed(flag: QuickLookFlag, query: string, devServer: boolean): boolean {
  return flag === "on" || ((flag === "query" || devServer) && asks(query, QUICK_LOOK_PARAM));
}

/** An address's parameters, both before the # and after it (the builder is a hash router: #/?arview=1). */
export function pageQuery(location: { search?: string; hash?: string } | undefined): string {
  const hash = location?.hash ?? "", at = hash.indexOf("?");
  return [(location?.search ?? "").replace(/^\?/, ""), at < 0 ? "" : hash.slice(at + 1)].filter(Boolean).join("&");
}

const env = (import.meta as { env?: { VITE_AR_QUICK_LOOK?: string; DEV?: boolean } }).env; // undefined under Node
/** This build's Quick Look flag. */
export const BUILD_QUICK_LOOK_FLAG = quickLookFlag(env?.VITE_AR_QUICK_LOOK);

// Read once, as the app starts: opening a share link tidies the address before the viewer mounts. Through globalThis,
// because vite.config.ts imports this file and is type-checked without the browser's names.
const PAGE_QUERY = pageQuery((globalThis as { location?: { search?: string; hash?: string } }).location);
/** What this page offers, where the device can do it. */
export const AR_OFFERED = {
  webXr: webXrAllowed(WEBXR_FLAG, PAGE_QUERY),
  quickLook: quickLookAllowed(BUILD_QUICK_LOOK_FLAG, PAGE_QUERY, !!env?.DEV),
} as const;
