import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { MAX_LIFT, seatField, seatPin } from "../../src/rig/PinSeat";

const N = 41, STEP = 0.001, mm = 0.001; // a 4 cm outline
/** A round pin whose visible face is `face(x, y)` mm up, over cloth `cloth(x, y)` mm up; x and y run -20..20 mm. */
const field = (face: (x: number, y: number) => number, cloth: (x: number, y: number) => number) => {
  const at = (f: (x: number, y: number) => number, clip: boolean) => Float64Array.from({ length: N * N }, (_, i) => {
    const x = i % N - 20, y = Math.floor(i / N) - 20; return clip && Math.hypot(x, y) > 20 ? NaN : f(x, y) * mm; });
  return { face: at(face, true), garment: at(cloth, false), width: N, step: STEP };
};
const near = (a: number, b: number, tolerance = 0.6) => assert.ok(Math.abs(a / mm - b) <= tolerance, `${(a / mm).toFixed(2)} mm, expected about ${b}`);

test("a pin that already shows whole does not move, thick or thin", () => {
  assert.deepEqual([seatPin(field(() => 3, () => 0)).lift, seatPin(field(() => 3, () => 0)).reason], [0, "clear"]);
  // 25 mm thick, its back well inside the cloth: still whole to look at.
  assert.equal(seatPin(field(() => 10, () => 5)).lift, 0);
});

test("a sunk flat pin comes up just clear of the cloth, on level and on 10-degree sloped cloth", () => {
  const level = seatPin(field(() => 3, () => 10));
  near(level.lift, 9); assert.equal(level.hiddenBefore, 1); assert.equal(level.hiddenAfter, 0);
  const slope = seatPin(field(() => 3, x => 3 + x * Math.tan(10 * Math.PI / 180)));
  assert.ok(slope.hiddenBefore > 0.4 && slope.hiddenAfter < 0.03, `${slope.hiddenBefore} -> ${slope.hiddenAfter}`);
  near(slope.lift, 5.1);
});

test("a pin that only just shows gets the same 2 mm, as the cloth moves a little under it", () => {
  const close = seatPin(field(() => 3, () => 2.5));
  assert.equal(close.hiddenBefore, 0); near(close.lift, 1.5, 0.05);
});

test("a strap lying over part of the pin does not push it out, whichever way it runs", () => {
  for (const over of [(x: number) => Math.abs(x) < 7, (_: number, y: number) => y > 6, (x: number, y: number) => Math.abs(x - y) < 9])
    assert.equal(seatPin(field(() => 3, (x, y) => over(x, y) ? 14 : 0)).lift, 0);
  // And when the cloth beside the strap also covers the pin, only the cloth counts.
  near(seatPin(field(() => 3, x => Math.abs(x) < 7 ? 18 : 6)).lift, 5);
});

test("no pin moves past the cap or inwards, and bare skin or broken data moves nothing", () => {
  const deep = seatPin(field(() => 0, () => 70));
  assert.equal(deep.lift, MAX_LIFT); assert.equal(deep.reason, "capped");
  assert.equal(seatPin(field(() => 0, () => NaN)).reason, "no-surface");
  assert.equal(seatPin({ face: [], garment: [], width: 1, step: STEP }).lift, 0);
  // No one surface under it: teeth from 0 to 40 mm.
  assert.equal(seatPin(field(() => 3, (x, y) => ((x * 7 + y * 13 + 400) % 41))).lift, 0);
});

test("the cloth's own folds count as cloth", () => {
  const folds = seatPin(field(() => 3, x => 4 + 2 * Math.sin(x / 3)));
  assert.ok(folds.hiddenAfter < 0.03, String(folds.hiddenAfter)); near(folds.lift, 5);
});

test("a wide pin over a curved lapel with something behind one corner still finds the lapel", () => {
  const curved = seatPin(field(() => 0, (x, y) => y < -8 && x < -4 ? -10 : 28 - 0.02 * x * x));
  assert.equal(curved.reason, "lifted"); assert.ok(curved.hiddenAfter < 0.03, String(curved.hiddenAfter));
});

test("heights are read along the outward axis, and cloth far behind the pin is not under it", () => {
  const axis = new THREE.Vector3(0.24, 0.5, 0.83).normalize(), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  const sheet = (size: number, height: number) => ({ index: null, points: Float64Array.from([[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]
    .flatMap(([x, y]) => new THREE.Vector3(x * size, y * size, height).applyQuaternion(turn).toArray())) });
  const over = seatPin(seatField([sheet(0.02, 0)], [sheet(0.1, 0.009)], axis));
  near(over.lift, 11, 0.1); assert.equal(over.hiddenBefore, 1);
  assert.equal(seatPin(seatField([sheet(0.02, 0)], [sheet(0.1, -0.15)], axis)).reason, "no-surface");
  assert.equal(seatPin(seatField([sheet(0.02, 0)], [], axis)).lift, 0);
});
