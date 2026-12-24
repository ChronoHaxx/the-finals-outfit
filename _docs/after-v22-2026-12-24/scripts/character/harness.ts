import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { CATALOG_FILES, shippedCatalogJson } from "../../../../src/lib/catalog-files";
import { installCatalog } from "../../../../src/lib/catalog";
import { CharacterRig } from "../../../../src/rig/CharacterRig";
import { runOutfitPass, newOutfitPassState } from "../../../../src/rig/OutfitPass";
import { DEV } from "../../../../src/lib/viewer-dev-params";
import { classRigFor } from "../../../../src/rig/Archetype";
import { RigAnimator } from "../../../../src/rig/RigAnimator";
Object.assign(DEV, { reconstructed: true, sourceMeshes: true, sourceAssembly: true, sourceFitting: true, surfaceView: "lit", temporal: true });
installCatalog(Object.fromEntries(Object.entries(CATALOG_FILES).map(([key, { path }]: any) => [key, JSON.parse(shippedCatalogJson(key, fs.readFileSync("C:/work/the-finals-outfit/release-v22-2026-12-24/" + path, "utf8")))])) as any);
export { THREE, DEV, RigAnimator };
const ROOTS = ["C:/work/the-finals-outfit/assets-2026-12-24/", "C:/work/the-finals-outfit/release-v22-2026-12-24/public/"];
export const ORIGIN = "http://local.test/";
(globalThis as any).window = { location: { href: ORIGIN, search: "" }, setTimeout, clearTimeout };
(globalThis as any).self = globalThis;
(globalThis as any).Image = class { onerror: any; set src(_: string) { setTimeout(() => this.onerror?.(new Error("no images")), 0); } addEventListener(t: string, f: any) { if (t === "error") this.onerror = f; } };
const shader = "ReconstructedSurface recoveredSurface(vec2 uv0, vec2 uv1) {\n  ReconstructedSurface surface;\n  return surface;\n}\n";
const sha = createHash("sha256").update(shader).digest("hex");
export const missing: string[] = [];
export let failMesh: RegExp | null = null; export const setFail = (r: RegExp | null) => { failMesh = r; };
export let delay: ((u: string) => number) | null = null; export const setDelay = (d: typeof delay) => { delay = d; };
function local(url: string): string | null {
  const p = decodeURIComponent(new URL(url, ORIGIN).pathname).replace(/^\//, "");
  if (/denylist/i.test(p)) throw new Error("no");
  for (const r of ROOTS) { const f = path.join(r, p); if (fs.existsSync(f)) return f; }
  return null;
}
const INDEX = /reconstructed-assemblies-v1\/|reconstructed-assembly-v2\//;
globalThis.fetch = (async (input: any) => {
  const url = String(input?.url ?? input);
  if (url.endsWith("fake.glsl")) return new Response(shader);
  if (url.endsWith(".json") && !INDEX.test(url))
    return new Response(JSON.stringify({ formatVersion: 1, itemId: "x", shader: "fake.glsl", shaderSha256: sha, textures: [], requiredUvSets: [0] }));
  const f = local(url);
  if (!f) { missing.push(url); return new Response("missing", { status: 404 }); }
  return new Response(fs.readFileSync(f));
}) as any;
THREE.TextureLoader.prototype.load = function (_u: any, onLoad: any) { const t = new THREE.Texture(); setTimeout(() => onLoad?.(t), 0); return t; } as any;
THREE.TextureLoader.prototype.loadAsync = async function () { return new THREE.Texture(); } as any;
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
const gl = new GLTFLoader(); gl.setMeshoptDecoder(MeshoptDecoder);
gl.register((parser: any) => { parser.loadTexture = async () => new THREE.Texture(); return { name: "NOTEX" } as any; });
export const loads: string[] = [];
export const loader = { loadAsync: async (url: string) => {
  loads.push(url);
  const d = delay?.(url) ?? 0; if (d) await new Promise(r => setTimeout(r, d));
  if (failMesh?.test(url)) throw new Error("load failed " + url);
  const f = local(url); if (!f) { missing.push(url); throw new Error("404 " + url); }
  const b = fs.readFileSync(f); return gl.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), "") as any;
} };
export const ASSETS = "/models/reconstructed-assemblies-v1";
export async function makeRig(cls: "light" | "medium" | "heavy" = "medium") {
  const rig = new CharacterRig(loader as any); rig.setPose("idle");
  await body(rig, cls); return rig;
}
export async function body(rig: CharacterRig, cls: "light" | "medium" | "heavy") {
  const found = await classRigFor(cls, true, ASSETS);
  await rig.loadBody("/models/body/SK_Body_M.glb", found ? found.bodyUrl : "/models/reconstructed-meshes-v2/SK_Body_M.glb", found);
}
export async function wear(rig: CharacterRig, build: any, bodyType = "masculine", state = newOutfitPassState(), signal?: { cancelled: boolean; controller: AbortController }) {
  const errors: string[] = []; let unavailable: string[] = [];
  const c = signal ?? { cancelled: false, controller: new AbortController() };
  await runOutfitPass(rig, build, bodyType, state, { cancelled: () => c.cancelled, signal: c.controller.signal, prepared: {} },
    { setError: m => { if (m) errors.push(m); }, setMissingFittingData: () => {}, setHasRecoveredPreview: () => {}, setClassUnavailable: (_a, n) => { unavailable = n; } });
  return { state, errors, unavailable };
}
export function pins(rig: CharacterRig): THREE.SkinnedMesh[] {
  return (rig.root.getObjectsByProperty("isSkinnedMesh", true) as THREE.SkinnedMesh[]).filter(m => m.userData.sourceStaticAttachment === "clavicle_attachment");
}
export function centre(rig: CharacterRig): THREE.Vector3 {
  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  for (const m of pins(rig)) for (let i = 0; i < m.geometry.getAttribute("position").count; i++) box.expandByPoint(m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld));
  return box.getCenter(new THREE.Vector3());
}
export const seat = (rig: CharacterRig) => pins(rig).map(m => m.userData.pinSeat);
