import { useFrame, useThree } from "@react-three/fiber";
import { forwardRef, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { facingYaw } from "../lib/ar-support";

// View in AR on Android (3 Dec 2026, lib/ar-support.ts): a WebXR "immersive-ar" session draws the live scene (the same
// rig, shaders, outfit, pose and lights) over the camera, at the scene's own scale (metres: a Medium contestant stands
// about 1.8 m, a Heavy one about 2.1 m). Nothing is exported: the outfit never becomes a file.
//
// Placement moves the world, not the contestant: once the visitor taps a floor point, the XR reference space is offset so
// the scene's origin (the contestant's feet, the lights, the floor shadow) sits on that point, turned to face them. The
// rig, its lights and its shadow keep the coordinates every other part of the viewer assumes.
//
// What the session changes and puts back (ArSessionDriver): the rig hides until placed; the camera's pose, field of view
// and clip range (three writes the device's into it every frame) are restored when the session ends; three's custom
// reference space is cleared so the next session starts unplaced. CharacterViewer turns off, for the session, everything
// that draws through its own camera or render targets (the still-view accumulator, the contact shadow, the automatic
// resolution), because three draws every render call through the XR camera while presenting.

export type ArStatus = "starting" | "searching" | "ready" | "placed" | "failed";

/** Ask for the session. Call it inside the tap that asked (WebXR needs the user's activation): nothing may await first. */
export function requestArSession(overlay: HTMLElement | null): Promise<XRSession> {
  const xr = (navigator as Navigator & { xr?: XRSystem }).xr;
  if (!xr) return Promise.reject(new Error("WebXR is not available"));
  return xr.requestSession("immersive-ar", {
    requiredFeatures: ["hit-test"],
    // The overlay carries the status line and the buttons; without it the system back gesture still ends the session.
    optionalFeatures: overlay ? ["dom-overlay"] : [],
    ...(overlay ? { domOverlay: { root: overlay } } : {}),
  });
}

function makeReticle(): THREE.Mesh {
  const geometry = new THREE.RingGeometry(0.14, 0.18, 40).rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0xf2efe9, transparent: true, opacity: 0.9, depthWrite: false });
  const reticle = new THREE.Mesh(geometry, material);
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  reticle.renderOrder = 10;
  return reticle;
}

/** What a session changes on the camera and the rig, taken before it starts (restoreArView puts it back). */
export interface ArSavedView {
  position: THREE.Vector3; quaternion: THREE.Quaternion; scale: THREE.Vector3;
  fov: number; near: number; far: number; zoom: number; rootVisible: boolean;
}

export function saveArView(camera: THREE.Camera, root: THREE.Object3D): ArSavedView {
  const perspective = camera as THREE.PerspectiveCamera;
  return { position: camera.position.clone(), quaternion: camera.quaternion.clone(), scale: camera.scale.clone(),
    fov: perspective.fov, near: perspective.near, far: perspective.far, zoom: perspective.zoom, rootVisible: root.visible };
}

/** The renderer parts the end of a session touches. */
export interface ArRenderer {
  xr: { setReferenceSpace(space: XRReferenceSpace | null): void };
  setPixelRatio(value: number): void;
  setSize(width: number, height: number, updateStyle?: boolean): void;
  domElement: unknown;
}

/** Put back what the session changed: three writes the device's pose, field of view and projection into the camera
 *  every frame, and keeps a custom reference space across sessions (the next one would start placed, in a dead space). */
export function restoreArView(gl: ArRenderer, camera: THREE.Camera, root: THREE.Object3D, saved: ArSavedView): void {
  gl.xr.setReferenceSpace(null);
  root.visible = saved.rootVisible;
  camera.position.copy(saved.position);
  camera.quaternion.copy(saved.quaternion);
  camera.scale.copy(saved.scale);
  const perspective = camera as THREE.PerspectiveCamera;
  if (perspective.isPerspectiveCamera) {
    Object.assign(perspective, { fov: saved.fov, near: saved.near, far: saved.far, zoom: saved.zoom });
    perspective.updateProjectionMatrix(); // with r3f's current aspect, which it kept up to date meanwhile
  }
  camera.updateMatrixWorld(true);
}

/**
 * r3f's canvas size and pixel ratio, applied to the renderer as r3f applies them (review of #158). While a session
 * presents, three refuses setSize, and r3f does not retry a size it saw change; at the end three restores the size from
 * before the session, and if the session ended while it was still being made XR-compatible, a null ratio and 0x0 (a
 * blank view). So after every session the viewer puts r3f's own values back.
 */
export function reapplyViewport(gl: ArRenderer, state: { size: { width: number; height: number }; viewport: { dpr: number } }): void {
  if (state.viewport.dpr > 0) gl.setPixelRatio(state.viewport.dpr);
  const updateStyle = typeof HTMLCanvasElement !== "undefined" && gl.domElement instanceof HTMLCanvasElement;
  gl.setSize(state.size.width, state.size.height, updateStyle);
}

/** Run `then` after the session has ended and every "end" listener has run (three's restore among them): now if it has
 *  already ended, else on its "end" event, deferred past the rest of that event's listeners. */
export function afterArSession(session: Pick<EventTarget, "addEventListener" | "removeEventListener">, ended: boolean,
  then: () => void, defer: (run: () => void) => void = run => { setTimeout(run, 0); }): void {
  if (ended) { then(); return; }
  const once = () => { session.removeEventListener("end", once); defer(then); };
  session.addEventListener("end", once);
}

interface Placement {
  base: XRReferenceSpace | null;
  hitSource: XRHitTestSource | null;
  hit: DOMPointReadOnly | null;
  viewer: DOMPointReadOnly | null;
  placed: boolean;
}

/** Inside the Canvas while a session runs. `onEnd` is called once the session has ended, however it ended. */
export function ArSessionDriver({ session, root, framebufferScale, onStatus, onEnd, placeRequest }: {
  session: XRSession; root: THREE.Object3D; framebufferScale: number;
  onStatus: (status: ArStatus) => void; onEnd: () => void;
  /** Bumped by the overlay's Move button: pick the floor point again. */
  placeRequest: number;
}) {
  const gl = useThree(s => s.gl);
  const scene = useThree(s => s.scene);
  const camera = useThree(s => s.camera);
  const reticle = useMemo(makeReticle, []);
  const placement = useRef<Placement>({ base: null, hitSource: null, hit: null, viewer: null, placed: false });
  const status = useRef<ArStatus>("starting");
  const say = useRef(onStatus);
  say.current = onStatus;
  const report = (next: ArStatus) => {
    if (status.current === next) return;
    status.current = next;
    say.current(next);
  };

  const get = useThree(s => s.get);

  useEffect(() => {
    let live = true, ended = false;
    const state = placement.current;
    const saved = saveArView(camera, root);
    root.visible = false;
    scene.add(reticle);
    report("starting");

    const place = () => {
      if (!state.base || !state.hit || state.placed) return;
      const yaw = facingYaw(state.hit, state.viewer ?? state.hit);
      // The offset space's origin sits at the hit point, turned so the rig's +Z (its front) points at the viewer.
      const origin = new XRRigidTransform({ x: state.hit.x, y: state.hit.y, z: state.hit.z },
        { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
      gl.xr.setReferenceSpace(state.base.getOffsetReferenceSpace(origin));
      state.placed = true;
      reticle.visible = false;
      root.visible = true;
      report("placed");
    };
    const onSelect = () => place();
    const onEnded = () => { ended = true; if (live) onEnd(); };
    session.addEventListener("select", onSelect);
    session.addEventListener("end", onEnded);

    (async () => {
      gl.xr.setReferenceSpaceType("local");
      gl.xr.setFramebufferScaleFactor(framebufferScale);
      await gl.xr.setSession(session);
      if (!live) return;
      state.base = gl.xr.getReferenceSpace();
      const viewerSpace = await session.requestReferenceSpace("viewer");
      if (!live) return;
      const source = await session.requestHitTestSource?.({ space: viewerSpace });
      if (!source) throw new Error("hit testing is not available");
      if (!live) { source.cancel(); return; }
      state.hitSource = source;
      report("searching");
    })().catch(error => {
      console.error("[ar]", error);
      if (!live) return;
      report("failed");
      session.end().catch(() => { /* already ended */ });
    });

    return () => {
      live = false;
      session.removeEventListener("select", onSelect);
      session.removeEventListener("end", onEnded);
      state.hitSource?.cancel();
      Object.assign(state, { base: null, hitSource: null, hit: null, viewer: null, placed: false });
      // Unmounted before the session ended (the viewer went away, or it is still starting): end it rather than leave
      // the camera running.
      if (!ended) session.end().catch(() => { /* already ended */ });
      scene.remove(reticle);
      restoreArView(gl, camera, root, saved);
      // The canvas: once the session is over and three has put back its own idea of the size, r3f's (reapplyViewport).
      afterArSession(session, ended, () => reapplyViewport(gl, get()));
    };
  }, [session]); // eslint-disable-line react-hooks/exhaustive-deps -- one session, one setup

  // Move: back to picking a floor point (the world returns to the session's own space until the next tap).
  useEffect(() => {
    const state = placement.current;
    if (!placeRequest || !state.placed || !state.base) return;
    state.placed = false;
    gl.xr.setReferenceSpace(state.base);
    root.visible = false;
    report(state.hit ? "ready" : "searching");
  }, [placeRequest]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    reticle.geometry.dispose();
    (reticle.material as THREE.Material).dispose();
  }, [reticle]);

  // Before the frame is drawn (priority 0 < the draw at 1): follow the floor under the screen's centre.
  useFrame((_state, _delta, frame) => {
    const state = placement.current;
    if (!frame || !state.base || !state.hitSource || state.placed) return;
    const pose = frame.getHitTestResults(state.hitSource)[0]?.getPose(state.base);
    state.viewer = frame.getViewerPose(state.base)?.transform.position ?? state.viewer;
    if (!pose) {
      reticle.visible = false;
      state.hit = null;
      report("searching");
      return;
    }
    reticle.matrix.fromArray(pose.transform.matrix);
    reticle.matrixWorldNeedsUpdate = true;
    reticle.visible = true;
    state.hit = pose.transform.position;
    report("ready");
  });

  return null;
}

const STATUS_TEXT: Record<ArStatus, string> = {
  starting: "Starting the camera…",
  searching: "Point the camera at the floor and move it slowly.",
  ready: "Tap to stand the contestant on the ring.",
  placed: "Walk round them. Move picks another spot.",
  failed: "AR could not start on this device.",
};

/**
 * The session's own screen layer (WebXR DOM overlay): what is happening, Move and Exit. Always in the page, empty until a
 * session shows it, because the session is asked for with it. A tap on a button is kept from also placing the contestant
 * (beforexrselect).
 */
export const ArOverlay = forwardRef<HTMLDivElement, { status: ArStatus | null; onMove: () => void; onExit: () => void }>(
  function ArOverlay({ status, onMove, onExit }, ref) {
    const controls = useRef<HTMLDivElement>(null);
    useEffect(() => {
      const element = controls.current;
      if (!element) return;
      const keep = (event: Event) => event.preventDefault();
      element.addEventListener("beforexrselect", keep);
      return () => element.removeEventListener("beforexrselect", keep);
    }, [status === null]); // eslint-disable-line react-hooks/exhaustive-deps
    return (
      <div ref={ref} className={status ? "fixed inset-0 z-[60] flex flex-col justify-between text-fg" : "hidden"}
        style={{ padding: "max(1rem, env(safe-area-inset-top)) max(1rem, env(safe-area-inset-right)) max(1rem, env(safe-area-inset-bottom)) max(1rem, env(safe-area-inset-left))" }}>
        {status && <>
          <p role="status" aria-live="polite" className="hud self-center border-l-2 border-finals bg-ink-950/85 px-3 py-2.5 text-center">
            {STATUS_TEXT[status]}
          </p>
          <div ref={controls} className="flex justify-center gap-3">
            {status === "placed" && <button type="button" onClick={onMove}
              className="hud h-11 bg-ink-950/85 px-5 text-fg">Move</button>}
            <button type="button" onClick={onExit} className="hud h-11 bg-fg px-5 text-ink-950">Exit AR</button>
          </div>
        </>}
      </div>
    );
  });
