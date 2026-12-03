import { useEffect, useState } from "react";

// View in AR (3 Dec 2026): the contestant stands in the visitor's room, life-size, through the device's camera.
//
// Two routes, chosen by what the device can do (_docs/mobile-immersive-ar-2026-12-03/README.md has the sources):
// - WebXR (Chrome on Android with Google Play Services for AR): an "immersive-ar" session renders the live three.js
//   scene, with the same shaders and outfit, on a floor found by hit testing (components/ArView.tsx). Nothing is written
//   to a file, so nothing new can be saved or shared.
// - AR Quick Look (iPhone and iPad Safari, which have no WebXR outside visionOS): a USDZ built on the device from the
//   posed outfit (rig/ArQuickLook.ts). Quick Look's share sheet hands that file on (and since iOS 26 the file itself,
//   not a link), which is a new downloadable copy of the assembled model. So it ships OFF and is the owner's call:
//   VITE_AR_QUICK_LOOK = "on" | "query" (only with ?arquicklook=1) | anything else, off. The dev server also honours
//   the query parameter.

export type ArRoute = "webxr" | "quick-look";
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

/** The parts of `navigator` WebXR detection reads. */
export interface XrNavigator {
  xr?: { isSessionSupported(mode: string): Promise<boolean> };
}

/** Chrome reports immersive-ar only where ARCore is installed and the page is a secure context. Never throws. */
export async function webXrArSupported(nav: XrNavigator, secureContext: boolean): Promise<boolean> {
  if (!secureContext || !nav.xr?.isSessionSupported) return false;
  try {
    return await nav.xr.isSessionSupported("immersive-ar");
  } catch {
    return false; // a permissions policy that blocks xr-spatial-tracking throws SecurityError
  }
}

/** The parts of `navigator` that tell an iPhone or iPad apart. */
export interface AppleNavigator { userAgent: string; platform?: string; maxTouchPoints?: number }

/** iPhone, iPod or iPad. iPadOS Safari asks for desktop sites with a Mac user agent; no Mac has a multi-touch screen, so
 *  a "MacIntel" platform with more than one touch point is an iPad (model-viewer's IS_IOS, src/constants.ts). */
export function isAppleMobile(nav: AppleNavigator): boolean {
  return /iPad|iPhone|iPod/.test(nav.userAgent) || (nav.platform === "MacIntel" && (nav.maxTouchPoints ?? 0) > 1);
}

/**
 * AR Quick Look: only on iPhone and iPad (review of #158). Apple's test, an anchor's relList supporting "ar", is not
 * enough alone: it can answer true where Quick Look cannot show AR (a Mac; a WebView, WebKit bug 239135), and there a
 * USDZ link would only download the file. Chrome, Edge, Firefox, the Google app and DuckDuckGo on iOS open Quick Look
 * although their relList says no; model-viewer accepts them by name, and so does this.
 */
export function quickLookSupported(doc: { createElement(tag: "a"): { relList?: { supports?(token: string): boolean } } },
  nav: AppleNavigator): boolean {
  if (!isAppleMobile(nav)) return false;
  if (/CriOS\/|EdgiOS\/|FxiOS\/|GSA\/|DuckDuckGo\//.test(nav.userAgent)) return true;
  try {
    return doc.createElement("a").relList?.supports?.("ar") === true;
  } catch {
    return false;
  }
}

/** WebXR when the device has it (it shows the live scene and makes no file); Quick Look only where allowed. */
export function chooseArRoute(webXr: boolean, quickLook: boolean, quickLookOn: boolean): ArRoute | null {
  if (webXr) return "webxr";
  if (quickLook && quickLookOn) return "quick-look";
  return null;
}

/**
 * The turn (radians about +Y) that makes a contestant standing at `at` face a viewer at `viewer`. The rig faces +Z, so the
 * answer turns +Z onto the floor direction from the contestant to the viewer. A viewer straight overhead keeps facing +Z.
 */
export function facingYaw(at: { x: number; z: number }, viewer: { x: number; z: number }): number {
  const dx = viewer.x - at.x, dz = viewer.z - at.z;
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return Math.atan2(dx, dz);
}

/** The scale of the AR frame buffer: the share of the device's pixels the viewer's graphics setting draws, 0.5-1. */
export function arFramebufferScale(canvasDpr: number, deviceDpr: number): number {
  if (!(canvasDpr > 0) || !(deviceDpr > 0)) return 1;
  return Math.min(1, Math.max(0.5, canvasDpr / deviceDpr));
}

// Read once, when the app starts: a share link's tidy-up may rewrite the address before the viewer mounts. (import.meta.env
// is undefined when tests import this file under Node.)
const QUICK_LOOK_FLAG = quickLookFlag(import.meta.env?.VITE_AR_QUICK_LOOK);
const QUICK_LOOK_ON = typeof window !== "undefined" && quickLookAllowed(QUICK_LOOK_FLAG,
  window.location.search || hashQuery(window.location.hash), !!import.meta.env?.DEV);

/** Which AR route this device and build offer, or null; settles after one async check (null meanwhile). */
export function useArRoute(): ArRoute | null {
  const [route, setRoute] = useState<ArRoute | null>(null);
  useEffect(() => {
    let live = true;
    const quickLookOn = QUICK_LOOK_ON;
    webXrArSupported(navigator as unknown as XrNavigator, window.isSecureContext)
      .then(webXr => { if (live) setRoute(chooseArRoute(webXr, quickLookSupported(document, navigator), quickLookOn)); });
    return () => { live = false; };
  }, []);
  return route;
}

// The builder is a hash router: a test address may carry its query after the hash (#/?arquicklook=1).
function hashQuery(hash: string): string {
  const at = hash.indexOf("?");
  return at < 0 ? "" : hash.slice(at);
}
