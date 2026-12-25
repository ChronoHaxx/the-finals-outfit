// The real ArSessionDriver (src/components/ArView.tsx) in the real react-three-fiber root with three's real
// WebXRManager; only the GL context, the renderer's drawing and the XR device are stand-ins.
import * as React from "react";
import { StrictMode, useState, useCallback } from "react";
import * as THREE from "three";
import { createRoot, useFrame, type ReconcilerRoot } from "@react-three/fiber";
import { WebXRManager } from "../../../../node_modules/three/src/renderers/webxr/WebXRManager.js";
import { ArSessionDriver } from "../../../../src/components/ArView";

const g = globalThis as any; g.React = React;
let rafs = new Map<number, (t: number) => void>(), rafId = 0;
g.requestAnimationFrame = (f: any) => { rafs.set(++rafId, f); return rafId; };
g.cancelAnimationFrame = (id: number) => { rafs.delete(id); };
g.window = g.window ?? g; g.self = g.self ?? g;
g.XRRigidTransform = class { constructor(public position: any, public orientation: any) {} };
g.XRWebGLLayer = class { framebufferWidth = 1080; framebufferHeight = 2280; framebuffer = {}; ignoreDepthValues = false;
  constructor(s: any) { if (!s || s.ended) throw new Error("InvalidStateError: session ended"); } getViewport() { return { x: 0, y: 0, width: 1080, height: 2280 }; } };
const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
const settle = async () => { for (let i = 0; i < 6; i++) await tick(2); };
const pump = () => { const now = [...rafs]; rafs = new Map(); now.forEach(([, f]) => f(performance.now())); return now.length; };

class Session extends EventTarget {
  ended = false; endCalls = 0; renderState: any = {}; cbs: any[] = []; enabledFeatures = ["hit-test"]; environmentBlendMode = "alpha-blend";
  gate: { ref?: Promise<void> } = {};
  async requestReferenceSpace(type: string) { if (type === "local") await this.gate.ref; return { type, getOffsetReferenceSpace: () => ({ type: "offset" }) }; }
  async requestHitTestSource() { return { cancel() {} }; }
  updateRenderState(s: any) { Object.assign(this.renderState, s); }
  requestAnimationFrame(cb: any) { this.cbs.push(cb); return this.cbs.length; }
  cancelAnimationFrame() { this.cbs = []; }
  frame() { const m = new Float32Array(new THREE.Matrix4().makeTranslation(3, 1.6, 2).elements);
    const pose = { transform: { matrix: m, position: { x: 0, y: 0, z: -1 } }, views: [{ transform: { matrix: m }, projectionMatrix: new THREE.PerspectiveCamera(61, .47, .1, 1000).projectionMatrix.elements, eye: "none" }] };
    const f = { getViewerPose: () => pose, getHitTestResults: () => [{ getPose: () => pose }], session: this };
    const c = this.cbs; this.cbs = []; c.forEach(cb => cb(performance.now(), f)); }
  async end() { this.endCalls++; if (this.ended) throw new Error("ended"); this.ended = true; await tick(1); this.dispatchEvent(new Event("end")); }
}

async function scenario(name: string, strict: boolean, run: (h: any) => Promise<void>) {
  let ratio = 2, size = { w: 390, h: 844 }, target: any = null, draws = 0, xrDraws = 0;
  let compat: Promise<void> | null = null;
  const glctx: any = { getContextAttributes: () => ({ alpha: true, antialias: false, depth: true, stencil: false }), makeXRCompatible: () => compat ?? Promise.resolve() };
  const renderer: any = { domElement: {}, shadowMap: { enabled: true, type: 1 }, outputColorSpace: "srgb", toneMapping: 0, state: { unbindTexture() {} },
    getPixelRatio: () => ratio, getSize: (v: any) => v.set(size.w, size.h), getRenderTarget: () => target, setRenderTarget: (t: any) => { target = t; },
    setPixelRatio(v: any) { ratio = v; this.setSize(size.w, size.h); }, setSize(w: number, h: number) { if (this.xr.isPresenting) return; size = { w, h }; },
    setRenderTargetFramebuffer() {}, dispose() {}, renderLists: { dispose() {} }, forceContextLoss() {},
    render(_s: any, c: any) { draws++; if (this.xr.enabled && this.xr.isPresenting) { xrDraws++; this.xr.updateCamera(c); } } };
  renderer.xr = new (WebXRManager as any)(renderer, glctx);
  const rig = new THREE.Group();
  let api: any;
  function Draw() { useFrame(({ gl, scene, camera }) => { gl.render(scene, camera); }, 1); return null; }
  function App() {
    const [session, setSession] = useState<any>(null); const [place, setPlace] = useState(0);
    const onEnd = useCallback(() => { api.ended++; setSession(null); }, []);
    api = { ...api, start: setSession, move: () => setPlace(n => n + 1) };
    return <><primitive object={rig} /><Draw />
      {session && <ArSessionDriver session={session} root={rig} framebufferScale={1} onStatus={s => api.status.push(s)} onEnd={onEnd} placeRequest={place} />}</>;
  }
  api = { ended: 0, status: [] };
  const canvas: any = { addEventListener() {}, removeEventListener() {}, style: {}, parentElement: null };
  const root = createRoot(canvas) as ReconcilerRoot<any>;
  await root.configure({ gl: () => renderer, size: { width: 390, height: 844, top: 0, left: 0 }, dpr: 2, camera: { position: [0, 1.2, 3.4], fov: 35 } } as any);
  const store = root.render(strict ? <StrictMode><App /></StrictMode> : <App />);
  await settle(); pump();
  const cam = () => (store.getState() as any).camera as THREE.PerspectiveCamera;
  const before = { pos: cam().position.toArray(), fov: cam().fov };
  const report = (label: string) => {
    const d0 = draws; pump(); pump(); const running = draws - d0;
    console.log(`  ${label}: status=${api.status.join(">") || "-"} onEnd=${api.ended} size=${size.w}x${size.h}@${ratio} presenting=${renderer.xr.isPresenting} xr.enabled=${renderer.xr.enabled} rig=${rig.visible}`
      + ` camera=${JSON.stringify(cam().position.toArray().map(v => +v.toFixed(2)))} (was ${JSON.stringify(before.pos)}) fov=${cam().fov.toFixed(0)} draws in 2 page frames=${running} target=${target ? "XR" : "canvas"}`);
  };
  console.log(name);
  await run({ get api() { return api; }, report, root, renderer, setCompat: (p: any) => { compat = p; }, xrDraws: () => xrDraws, unmount: () => root.unmount() });
  root.unmount(); await settle();
}

const strictDev = process.env.NODE_ENV !== "production";
console.log(`React ${strictDev ? "development" : "production"} build`);
await scenario("normal session: start, place, phone locked (the session ends)", false, async h => {
  const s = new Session(); h.api.start(s); await settle(); s.frame(); s.frame(); s.dispatchEvent(new Event("select")); s.frame(); h.report("in AR"); await s.end(); await settle(); h.report("after");
  const t = new Session(); h.api.start(t); await settle(); t.frame(); t.frame(); h.report("second session"); await t.end(); await settle(); h.report("after second");
});
await scenario("ends while the context is made XR-compatible", false, async h => {
  let open: any; h.setCompat(new Promise<void>(r => { open = r; })); const s = new Session(); h.api.start(s); await settle(); await s.end(); await settle(); open(); await settle(); h.report("after");
});
await scenario("ends while the reference space is pending", false, async h => {
  let open: any; const s = new Session(); s.gate.ref = new Promise<void>(r => { open = r; }); h.api.start(s); await settle(); await s.end(); await settle(); open(); await settle(); h.report("after");
});
await scenario("the page leaves the builder during AR", false, async h => {
  const s = new Session(); h.api.start(s); await settle(); s.frame(); h.unmount(); await settle(); console.log(`  session ended by the page: ${s.ended}`);
});
await scenario(`inside StrictMode (src/main.tsx wraps the app in it)`, true, async h => {
  const s = new Session(); h.api.start(s); await settle(); s.frame(); console.log(`  nobody pressed Exit: session.end() calls=${s.endCalls}, ended=${s.ended}`); h.report("state");
});
process.exit(0);
