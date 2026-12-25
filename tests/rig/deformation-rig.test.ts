import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { clavicleAttachmentJoint, DeformationRig } from "../../src/rig/DeformationRig";
import { clone as cloneHierarchy } from "three/examples/jsm/utils/SkeletonUtils.js";
import { restPose } from "../../src/rig/OutfitExport";
import { BODY_GLB, hasBody, loadBodySkeleton } from "./body-skeleton-fixture";

// The ported deformation rig (showcase animation, 5 Nov 2026) on the real body skeleton, read from the GLB (node rest
// pose + inverse bind matrices). Skipped when the extracted body is absent (a fresh worktree); BODY_GLB overrides.
const skip = hasBody() ? false : `no body GLB at ${BODY_GLB}`;
const deg = (a: THREE.Quaternion, b: THREE.Quaternion) => THREE.MathUtils.radToDeg(a.angleTo(b));

test("at the bind pose the rig leaves every joint in place, except the game's absolute left thigh roll", { skip }, async () => {
  const { root } = await loadBodySkeleton();
  const rig = DeformationRig.find(root)!;
  assert.equal(rig.driven.length, 27);
  const rest = new Map(rig.driven.map(b => [b, { p: b.position.clone(), q: b.quaternion.clone() }]));
  rig.apply();
  for (const [bone, pose] of rest) {
    assert.ok(Number.isFinite(bone.quaternion.w) && Number.isFinite(bone.position.x), `${bone.name} finite`);
    assert.ok(pose.p.distanceTo(bone.position) < 1e-5, `${bone.name} stays put`);
    if (bone.name === "thigh_roll_vpj_l") {
      // The game's rule sets this joint's local rotation outright (its right twin multiplies its bind rotation), so at
      // rest it sits at identity, 11 degrees off its bind rotation; reproduced as is.
      assert.ok(deg(bone.quaternion, new THREE.Quaternion()) < 0.01);
      assert.ok(Math.abs(deg(pose.q, bone.quaternion) - 11.13) < 0.05);
    } else assert.ok(deg(pose.q, bone.quaternion) < 0.05, `${bone.name}: ${deg(pose.q, bone.quaternion)} deg`);
  }
});

test("a hand twisted about the forearm spreads 20/50/80/100% down the twist joints, and restore is exact", { skip }, async () => {
  const { root, bone } = await loadBodySkeleton();
  const rig = DeformationRig.find(root)!;
  const still = rig.driven.map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()] as const);
  for (const s of ["l", "r"]) {
    const hand = bone(`hand_${s}`), bind = hand.quaternion.clone();
    const rest = [1, 2, 3, 4].map(i => bone(`lowerarm_vpj_0${i}_${s}`).quaternion.clone());
    hand.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(hand.position.clone().normalize(), Math.PI / 2));
    rig.apply();
    const twist = [1, 2, 3, 4].map((i, k) => deg(rest[k], bone(`lowerarm_vpj_0${i}_${s}`).quaternion));
    [18, 45, 72, 90].forEach((expected, k) => assert.ok(Math.abs(twist[k] - expected) < 0.5, `${s} vpj_0${k + 1}: ${twist[k]}`));
    hand.quaternion.copy(bind);
  }
  rig.restore();
  rig.driven.forEach((b, i) => {
    assert.deepEqual(b.position.toArray(), still[i][0].toArray());
    assert.deepEqual(b.quaternion.toArray(), still[i][1].toArray());
    assert.deepEqual(b.scale.toArray(), still[i][2].toArray());
  });
});

test("a bent elbow pushes its volume joint out by the game's 0.1 cm per degree; the other way it stays", { skip }, async () => {
  const { root, bone } = await loadBodySkeleton();
  const rig = DeformationRig.find(root)!;
  const lower = bone("lowerarm_l"), elbow = bone("elbow_vpj_l"), bind = lower.quaternion.clone(), rest = elbow.position.clone();
  // The rig reads the bend as the forearm's UE yaw (about UE +Z = three -Z), clamped to 0..180 degrees.
  lower.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), Math.PI / 2));
  rig.apply();
  assert.ok(Math.abs(elbow.position.distanceTo(rest) - Math.SQRT2 * 0.09) < 1e-3, `moved ${elbow.position.distanceTo(rest)} m`);
  lower.quaternion.copy(bind).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
  rig.apply();
  assert.ok(elbow.position.distanceTo(rest) < 1e-6, "hyperextension is clamped to zero");
});

test("solving the same pose twice gives bit-identical joints (a paused frame stays still)", { skip }, async () => {
  const { root, bone } = await loadBodySkeleton();
  const rig = DeformationRig.find(root)!;
  bone("hand_l").quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0.3, 0.9, 0.1).normalize(), 1.1));
  bone("lowerarm_l").quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, -1), 1.2));
  bone("thigh_r").quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 0.9));
  rig.apply();
  const first = rig.driven.map(b => [...b.position.toArray(), ...b.quaternion.toArray()]);
  for (let i = 0; i < 3; i++) rig.apply();
  assert.deepEqual(rig.driven.map(b => [...b.position.toArray(), ...b.quaternion.toArray()]), first);
});

// The chest items' bone (24 Dec 2026). Expected poses: the game's step worked out separately in UE space (cm, relative to
// spine_03: translation, then quaternion xyzw) from the game's own reference skeleton, never from this port.
const PIN_POSES: { pose: string; turns: [string, [number, number, number], number][]; want: Record<string, number[]> }[] = [
  { pose: "rest", turns: [], want: {
    1: [24.47135, 5.15913, -9.45722, 0.03283, 0.65128, -0.22163, 0.72501],
    0.85: [20.80065, 4.38526, -8.03863, 0.03283, 0.65128, -0.22163, 0.72501],
    1.15: [28.14206, 5.933, -10.8758, 0.03283, 0.65128, -0.22163, 0.72501] } },
  { pose: "shoulder up", turns: [["clavicle_l", [0, 1, 0], -25]], want: {
    1: [28.52794, 6.07944, -8.7196, 0.13645, 0.62891, -0.22661, 0.73109],
    0.85: [24.24875, 5.16752, -7.41166, 0.13645, 0.62891, -0.22661, 0.73109],
    1.15: [32.80713, 6.99136, -10.02754, 0.13645, 0.62891, -0.22661, 0.73109] } },
  { pose: "arm forward", turns: [["clavicle_l", [0, 0, 1], 20], ["upperarm_l", [0, 1, 0], 50]], want: {
    1: [24.16166, 7.05801, -8.54437, 0.17016, 0.67119, -0.13938, 0.7079] } },
  { pose: "chest twist", turns: [["spine_03", [1, 0, 0], 15], ["clavicle_l", [1, 1, 0], 12]], want: {
    1: [22.99875, 5.07202, -9.23219, 0.02413, 0.6639, -0.21283, 0.71649] } },
];

/** The same body on a class: bone translations and bind positions scaled, as CharacterRig builds it. */
function scaleBody(bones: THREE.Bone[], root: THREE.Object3D, scale: number) {
  const top = bones.find(b => b.name === "root")!, rest = new THREE.Matrix4().makeScale(scale, scale, scale);
  for (const bone of bones) if (bone !== top) bone.position.multiplyScalar(scale);
  const mesh = root.getObjectsByProperty("isSkinnedMesh", true)[0] as THREE.SkinnedMesh;
  for (const inverse of mesh.skeleton.boneInverses) {
    const bind = inverse.clone().invert();
    bind.setPosition(new THREE.Vector3().setFromMatrixPosition(bind).applyMatrix4(rest));
    inverse.copy(bind).invert();
  }
  root.updateMatrixWorld(true);
}

for (const { pose, turns, want } of PIN_POSES) for (const [scale, expected] of Object.entries(want))
  test(`the chest items' bone goes where the game puts it: ${pose}, class scale ${scale}`, { skip }, async () => {
    const { root, bones, bone } = await loadBodySkeleton(), s = Number(scale);
    scaleBody(bones, root, s);
    const rig = DeformationRig.find(root, s)!, spine = bone("spine_03"), joint = clavicleAttachmentJoint(spine);
    // UE (x, y, z, w) turns under the bone's own rotation, in the app's mirrored frame.
    for (const [name, axis, degrees] of turns) {
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis).normalize(), THREE.MathUtils.degToRad(degrees));
      bone(name).quaternion.multiply(new THREE.Quaternion(-q.x, q.y, -q.z, q.w));
    }
    rig.apply();
    const rest = new THREE.Matrix4().compose(new THREE.Vector3(0.24471354, -0.051591268, -0.09457216).multiplyScalar(s),
      new THREE.Quaternion(-0.03283371, 0.65128297, 0.22163051, 0.7250051).normalize(), new THREE.Vector3(1, 1, 1));
    const at = new THREE.Vector3(), turn = new THREE.Quaternion();
    joint.updateMatrix();
    joint.matrix.clone().multiply(rest).decompose(at, turn, new THREE.Vector3());
    const [x, y, z, qx, qy, qz, qw] = expected;
    const off = at.distanceTo(new THREE.Vector3(x, -y, z).multiplyScalar(0.01)) * 1000;
    assert.ok(off < 0.1, `${off} mm away`);
    assert.ok(deg(turn, new THREE.Quaternion(-qx, qy, -qz, qw).normalize()) < 0.1, `${deg(turn, new THREE.Quaternion(-qx, qy, -qz, qw))} degrees`);
    if (pose === "rest") assert.ok(joint.position.length() * 1000 < 0.1 && deg(joint.quaternion, new THREE.Quaternion()) < 0.05);
    rig.restore();
    assert.deepEqual([...joint.position.toArray(), ...joint.quaternion.toArray(), ...joint.scale.toArray()], [0, 0, 0, 0, 0, 0, 1, 1, 1, 1]);
  });

test("there is one joint for the chest items, and an item bound before playback keeps it", { skip }, async () => {
  const { root, bone } = await loadBodySkeleton();
  const joint = clavicleAttachmentJoint(bone("spine_03"));
  const rig = DeformationRig.find(root)!;
  assert.equal(clavicleAttachmentJoint(bone("spine_03")), joint);
  assert.ok(rig.driven.includes(joint));
});

test("the rest-pose export puts the chest items back too, whatever pose the outfit was in", { skip }, async () => {
  const { root, bone } = await loadBodySkeleton();
  const rig = DeformationRig.find(root)!, joint = clavicleAttachmentJoint(bone("spine_03"));
  // As in the app, the body's skin binds to the bones' own rest.
  const mesh = root.getObjectsByProperty("isSkinnedMesh", true)[0] as THREE.SkinnedMesh;
  mesh.skeleton.bones.forEach((b, i) => mesh.skeleton.boneInverses[i].copy(b.matrixWorld).invert());
  const at = (o: THREE.Object3D) => o.getObjectByName(joint.name)!.localToWorld(new THREE.Vector3(0.24, -0.05, -0.09));
  const rest = at(root);
  bone("clavicle_l").quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -0.44));
  rig.apply();
  root.updateMatrixWorld(true);
  assert.ok(at(root).distanceTo(rest) > 0.03, "the pose moves it");
  const copy = cloneHierarchy(root);
  restPose(copy);
  copy.updateMatrixWorld(true);
  assert.ok(at(copy).distanceTo(rest) < 1e-5, `${at(copy).distanceTo(rest) * 1000} mm off its rest place`);
});
