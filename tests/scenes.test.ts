import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CAMERA, SCENES, SCENE_ID, plateScale, sceneById, sceneCameraFor, sceneUrl, wrapAngle } from "../src/lib/scenes";
import { defaultViewFor } from "../src/lib/camera-view";
import { DEFAULT_LOOK, describeLook, isDefaultLook, menuS12Look, sanitizeLook, studioLook } from "../src/lib/stage-lighting";
import { mergedLook } from "../src/lib/lighting-store";

// In-game scene backdrops (15 Nov 2026). A scene id lives in the look's backdrop; it must survive storage, survive an
// older build that does not know it, and never touch the default look.

test("the default look has no scene, and still compares equal to itself after storage", () => {
  assert.equal(DEFAULT_LOOK.backdrop.scene, undefined);
  assert.equal("scene" in sanitizeLook(JSON.parse(JSON.stringify(DEFAULT_LOOK))).backdrop, false,
    "no `scene` key appears on a look that had none");
  assert.ok(isDefaultLook(sanitizeLook(undefined)));
});

test("scene ids are unique, well formed, and each scene's camera is the viewer's default camera", () => {
  const ids = SCENES.map(s => s.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const scene of SCENES) {
    assert.match(scene.id, SCENE_ID);
    assert.deepEqual(scene.camera, { ...DEFAULT_CAMERA }, `${scene.id}: a plate is right only from the camera it was made from`);
    assert.equal(scene.fallback.scene, undefined, `${scene.id}: the fallback is plain colours`);
    if (scene.kind === "plate") assert.ok(scene.plate?.file && scene.plate.width > 0 && scene.plate.height > 0);
  }
});

// The scene camera per class (2 Dec 2026): Medium's framing showed up to about 2.03 m at the body and Heavy stands 2.114 m.
// At the body the picture reaches up to about target.y + distance * tan(fov / 2) (the camera looks nearly level).
const pictureTop = ({ position: p, target: t, fov }: { position: number[]; target: number[]; fov: number }) =>
  t[1] + Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]) * Math.tan((fov / 2) * Math.PI / 180);
const HEIGHTS = { light: 2.114 / 1.15 * 0.85, medium: 2.114 / 1.15, heavy: 2.114 };
// Where a world point lands in the picture, as a unit direction from the camera (the same direction = the same pixel
// for cameras that share their orientation and field of view).
const towards = (camera: { position: number[] }, point: number[]) => {
  const d = point.map((n, i) => n - camera.position[i]);
  const length = Math.hypot(...d);
  return d.map(n => n / length);
};
const near = (a: number[], b: number[], tolerance: number) => a.every((n, i) => Math.abs(n - b[i]) < tolerance);

test("a scene's camera follows the class built: Light and Medium unchanged, Heavy scaled about the feet", () => {
  for (const scene of SCENES) {
    assert.equal(sceneCameraFor(scene, "medium"), scene.camera, `${scene.id}: Medium is the scene's own camera`);
    assert.equal(sceneCameraFor(scene, "light"), scene.camera, `${scene.id}: Light as it shipped`);
    assert.ok(pictureTop(scene.camera) < HEIGHTS.heavy, `${scene.id}: the bug, Heavy's head out of the picture`);
    for (const archetype of ["light", "medium", "heavy"] as const)
      assert.ok(pictureTop(sceneCameraFor(scene, archetype)) > HEIGHTS[archetype] * 1.08,
        `${scene.id} ${archetype}: ${pictureTop(sceneCameraFor(scene, archetype)).toFixed(3)} m, room above the head`);

    const heavy = sceneCameraFor(scene, "heavy");
    assert.equal(heavy.fov, scene.camera.fov, `${scene.id}: the same field of view, so the zoom and a plate's size hold`);
    assert.deepEqual({ position: heavy.position, target: heavy.target },
      { position: defaultViewFor("heavy").position, target: defaultViewFor("heavy").target },
      `${scene.id}: the same rule as the viewer's opening framing`);
  }
});

test("Heavy's scene camera keeps a plate right where it matters: the feet and the far distance land where they were", () => {
  const scene = SCENES.find(s => s.kind === "plate")!;
  const medium = scene.camera, heavy = sceneCameraFor(scene, "heavy");
  assert.ok(near(towards(heavy, heavy.target), towards(medium, medium.target), 1e-3), "it looks the same way");
  assert.ok(near(towards(heavy, [0, 0, 0]), towards(medium, [0, 0, 0]), 1e-3), "the feet stay on the plate's floor point");
  const far = [0, 2, -500]; // down the tunnel
  assert.ok(near(towards(heavy, far), towards(medium, far), 2e-3), "the far tunnel and horizon stay put");
  assert.ok(!near(towards(heavy, [1, 0, -2]), towards(medium, [1, 0, -2]), 1e-3), "only the middle distance shifts");
});

test("a known scene id is kept through storage", () => {
  const look = studioLook();
  look.backdrop = { ...SCENES[0].fallback, scene: SCENES[0].id };
  const stored = JSON.parse(JSON.stringify(mergedLook({}, look)));
  assert.equal(sanitizeLook(stored).backdrop.scene, SCENES[0].id);
  assert.match(describeLook(sanitizeLook(stored)), new RegExp(SCENES[0].label));
});

test("an unknown but well-formed scene id (a newer build's) is kept, not dropped; garbage is dropped", () => {
  const look = sanitizeLook({ ...studioLook(), backdrop: { ...studioLook().backdrop, scene: "s99-future-arena" } });
  assert.equal(look.backdrop.scene, "s99-future-arena", "kept for a build that knows it");
  assert.equal(sceneById(look.backdrop.scene), null, "this build shows the colours instead");
  assert.match(describeLook(look), /newer version/);
  for (const bad of ["", "UPPER", "../x", "a".repeat(41), 7, null, { id: "x" }])
    assert.equal(sanitizeLook({ ...studioLook(), backdrop: { ...studioLook().backdrop, scene: bad } }).backdrop.scene, undefined, String(bad));
});

test("a backdrop field the build does not know is kept on write; leaving a scene in this build removes it", () => {
  // An older build keeps `scene` because its own merge keeps every backdrop field it does not know. This build's merge
  // does the same for fields it does not know (`future` here), but `scene` it knows: a look without one has no scene,
  // so leaving a scene must not leave the id in storage, to come back on the next reload (21 Nov 2026).
  const stored = { ...studioLook(), backdrop: { ...studioLook().backdrop, scene: "s12-menu", future: "x" } };
  const kept = mergedLook(stored, { ...studioLook(), backdrop: { ...studioLook().backdrop, scene: "s12-menu" } }) as { backdrop: { scene?: string } };
  assert.equal(kept.backdrop.scene, "s12-menu");
  const left = mergedLook(stored, studioLook()) as { backdrop: { scene?: string; future?: string } };
  assert.equal("scene" in left.backdrop, false);
  assert.equal(left.backdrop.future, "x");
});

test("plate zoom is a pure scale about the centre: 1 at the plate's own field, tan ratio otherwise", () => {
  assert.equal(plateScale(35, 35), 1);
  assert.ok(Math.abs(plateScale(17.5, 35) - Math.tan(17.5 * Math.PI / 360) ** -1 * Math.tan(35 * Math.PI / 360)) < 1e-12);
  assert.ok(plateScale(20, 35) > 1.7 && plateScale(20, 35) < 1.8);
});

test("the turntable angle wraps into (-pi, pi] and never returns -0", () => {
  assert.equal(wrapAngle(0), 0);
  assert.ok(Object.is(wrapAngle(-0), 0));
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-12);
  assert.ok(Math.abs(wrapAngle(-Math.PI) - Math.PI) < 1e-12);
  assert.ok(Math.abs(wrapAngle(7) - (7 - 2 * Math.PI)) < 1e-12);
});

test("scene files resolve against the scenes base", () => {
  assert.equal(sceneUrl("s12-tunnel/plate-v1.webp", "https://host/scenes/"), "https://host/scenes/s12-tunnel/plate-v1.webp");
  assert.equal(sceneUrl("/a.webp", "https://host/x/"), "https://host/x/a.webp");
});

test("the Season 12 menu look carries its scene and survives storage unchanged", () => {
  const look = menuS12Look();
  assert.equal(look.backdrop.scene, "s12-menu");
  assert.deepEqual(sanitizeLook(JSON.parse(JSON.stringify(look))), look);
  assert.equal(isDefaultLook(look), false);
});
