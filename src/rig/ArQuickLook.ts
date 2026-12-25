import * as THREE from "three";
import { USDZExporter } from "three/examples/jsm/exporters/USDZExporter.js";
import { bakeOutfit, disposeBakedOutfit, morphedAttribute, sectionsOf, visibleMeshes, type BakedSection } from "./OutfitExport";

// AR Quick Look on iPhone and iPad (3 Dec 2026, lib/ar-support.ts): the contestant on screen, as one USDZ built on the
// device, for Safari's `<a rel="ar">`. Behind VITE_AR_QUICK_LOOK, off by default: Quick Look can save and share the file.
//
// USDZ through three's USDZExporter (r184) takes a static scene of MeshStandardMaterial meshes, one material per mesh,
// and writes UsdPreviewSurface. So, from the live rig:
// 1. Pose. Each visible mesh's vertices are posed on the CPU at one instant, in the rig root's frame: fitting morphs,
//    then skinning with both influence sets (SourceMesh's eight-bone skins), then the mesh's own transform. This is what
//    three's vertex shader does; shader-side vertex offsets (fur shells) are not reproduced.
// 2. Materials. The export's UV-space bake (OutfitExport.ts bakeOutfit) turns every recovered shader into plain PBR
//    images: base colour + opacity, tangent-space normal, occlusion/roughness/metalness, emissive.
// 3. Pieces. Every baked section, per UV tile image, becomes its own mesh with only its triangles. The tile's placement
//    (the bake's texture offset and repeat) is written into the UVs instead of a texture transform, which Quick Look
//    reads wrongly (Apple feedback FB10036297, FB11442287, noted in the exporter). A double-sided material gets its back
//    faces as real triangles: the exporter writes no doubleSided flag, and USD's default is one-sided.
// Left out, as in the .glb export: additive holograms (no additive blending in UsdPreviewSurface) and sections the bake
// cannot read (not a standard material, or no UVs).
//
// The scene is in metres, and USDZExporter writes metersPerUnit = 1: Quick Look shows the contestant life-size.

/** The CPU skin matrix of one vertex: bindMatrixInverse · Σ wᵢ (boneᵢ.matrixWorld · boneInverseᵢ) · bindMatrix, over the
 *  first influence set and, where the geometry has one, the second (skinIndex1/skinWeight1). */
export function skinMatrixAt(mesh: THREE.SkinnedMesh, vertex: number, target: THREE.Matrix4): THREE.Matrix4 {
  const sum = target.elements;
  sum.fill(0);
  const bone = SCRATCH_BONE;
  const geometry = mesh.geometry, { bones, boneInverses } = mesh.skeleton;
  for (let set = 0; set < 2; set++) {
    const joints = geometry.getAttribute(set ? "skinIndex1" : "skinIndex");
    const weights = geometry.getAttribute(set ? "skinWeight1" : "skinWeight");
    if (!joints || !weights) continue;
    for (let k = 0; k < 4; k++) {
      const weight = weights.getComponent(vertex, k);
      if (!weight) continue;
      const index = joints.getComponent(vertex, k);
      if (!bones[index]) continue;
      bone.multiplyMatrices(bones[index].matrixWorld, boneInverses[index]);
      for (let e = 0; e < 16; e++) sum[e] += weight * bone.elements[e];
    }
  }
  return target.premultiply(mesh.bindMatrixInverse).multiply(mesh.bindMatrix);
}
const SCRATCH_BONE = new THREE.Matrix4();

export interface PosedVertices { position: Float32Array; normal: Float32Array | null }

/** The mesh's vertices as the preview draws them now, in `space` (world → space; the rig root's inverse world matrix). */
export function posedVertices(mesh: THREE.Mesh, space: THREE.Matrix4): PosedVertices {
  const geometry = mesh.geometry;
  const position = morphedAttribute(geometry, mesh.morphTargetInfluences, "position");
  if (!position) throw new Error(`${mesh.name || "mesh"} has no positions`);
  const normal = morphedAttribute(geometry, mesh.morphTargetInfluences, "normal");
  const world = new THREE.Matrix4().multiplyMatrices(space, mesh.matrixWorld);
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(world);
  const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh && geometry.hasAttribute("skinIndex")
    ? mesh as THREE.SkinnedMesh : null;
  const skin = new THREE.Matrix4(), point = new THREE.Vector3(), direction = new THREE.Vector3();
  for (let v = 0; v < position.length / 3; v++) {
    if (skinned) skinMatrixAt(skinned, v, skin);
    point.fromArray(position, v * 3);
    if (skinned) point.applyMatrix4(skin);
    point.applyMatrix4(world).toArray(position, v * 3);
    if (!normal) continue;
    direction.fromArray(normal, v * 3);
    if (skinned) direction.transformDirection(skin); // as skinnormal_vertex: the skin matrix, then normalised
    direction.applyMatrix3(normalMatrix).normalize().toArray(normal, v * 3);
  }
  return { position, normal };
}

export interface QuickLookPiece { name: string; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }

function bakedTexturesOf(material: THREE.MeshStandardMaterial): THREE.Texture[] {
  return [...new Set([material.map, material.normalMap, material.roughnessMap, material.metalnessMap, material.aoMap,
    material.emissiveMap])].filter((t): t is THREE.Texture => !!t);
}

/**
 * One mesh's baked sections as Quick Look pieces: per section and UV tile image, its own triangles over its own
 * vertices (posed), with the tile's texture offset/repeat folded into the UVs (and the textures reset to identity), and
 * double-sided materials given real back faces. Takes ownership of the baked materials' texture transforms and sides.
 */
export function quickLookPieces(mesh: THREE.Mesh, posed: PosedVertices, baked: Map<number, BakedSection> | undefined,
  hidden: ReadonlySet<number> | undefined): QuickLookPiece[] {
  const geometry = mesh.geometry, index = geometry.index, uv = geometry.getAttribute("uv");
  const vertexAt = (k: number) => index ? index.getX(k) : k;
  const pieces: QuickLookPiece[] = [];
  for (const section of sectionsOf(mesh)) {
    const bakedSection = baked?.get(section.materialIndex);
    if (!bakedSection || hidden?.has(section.materialIndex) || !uv) continue;
    // The section's whole triangles, numbered as the bake numbered them (tileOf).
    const triangles: number[] = [];
    for (const [start, count] of section.ranges)
      for (let k = start, end = start + count - count % 3; k < end; k += 3) triangles.push(k);
    bakedSection.materials.forEach((material, ordinal) => {
      const mine = triangles.filter((_, t) => (bakedSection.tileOf ? bakedSection.tileOf[t] : 0) === ordinal);
      if (!mine.length) return;
      const remap = new Map<number, number>(), corners: number[] = [];
      for (const k of mine) for (let c = 0; c < 3; c++) {
        const v = vertexAt(k + c);
        let at = remap.get(v);
        if (at === undefined) remap.set(v, at = remap.size);
        corners.push(at);
      }
      const back = material.side === THREE.DoubleSide;
      const count = remap.size, total = back ? count * 2 : count;
      const positions = new Float32Array(total * 3), normals = new Float32Array(total * 3), uvs = new Float32Array(total * 2);
      const repeat = material.map?.repeat ?? new THREE.Vector2(1, 1), offset = material.map?.offset ?? new THREE.Vector2();
      for (const [v, at] of remap) {
        for (let c = 0; c < 3; c++) positions[at * 3 + c] = posed.position[v * 3 + c];
        if (posed.normal) for (let c = 0; c < 3; c++) normals[at * 3 + c] = posed.normal[v * 3 + c];
        uvs[at * 2] = uv.getX(v) * repeat.x + offset.x;
        uvs[at * 2 + 1] = uv.getY(v) * repeat.y + offset.y;
      }
      const indices = corners.slice();
      if (back) {
        positions.copyWithin(count * 3, 0, count * 3);
        uvs.copyWithin(count * 2, 0, count * 2);
        for (let i = 0; i < count * 3; i++) normals[count * 3 + i] = -normals[i];
        for (let i = 0; i < corners.length; i += 3) indices.push(corners[i] + count, corners[i + 2] + count, corners[i + 1] + count);
      }
      const piece = new THREE.BufferGeometry();
      piece.setAttribute("position", new THREE.BufferAttribute(positions, 3));
      piece.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
      piece.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
      piece.setIndex(total > 65535 ? new THREE.Uint32BufferAttribute(indices, 1) : new THREE.Uint16BufferAttribute(indices, 1));
      if (!posed.normal) piece.computeVertexNormals();
      for (const texture of bakedTexturesOf(material)) { texture.repeat.set(1, 1); texture.offset.set(0, 0); }
      material.side = THREE.FrontSide;
      pieces.push({ name: `${mesh.name || "mesh"}_${section.materialIndex}_${ordinal}`, geometry: piece, material });
    });
  }
  return pieces;
}

export interface QuickLookModel { usdz: Uint8Array<ArrayBuffer>; pieces: number; triangles: number; warnings: string[] }

/** Build the USDZ for the contestant on screen. The pose is the one shown when this is called. */
export async function buildQuickLookModel(root: THREE.Object3D, renderer: THREE.WebGLRenderer, camera: THREE.Camera,
  options: { textureSize: number; onProgress?: (message: string) => void }): Promise<QuickLookModel> {
  root.updateMatrixWorld(true);
  const space = root.matrixWorld.clone().invert(); // the rig's own frame: upright, feet on y = 0, facing +Z
  // Posed now, in one go, before the bake's first await: the animation keeps playing while it bakes.
  const posed = new Map(visibleMeshes(root).map(mesh => [mesh, posedVertices(mesh, space)]));
  const outfit = await bakeOutfit(root, renderer, camera, options);
  const pieces: QuickLookPiece[] = [];
  try {
    const warnings = outfit.warnings.map(w => w.replace("glTF has no additive blending", "USD has no additive blending"));
    if (outfit.keptSections) warnings.push(`${outfit.keptSections} section(s) without a bake left out`);
    for (const mesh of outfit.meshes) {
      const vertices = posed.get(mesh);
      if (!vertices || outfit.additive.has(mesh)) continue;
      pieces.push(...quickLookPieces(mesh, vertices, outfit.baked.get(mesh), outfit.hidden.get(mesh)));
    }
    options.onProgress?.("Writing the AR model");
    const scene = new THREE.Group();
    for (const piece of pieces) {
      const mesh = new THREE.Mesh(piece.geometry, piece.material);
      mesh.name = piece.name;
      scene.add(mesh);
    }
    scene.updateMatrixWorld(true);
    const usdz = await new USDZExporter().parseAsync(scene, { maxTextureSize: options.textureSize });
    const triangles = pieces.reduce((n, piece) => n + piece.geometry.index!.count / 3, 0);
    return { usdz, pieces: pieces.length, triangles, warnings };
  } finally {
    for (const piece of pieces) piece.geometry.dispose();
    disposeBakedOutfit(outfit);
  }
}

/** Open a USDZ in AR Quick Look, the way Safari expects it: an `<a rel="ar">` with one `<img>` child, clicked. */
export function openQuickLook(url: string): void {
  const anchor = document.createElement("a");
  anchor.rel = "ar";
  anchor.href = url;
  anchor.download = "contestant.usdz"; // a blob address has no file name of its own
  anchor.appendChild(document.createElement("img"));
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
  }
}
