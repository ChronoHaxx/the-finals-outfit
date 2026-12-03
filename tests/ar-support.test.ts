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

test("Quick Look is detected the way Apple documents it, and never throws", () => {
  const doc = (supports?: (token: string) => boolean) => ({ createElement: () => ({ relList: supports ? { supports } : undefined }) });
  assert.equal(quickLookSupported(doc(token => token === "ar")), true, "iPhone and iPad Safari");
  assert.equal(quickLookSupported(doc(() => false)), false, "other browsers");
  assert.equal(quickLookSupported(doc()), false, "no relList");
  assert.equal(quickLookSupported({ createElement: () => { throw new Error("no DOM"); } }), false);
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
