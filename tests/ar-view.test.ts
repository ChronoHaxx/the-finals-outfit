import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { afterArSession, reapplyViewport, restoreArView, saveArView, type ArRenderer } from "../src/components/ArView";

// The end of a WebXR session in the viewer (src/components/ArView.tsx). Review of PR #158 (three r184, r3f 9): three
// refuses setSize while presenting and r3f does not retry, so a rotation during AR left the canvas at its old size; and
// three's session end restores the size it took when the session started, which is a null ratio and 0x0 when the session
// ended while the context was still being made XR-compatible (a blank view). The viewer re-applies r3f's own size after
// every session, once three's own "end" handling has run.

function fakeRenderer() {
  const calls: string[] = [];
  const gl = {
    ratio: 2 as number | null, width: 390, height: 844,
    xr: { setReferenceSpace: (space: unknown) => { calls.push(`space:${space}`); } },
    setPixelRatio(value: number | null) { this.ratio = value; },
    setSize(width: number, height: number) { this.width = width; this.height = height; },
    domElement: {},
  };
  return { gl, calls };
}

/** three's own "end" handler (WebXRManager onSessionEnd): restores what it took at the start of the session. */
const threeRestores = (gl: ReturnType<typeof fakeRenderer>["gl"], ratio: number | null, width: number, height: number) =>
  () => { gl.setPixelRatio(ratio); gl.setSize(width, height); };

const r3f = { size: { width: 844, height: 390 }, viewport: { dpr: 3 } }; // the phone was turned during AR

test("after a session the canvas takes r3f's current size, not the one three restored", () => {
  const { gl } = fakeRenderer();
  const session = new EventTarget();
  session.addEventListener("end", threeRestores(gl, 2, 390, 844)); // the size from before AR (portrait)
  session.dispatchEvent(new Event("end"));
  assert.deepEqual([gl.ratio, gl.width, gl.height], [2, 390, 844], "what three leaves: the old portrait size");
  // The viewer's cleanup runs after the session ended.
  afterArSession(session, true, () => reapplyViewport(gl as unknown as ArRenderer, r3f));
  assert.deepEqual([gl.ratio, gl.height, gl.width], [3, 390, 844], "r3f's landscape size and ratio");
});

test("a session that ends while still starting does not leave a 0x0 canvas, whichever end listener runs first", () => {
  for (const viewerFirst of [true, false]) {
    const { gl } = fakeRenderer();
    const session = new EventTarget();
    const deferred: (() => void)[] = [];
    // three took nothing yet (makeXRCompatible pending): it restores a null ratio and 0x0.
    const three = threeRestores(gl, null, 0, 0);
    if (!viewerFirst) session.addEventListener("end", three);
    afterArSession(session, false, () => reapplyViewport(gl as unknown as ArRenderer, r3f), run => deferred.push(run));
    if (viewerFirst) session.addEventListener("end", three);
    assert.equal(deferred.length, 0, "nothing before the end");
    session.dispatchEvent(new Event("end"));
    deferred.splice(0).forEach(run => run()); // the next task, after every "end" listener
    assert.deepEqual([gl.ratio, gl.width, gl.height], [3, 844, 390], `viewer's listener ${viewerFirst ? "first" : "last"}`);
    session.dispatchEvent(new Event("end"));
    assert.equal(deferred.length, 0, "once only");
  }
});

test("a ratio r3f does not know yet (0) is left alone, as r3f leaves it", () => {
  const { gl } = fakeRenderer();
  reapplyViewport(gl as unknown as ArRenderer, { size: { width: 300, height: 200 }, viewport: { dpr: 0 } });
  assert.deepEqual([gl.ratio, gl.width, gl.height], [2, 300, 200]);
});

test("the camera, the rig's visibility and the reference space come back as they were", () => {
  const { gl, calls } = fakeRenderer();
  const camera = new THREE.PerspectiveCamera(35, 0.5, 0.1, 100);
  camera.position.set(0, 1.2, 3.4);
  const root = new THREE.Group();
  const saved = saveArView(camera, root);
  // What a session does: hides the rig until placed, and three writes the device's pose and projection.
  root.visible = false;
  camera.position.set(5, 6, 7);
  camera.quaternion.setFromEuler(new THREE.Euler(0.3, 1, 0));
  Object.assign(camera, { fov: 61, near: 0.01, far: 1000, zoom: 1.7 });
  restoreArView(gl as unknown as ArRenderer, camera, root, saved);
  assert.equal(root.visible, true);
  assert.deepEqual(camera.position.toArray(), [0, 1.2, 3.4]);
  assert.deepEqual(camera.quaternion.toArray(), [0, 0, 0, 1]);
  assert.deepEqual([camera.fov, camera.near, camera.far, camera.zoom], [35, 0.1, 100, 1]);
  const expected = new THREE.PerspectiveCamera(35, 0.5, 0.1, 100).projectionMatrix.elements;
  assert.deepEqual([...camera.projectionMatrix.elements], [...expected], "projection rebuilt from the restored fov");
  assert.deepEqual(calls, ["space:null"], "three's custom reference space cleared for the next session");
});
