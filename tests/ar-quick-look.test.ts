import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { strFromU8, unzipSync } from "three/examples/jsm/libs/fflate.module.js";
import { USDZExporter } from "three/examples/jsm/exporters/USDZExporter.js";
import { posedVertices, quickLookPieces, skinMatrixAt } from "../src/rig/ArQuickLook";

// AR Quick Look's model (3 Dec 2026, src/rig/ArQuickLook.ts): the steps that need no GPU. Posing must match what three's
// vertex shader draws (morphs, then both skin influence sets, then the mesh's transform, in the rig root's frame), and
// the pieces must carry each UV tile's placement in their UVs, real back faces for double-sided materials, and only
// their own section's triangles.

const near = (a: ArrayLike<number>, b: ArrayLike<number>, what: string, epsilon = 1e-5) => {
  assert.equal(a.length, b.length, `${what}: length`);
  for (let i = 0; i < a.length; i++) assert.ok(Math.abs(a[i] - b[i]) < epsilon, `${what}[${i}]: ${a[i]} vs ${b[i]}`);
};

/** Two bones (hip at the origin, a joint 1 m up), three vertices; the third is held by the second influence set only. */
function twoBoneRig() {
  const hip = new THREE.Bone(), joint = new THREE.Bone();
  joint.position.y = 1;
  hip.add(joint);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.5, 0, 0, 1.5, 0, 0, 1.5, 0], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute([0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], 4));
  // SourceMesh's eight-bone skins: a second set of four. Vertex 2 is half hip, half joint, all from this set.
  geometry.setAttribute("skinIndex1", new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], 4));
  geometry.setAttribute("skinWeight1", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0.5, 0.5, 0, 0], 4));
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial());
  const root = new THREE.Group();
  root.add(hip, mesh);
  root.updateMatrixWorld(true);
  mesh.bind(new THREE.Skeleton([hip, joint]));
  return { root, mesh, hip, joint };
}

test("posing matches the skinning shader, including the second influence set", () => {
  const { root, mesh, joint } = twoBoneRig();
  joint.rotation.z = Math.PI / 2; // the joint bends 90°: (0, 1.5, 0) swings to (-0.5, 1, 0)
  root.updateMatrixWorld(true);
  const posed = posedVertices(mesh, root.matrixWorld.clone().invert());
  near(posed.position.subarray(0, 3), [0, 0.5, 0], "hip vertex stays");
  near(posed.position.subarray(3, 6), [-0.5, 1, 0], "joint vertex swings");
  near(posed.position.subarray(6, 9), [-0.25, 1.25, 0], "half and half, from skinIndex1/skinWeight1");
  near(posed.normal!.subarray(3, 6), [0, 1, 0], "the joint's normal turns with it");
  // The same answer three's own CPU skinning gives for the first set (it ignores the second).
  const expected = mesh.applyBoneTransform(1, new THREE.Vector3(0, 1.5, 0)).applyMatrix4(mesh.matrixWorld);
  near(posed.position.subarray(3, 6), expected.toArray(), "three's applyBoneTransform");
  const skin = skinMatrixAt(mesh, 0, new THREE.Matrix4());
  near(skin.elements, new THREE.Matrix4().elements, "an unmoved bone's skin matrix is the identity");
});

test("posing is in the rig root's frame, so a turned or moved stage changes nothing", () => {
  const still = twoBoneRig(), turned = twoBoneRig();
  turned.root.rotation.y = 1.2;
  turned.root.position.set(3, 0.4, -2);
  for (const rig of [still, turned]) { rig.joint.rotation.z = 0.7; rig.root.updateMatrixWorld(true); }
  const a = posedVertices(still.mesh, still.root.matrixWorld.clone().invert());
  const b = posedVertices(turned.mesh, turned.root.matrixWorld.clone().invert());
  near(b.position, a.position, "positions");
  near(b.normal!, a.normal!, "normals");
});

test("fitting morphs are applied before skinning, as the shader applies them", () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, 0, 1, 1, 0, 0, 2, 0], 3));
  geometry.morphAttributes.position = [new THREE.Float32BufferAttribute([0, 0, 0.2, 0, 0, 0.2, 0, 0, 0], 3)];
  geometry.morphTargetsRelative = true;
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial());
  mesh.morphTargetInfluences = [0.5];
  mesh.position.x = 1;
  mesh.updateMatrixWorld(true);
  const posed = posedVertices(mesh, new THREE.Matrix4());
  near(posed.position, [1, 1, 0.1, 2, 1, 0.1, 1, 2, 0], "half a 0.2 m push, then the mesh's own offset");
  assert.equal(posed.normal, null, "no normals in, none out (the piece computes them)");
});

/** A two-section mesh: section 0 hidden, section 1 baked as two UV tile images, the second double-sided. */
function twoSectionMesh() {
  const geometry = new THREE.BufferGeometry();
  // Four triangles over 8 vertices: 0-1-2 (section 0); 2-3-4, 4-5-6 (section 1, tile 0) and 5-6-7 (section 1, tile 1).
  const positions = Array.from({ length: 8 }, (_, i) => [i, 0, 0]).flat();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(Array.from({ length: 8 }, () => [0, 0, 1]).flat(), 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(Array.from({ length: 8 }, (_, i) => [i / 8, 0.5]).flat(), 2));
  geometry.setIndex([0, 1, 2, 2, 3, 4, 4, 5, 6, 5, 6, 7]);
  geometry.addGroup(0, 3, 0);
  geometry.addGroup(3, 9, 1);
  const mesh = new THREE.Mesh(geometry, [new THREE.MeshStandardMaterial(), new THREE.MeshStandardMaterial()]);
  const tile = (offset: [number, number], scale: [number, number], side: THREE.Side) => {
    const map = new THREE.Texture();
    map.repeat.set(...scale);
    map.offset.set(...offset);
    const orm = new THREE.Texture();
    orm.repeat.set(...scale);
    orm.offset.set(...offset);
    return new THREE.MeshStandardMaterial({ map, roughnessMap: orm, metalnessMap: orm, aoMap: orm, side });
  };
  const first = tile([0.1, 0.2], [2, 3], THREE.FrontSide), second = tile([-1, 0], [0.5, 0.5], THREE.DoubleSide);
  const baked = new Map([[1, { materials: [first, second], tileOf: Uint16Array.from([0, 0, 1]) }]]);
  return { mesh, baked, first, second };
}

test("pieces: only their own triangles, the tile's placement in the UVs, back faces for double-sided", () => {
  const { mesh, baked, first, second } = twoSectionMesh();
  mesh.updateMatrixWorld(true);
  const posed = posedVertices(mesh, new THREE.Matrix4());
  const pieces = quickLookPieces(mesh, posed, baked, new Set([0]));
  assert.equal(pieces.length, 2, "section 0 is hidden; section 1 has two tile images");

  const [a, b] = pieces;
  assert.equal(a.material, first);
  assert.deepEqual([...a.geometry.index!.array], [0, 1, 2, 2, 3, 4], "tile 0: vertices 2,3,4,5,6, renumbered");
  near(a.geometry.getAttribute("position").array, [2, 0, 0, 3, 0, 0, 4, 0, 0, 5, 0, 0, 6, 0, 0], "tile 0 positions");
  // uv * repeat + offset: (2/8·2 + 0.1, 0.5·3 + 0.2) for vertex 2, and so on.
  near(a.geometry.getAttribute("uv").array, [2, 3, 4, 5, 6].flatMap(v => [v / 8 * 2 + 0.1, 0.5 * 3 + 0.2]), "tile 0 UVs");

  assert.equal(b.material, second);
  assert.equal(b.geometry.getAttribute("position").count, 6, "three vertices, and their back-face copies");
  assert.deepEqual([...b.geometry.index!.array], [0, 1, 2, 3, 5, 4], "the back face winds the other way");
  near(b.geometry.getAttribute("normal").array, [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], "and faces back");
  near(b.geometry.getAttribute("uv").array, [5, 6, 7, 5, 6, 7].flatMap(v => [v / 8 * 0.5 - 1, 0.25]), "tile 1 UVs, both sides");

  for (const material of [first, second]) {
    assert.equal(material.side, THREE.FrontSide, "the back faces are real now");
    for (const texture of [material.map!, material.roughnessMap!]) {
      assert.deepEqual(texture.repeat.toArray(), [1, 1], "no texture transform left for Quick Look to misread");
      assert.deepEqual(texture.offset.toArray(), [0, 0]);
    }
  }
});

test("a section without a bake, or without UVs, makes no piece", () => {
  const { mesh, baked } = twoSectionMesh();
  mesh.updateMatrixWorld(true);
  const posed = posedVertices(mesh, new THREE.Matrix4());
  assert.equal(quickLookPieces(mesh, posed, undefined, undefined).length, 0, "nothing baked");
  mesh.geometry.deleteAttribute("uv");
  assert.equal(quickLookPieces(mesh, posed, baked, undefined).length, 0, "no UVs");
});

test("the USDZ is life-size and holds one mesh per piece (texture-free pieces, so it runs without a canvas)", async () => {
  const { mesh, baked, first, second } = twoSectionMesh();
  for (const material of [first, second]) Object.assign(material, { map: null, roughnessMap: null, metalnessMap: null, aoMap: null });
  mesh.updateMatrixWorld(true);
  const pieces = quickLookPieces(mesh, posedVertices(mesh, new THREE.Matrix4()), baked, new Set([0]));
  const scene = new THREE.Group();
  for (const piece of pieces) scene.add(Object.assign(new THREE.Mesh(piece.geometry, piece.material), { name: piece.name }));
  scene.updateMatrixWorld(true);
  const files = unzipSync(await new USDZExporter().parseAsync(scene, { maxTextureSize: 512 }));
  const names = Object.keys(files);
  assert.equal(names[0], "model.usda", "the root layer comes first, as USDZ requires");
  const usda = strFromU8(files["model.usda"]);
  assert.match(usda, /metersPerUnit = 1\b/, "one unit is one metre: Quick Look shows the contestant life-size");
  assert.match(usda, /preliminary:anchoring:type = "plane"/, "stands on a floor");
  assert.equal(names.filter(name => name.startsWith("geometries/")).length, 2, "one geometry per piece");
  const doubled = Object.entries(files).find(([name]) => name.startsWith("geometries/") && /faceVertexCounts = \[3, 3\]/.test(strFromU8(files[name])));
  assert.ok(doubled, "the double-sided piece is written with its back face as a second triangle");
});
