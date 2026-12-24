// The AR Quick Look flag (lib/ar-support.ts), apart from React so the build config, the feature guide and the credits can
// read it. VITE_AR_QUICK_LOOK = "on" | "query" (only with ?arquicklook=1) | anything else, off. vite.config.ts defines
// import.meta.env.VITE_AR_QUICK_LOOK as one of the three, so a build with it off leaves the Quick Look code out entirely
// (CharacterViewer.tsx QUICK_LOOK_IN_BUILD).

export type QuickLookFlag = "on" | "query" | "off";

/** The build's Quick Look setting. Unknown values are off: a typo never ships the file route. */
export function quickLookFlag(value: string | undefined): QuickLookFlag {
  const flag = value?.trim().toLowerCase();
  return flag === "on" || flag === "query" ? flag : "off";
}

/** Whether this page may offer Quick Look: the build turned it on, or allows it per visit and the address asks. */
export function quickLookAllowed(flag: QuickLookFlag, search: string, devServer: boolean): boolean {
  if (flag === "on") return true;
  if (flag !== "query" && !devServer) return false;
  const value = new URLSearchParams(search).get("arquicklook");
  return value === "1" || value === "on";
}

/** This build's flag. (import.meta.env is undefined, and untyped, when Node reads this file: the build config, tests.) */
export const BUILD_QUICK_LOOK_FLAG = quickLookFlag(
  (import.meta as { env?: { VITE_AR_QUICK_LOOK?: string } }).env?.VITE_AR_QUICK_LOOK);
