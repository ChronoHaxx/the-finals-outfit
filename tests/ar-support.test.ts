import { test } from "node:test";
import assert from "node:assert/strict";
import {
  arFramebufferScale, chooseArRoute, facingYaw, quickLookAllowed, quickLookFlag, quickLookSupported, webXrArSupported,
} from "../src/lib/ar-support";

// View in AR (3 Dec 2026): which route a device gets, the flag that keeps the Quick Look file route off unless the owner
// turns it on, and the placement turn. The sessions themselves need a phone; these are the decisions around them.

test("WebXR AR is offered only where the browser says immersive-ar works, in a secure page", async () => {
  const xr = (answer: boolean | Error) => ({ xr: { isSessionSupported: async (mode: string) => {
    assert.equal(mode, "immersive-ar");
    if (answer instanceof Error) throw answer;
    return answer;
  } } });
  assert.equal(await webXrArSupported(xr(true), true), true, "Chrome on an ARCore phone");
  assert.equal(await webXrArSupported(xr(false), true), false, "desktop Chrome: WebXR without AR");
  assert.equal(await webXrArSupported(xr(true), false), false, "plain http: WebXR needs a secure context");
  assert.equal(await webXrArSupported({}, true), false, "Safari and Firefox: no navigator.xr");
  assert.equal(await webXrArSupported(xr(new Error("SecurityError")), true), false, "blocked by permissions policy");
});

const IPHONE = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1", platform: "iPhone", maxTouchPoints: 5 };
const IPAD_DESKTOP_MODE = { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15", platform: "MacIntel", maxTouchPoints: 5 };
const MAC_SAFARI = { ...IPAD_DESKTOP_MODE, maxTouchPoints: 0 };
const CHROME_IOS = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1", platform: "iPhone", maxTouchPoints: 5 };
const ANDROID = { userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36", platform: "Linux armv8l", maxTouchPoints: 5 };

test("Quick Look is detected the way Apple documents it, and never throws", () => {
  const doc = (supports?: (token: string) => boolean) => ({ createElement: () => ({ relList: supports ? { supports } : undefined }) });
  assert.equal(quickLookSupported(doc(token => token === "ar"), IPHONE), true, "iPhone Safari");
  assert.equal(quickLookSupported(doc(token => token === "ar"), IPAD_DESKTOP_MODE), true, "iPad asking for desktop sites");
  assert.equal(quickLookSupported(doc(() => false), IPHONE), false, "an iOS app's WebView that says no");
  assert.equal(quickLookSupported(doc(), IPHONE), false, "no relList");
  assert.equal(quickLookSupported({ createElement: () => { throw new Error("no DOM"); } }, IPHONE), false);
});

// Review of PR #158: relList.supports("ar") alone let a Mac (and some WebViews) through, where a USDZ link only downloads
// the file. Quick Look AR is iPhone and iPad only, as model-viewer decides it.
test("Quick Look is offered only on iPhone and iPad, never on a Mac even when its relList says yes", () => {
  const says = (answer: boolean) => ({ createElement: () => ({ relList: { supports: () => answer } }) });
  assert.equal(quickLookSupported(says(true), MAC_SAFARI), false, "Mac Safari");
  assert.equal(quickLookSupported(says(true), ANDROID), false, "Android");
  assert.equal(quickLookSupported(says(false), CHROME_IOS), true, "Chrome on iPhone opens Quick Look though its relList says no");
  assert.equal(chooseArRoute(false, quickLookSupported(says(true), MAC_SAFARI), true), null, "flag on: still no button on a Mac");
});

test("the Quick Look flag is off unless the build says on or query, and query needs the address to ask", () => {
  assert.equal(quickLookFlag(undefined), "off", "the default: unset");
  assert.equal(quickLookFlag(""), "off");
  assert.equal(quickLookFlag("yes"), "off", "a typo never ships the file route");
  assert.equal(quickLookFlag(" ON "), "on");
  assert.equal(quickLookFlag("query"), "query");

  assert.equal(quickLookAllowed("off", "?arquicklook=1", false), false, "production default ignores the parameter");
  assert.equal(quickLookAllowed("off", "", true), false, "dev server without the parameter");
  assert.equal(quickLookAllowed("off", "?arquicklook=1", true), true, "dev server with it");
  assert.equal(quickLookAllowed("query", "?arquicklook=1", false), true, "a test build with the parameter");
  assert.equal(quickLookAllowed("query", "?arquicklook=0", false), false);
  assert.equal(quickLookAllowed("query", "", false), false);
  assert.equal(quickLookAllowed("on", "", false), true, "turned on for everyone");
});

test("WebXR wins where it exists; Quick Look only where allowed; otherwise no AR button", () => {
  assert.equal(chooseArRoute(true, false, false), "webxr");
  assert.equal(chooseArRoute(true, true, true), "webxr", "a device with both shows the live scene and makes no file");
  assert.equal(chooseArRoute(false, true, true), "quick-look");
  assert.equal(chooseArRoute(false, true, false), null, "iPhone with the flag off (the default)");
  assert.equal(chooseArRoute(false, false, true), null, "desktop");
});

// Review of PR #158: the Guide said View in AR needs "a phone or tablet with AR", but the default build has no iPhone AR.
test("the Guide's View in AR condition matches the build: Android unless Quick Look is on for everyone", async () => {
  const { AR_VIEW_NEEDS, featureById, featureGuideStrings } = await import("../src/data/feature-guide");
  const { BUILD_QUICK_LOOK_FLAG } = await import("../src/lib/ar-flag");
  assert.equal(BUILD_QUICK_LOOK_FLAG, "off", "under Node, as in a build without the variable");
  assert.equal(featureById("ar-view")?.needs, AR_VIEW_NEEDS.android);
  assert.match(AR_VIEW_NEEDS.android, /Android/);
  const linted = featureGuideStrings().map(({ text }) => text);
  for (const text of Object.values(AR_VIEW_NEEDS)) assert.ok(linted.includes(text), `"${text}" is checked as public text`);
});

test("a placed contestant turns to face the viewer", () => {
  const front = (yaw: number) => ({ x: Math.sin(yaw), z: Math.cos(yaw) }); // the rig's +Z after turning by yaw
  const cases = [
    { at: { x: 0, z: 0 }, viewer: { x: 0, z: 2 } },
    { at: { x: 1, z: -3 }, viewer: { x: 1, z: -5 } },
    { at: { x: 0, z: -2 }, viewer: { x: 1.5, z: 0 } },
    { at: { x: 2, z: 1 }, viewer: { x: -1, z: 1 } },
  ];
  for (const { at, viewer } of cases) {
    const facing = front(facingYaw(at, viewer));
    const toViewer = { x: viewer.x - at.x, z: viewer.z - at.z };
    const length = Math.hypot(toViewer.x, toViewer.z);
    assert.ok(Math.abs(facing.x - toViewer.x / length) < 1e-9 && Math.abs(facing.z - toViewer.z / length) < 1e-9,
      `facing ${JSON.stringify(facing)} toward ${JSON.stringify(viewer)} from ${JSON.stringify(at)}`);
  }
  assert.equal(facingYaw({ x: 1, z: 1 }, { x: 1, z: 1 }), 0, "viewer straight above: keep facing +Z");
});

test("the AR frame buffer follows the viewer's resolution setting, within half to full", () => {
  assert.equal(arFramebufferScale(3, 3), 1);
  assert.equal(arFramebufferScale(2, 3), 2 / 3);
  assert.equal(arFramebufferScale(1, 3), 0.5, "never below half");
  assert.equal(arFramebufferScale(4, 2), 1, "never above the device");
  assert.equal(arFramebufferScale(0, 3), 1, "nothing known: the device's own");
});
