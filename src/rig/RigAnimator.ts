import * as THREE from "three";
import { DeformationRig } from "./DeformationRig";
import { archetypeTranslationScale, EmoteProps, type AttachBone, type ComponentSpace } from "./EmoteProps";
import { FaceAnimator, type FaceSample } from "./FaceAnimator";
import type { FaceWrapPart } from "./FaceWrap";
import { EmoteSounds } from "./EmoteSounds";
import { SpringBones } from "./SpringBones";
import { frameAt, type PoseCapture, type SharePose } from "../lib/share-pose";
import { clampSpeed } from "../lib/emote-playback";
import type { TakeAction } from "../lib/video-take";

// Showcase animation playback (5 Nov 2026). Plays the game's own front-end clips (outfit-screen idles, slot
// reactions, emotes) on the body's driver skeleton. Every cosmetic follows for free: each one is skinned (or
// rigidly bound) to those same driver bones, so moving a bone moves everything weighted to it.
//
// Clips come from scripts/anim-export/convert-clips.mjs, already in the driver skeleton's local frames. This class
// only schedules them: an AnimationMixer bound to the body scene, crossfades between an idle loop and one-shot
// emotes, and pause (a frozen pose the still-view accumulator can converge on). Stopping fades back to exactly the
// static pose the rig had before: three restores each bone's pre-play value when its last action deactivates.
//
// After each frame's clip, DeformationRig.ts poses the body's *_vpj twist/volume joints the way the game's
// deformation Control Rig does (no clip keys them; left at rest a twisted wrist collapses).
//
// Emote props (EmoteProps.ts) appear on their sockets in the windows the emote's notifies give. Emote sounds
// (EmoteSounds.ts, 12 Nov 2026) follow the same clip clock: every frame they are told the emote's time and whether it
// advances, and keep the game's sound cues in step with it (paused, scrubbed or held: silent).
//
// Transport (10 Nov 2026, the emote timeline): the mixer has two pause switches, three's per-action `paused` (which it
// also sets itself when a clamped one-shot reaches its end) and our `mixer.timeScale`. Only timeScale means "paused"
// here; every hold clears the action's own flag, and "at the end" is read from the time, never from either flag. A
// pause is a hold: the clip in front alone at its time, fades and the clips under it stopped, so a paused frame is
// exactly (clip, time) and a share link can reproduce it. An emote the viewer has paused, scrubbed or stepped is
// "inspected": at its end it stays on the last frame, paused, as a video player does, instead of returning to the idle.
//
// Speed (21 Nov 2026, lib/emote-playback.ts): 0.25x to 4x, as the emote action's own timeScale. Not the mixer's, which
// is the pause switch above, and not the idle's: the idle and every crossfade keep real time (three times fades on the
// mixer's clock). A seek's preroll runs at normal speed, so a held frame, chains included, is the same at any speed and
// a link's paused pose opens identically for everyone. The sounds follow the scaled clock (EmoteSounds.ts).
//
// Faces (12 Nov 2026, FaceAnimator.ts): after the clip and the deformation rig, the clips' Face_* curves pose the worn
// head's FACIAL_* bones through the head's own pose asset, as the game's head AnimBlueprint does.
//
// What this does NOT animate (known gaps, see _docs/showcase-animation-2026-11-05/README.md): cloth simulation
// (coat tails, capes, loose straps stay rigid on their bones), effects (Niagara), skeletal props' own animation,
// props tied to a worn cosmetic, and voice lines (vocalization notifies name a gameplay tag the character's voice
// resolves, not a sound asset).

export type ClipKind = "idle" | "react" | "emote";

/** What the game shows with an emote, from its item data and its animation's notifies (build-emote-catalog.mjs). */
export interface EmoteInfo {
  gameId?: string;
  name?: string;
  /** No display name in the game files (the label is derived from the internal id). */
  unnamed?: boolean;
  description?: string;
  rarity?: string | null;
  season?: number | null;
  /** Spawned prop actors and effects (Niagara systems, effect-only actors): not shown by this preview. */
  props?: string[];
  fx?: string[];
  /** Props spawned only while a particular cosmetic is worn. */
  itemProps?: { prop: string; item: string }[];
  /** An emote animation in the game files that no current emote item plays (older or default emotes). */
  unlisted?: boolean;
  /** Chinals emotes (site-mode.ts): the game's Chinese name, when the label is not already it. */
  nameZh?: string;
  /** Chinals emotes without English text in the game: this site's own translation of the Chinese name, unofficial and
   *  shown as such (the label is then the Chinese name). */
  translation?: string;
}

export interface ClipInfo {
  id: string;
  label: string;
  kind: ClipKind;
  loop: boolean;
  duration: number;
  /** Several emotes can share one animation file. */
  file: string;
  bytes: number;
  /** Thumbnail, relative to the set directory. */
  icon?: string;
  /** The game animation (AnimSequence name) the clip was converted from; keys the emote's props. */
  source?: string;
  emote?: EmoteInfo;
}

/** What the facial animation reads from the viewer's rig (CharacterRig.faceMeshes, faceWraps; the worn items' face
 *  masks, SourceAssembly.loadSourceFaceMask). */
export interface FaceSource {
  meshes: readonly THREE.SkinnedMesh[];
  wraps: readonly FaceWrapPart[];
  masks: readonly string[] | Promise<readonly string[]>;
}

export interface AnimationManifest {
  formatVersion: 1;
  /** "chinals": the Chinals clip set (site-mode.ts); absent for the global set. */
  edition?: "chinals";
  base?: string; // set directory the clip files live in, relative to the manifest
  defaultIdle: string;
  rarityOrder?: string[];
  clips: ClipInfo[];
  /** Emote props manifest (build-props.mjs), relative to the manifest. */
  props?: string;
  /** Facial animation index (build-face.mjs), relative to the manifest. */
  faces?: string;
  /** Emote sounds manifest (build-emote-sounds.mjs), relative to the manifest. */
  sounds?: string;
  /** Bones the props attach to that the body mesh lacks (animated by the clips), and UE component space. */
  attachBones?: AttachBone[];
  componentSpace?: ComponentSpace;
}

export interface ClipData {
  formatVersion: 1;
  id: string;
  frameTime: number;
  qScale: number;
  pScale: number;
  q: [string, number[], number[]][];
  p: [string, number[], number[]][];
  /** The emote's PropAnimSequenceTime curve ([frame keys, seconds], linear): its props' animation time. */
  propTime?: [number[], number[]];
}

/** Seconds into the clip -> the props' animation time, from a clip's PropAnimSequenceTime keys (held at both ends). */
export function propClock(data: Pick<ClipData, "frameTime" | "propTime">): ((time: number) => number) | null {
  if (!data.propTime) return null;
  const [frames, values] = data.propTime;
  const times = frames.map(f => f * data.frameTime);
  return (time: number) => {
    if (time <= times[0]) return values[0];
    for (let i = 1; i < times.length; i++) {
      if (time <= times[i]) return values[i - 1] + (values[i] - values[i - 1]) * (time - times[i - 1]) / (times[i] - times[i - 1]);
    }
    return values[values.length - 1];
  };
}

/** The emote in front, for the timeline (seconds; frames from the clip's own frame time). */
export interface Timeline {
  clip: string;
  time: number;
  duration: number;
  frameTime: number;
  paused: boolean;
}

export interface AnimatorState {
  /** An idle or emote is applied to the skeleton (including while fading back to the static pose). */
  active: boolean;
  /** The pose changes from frame to frame (active and not paused). */
  moving: boolean;
  paused: boolean;
  /** Approximate secondary motion on garment jiggle chains (SpringBones.ts) while the pose moves. */
  sway: boolean;
  /** Emotes and reactions repeat from their first frame instead of returning to the idle (the timeline's Loop). */
  loopEmote: boolean;
  /** The emote speed: a time scale on emotes and reactions (the idle keeps normal speed). */
  speed: number;
  /** The facial animation is switched on (the viewer's switch; it may still have nothing to play: see FaceAnimator). */
  face: boolean;
  idle: string | null;
  current: string | null; // the clip in front: an emote while it plays, else the idle
  loading: string | null;
  error: string | null;
}

const FADE = 0.3; // seconds; long enough to hide a pose jump, short enough to feel responsive
// A video export's sway chains settle this many 60 Hz steps on its first frame (from rest), before frame 0 is drawn.
const SETTLE_STEPS = 90;

/** The clip a video export records (RigAnimator.recordable). */
export interface RecordableClip {
  clip: string;
  label: string;
  /** The game animation: keys the emote's sounds and props. */
  source?: string;
  duration: number;
  /** Loops (an idle, or an emote with Loop on): one pass is recorded, without its repeated first frame. */
  loop: boolean;
  kind: ClipKind;
  /** Its playback speed: the emote speed for an emote, 1 for the idle (a video honours it, 22 Nov 2026). */
  speed: number;
}

/** The clips base URL: VITE_ANIMATIONS_BASE when set, else animations/ next to the app. */
export function animationsBaseUrl(): string {
  const base = (import.meta.env.VITE_ANIMATIONS_BASE as string | undefined)?.trim()
    || `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}animations/`;
  return base.replace(/\/?$/, "/");
}

/** The published clip manifest, or null when this deployment ships no clips (the controls then stay hidden). */
export async function loadAnimationManifest(base = animationsBaseUrl()): Promise<{ manifest: AnimationManifest; clipBase: string;
  propsUrl: string | null; facesUrl: string | null; soundsUrl: string | null } | null> {
  let response: Response;
  try { response = await fetch(`${base}manifest.json`); } catch { return null; }
  if (!response.ok) return null;
  let manifest: AnimationManifest;
  try { manifest = await response.json(); } catch { return null; } // an SPA fallback page: no clips published
  if (manifest?.formatVersion !== 1 || !Array.isArray(manifest.clips) || !manifest.clips.length) return null;
  return { manifest, clipBase: base + (manifest.base ?? ""), propsUrl: manifest.props ? base + manifest.props : null,
    facesUrl: manifest.faces ? base + manifest.faces : null, soundsUrl: manifest.sounds ? base + manifest.sounds : null };
}

type PoseRecord = (readonly [THREE.Object3D, THREE.Vector3, THREE.Quaternion, THREE.Vector3])[];
function restorePose(pose: PoseRecord): void {
  for (const [o, p, q, s] of pose) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
}

/** The clip the viewer starts once the first outfit has loaded, or null to open in the still pose. The idle is the
 *  default; an explicit ?anim= request wins (also in automated captures); ?anim=0 or ?anim=still opens still, as do
 *  automated browsers (the still-pose harnesses), a reduced-motion system setting and the viewer's remembered choice. */
export function initialClip(options: { anim: string | null; defaultIdle: string; automated: boolean;
  reducedMotion: boolean; savedStill: boolean }): string | null {
  const { anim } = options;
  if (anim === "0" || anim === "still") return null;
  if (anim) return anim;
  if (options.automated || options.reducedMotion || options.savedStill) return null;
  return options.defaultIdle;
}

// `translationScale` (22 Nov 2026, archetypes): the clips are authored on the Medium skeleton; on a Light or Heavy body
// their bone translations (the pelvis, the prop bone) scale with the class skeleton, as Unreal's scaled translation
// retargeting carries a Medium animation onto a scaled skeleton. Rotations are unchanged, as the class skeletons' are.
function buildClip(data: ClipData, name: string, translationScale = 1): THREE.AnimationClip {
  if (data.formatVersion !== 1) throw new Error(`Unsupported clip format ${data.formatVersion}`);
  const tracks: THREE.KeyframeTrack[] = [];
  const times = (keys: number[]) => Float32Array.from(keys, k => k * data.frameTime);
  for (const [bone, keys, ints] of data.q) {
    const values = new Float32Array(ints.length);
    for (let i = 0; i < ints.length; i += 4) {
      const x = ints[i] / data.qScale, y = ints[i + 1] / data.qScale, z = ints[i + 2] / data.qScale, w = ints[i + 3] / data.qScale;
      const n = Math.hypot(x, y, z, w) || 1; // int16 quantisation leaves a tiny norm error
      values[i] = x / n; values[i + 1] = y / n; values[i + 2] = z / n; values[i + 3] = w / n;
    }
    tracks.push(new THREE.QuaternionKeyframeTrack(`${bone}.quaternion`, times(keys), values));
  }
  for (const [bone, keys, ints] of data.p)
    tracks.push(new THREE.VectorKeyframeTrack(`${bone}.position`, times(keys),
      Float32Array.from(ints, v => v / data.pScale * translationScale)));
  return new THREE.AnimationClip(name, -1, tracks);
}

/** Clip files by URL. Each animator keeps its own unless it is given one to share (multi-character design, 11 Nov 2026:
 *  characters playing the same animation then download and parse it once). The data is read-only; buildClip copies. */
export type ClipFileCache = Map<string, Promise<ClipData>>;

export class RigAnimator {
  private readonly clipFiles: ClipFileCache;
  private mixer: THREE.AnimationMixer | null = null;
  private root: THREE.Object3D | null = null;
  // By clip id and the class translation scale it was built for ("id@scale"); its name is the id the state reports.
  private clips = new Map<string, Promise<THREE.AnimationClip>>();
  private propClocks = new Map<string, (time: number) => number>(); // by clip id, for clips with a prop clock
  private frameTimes = new Map<string, number>(); // by clip id: seconds per frame, from its file
  private idleAction: THREE.AnimationAction | null = null;
  private emoteAction: THREE.AnimationAction | null = null;
  // Actions replaced mid-play (an emote picked during another, an idle swapped): still fading out, owned by neither
  // slot. Each is stopped once its weight reaches zero; three would otherwise keep it active (disabled, but bound and
  // ticked every frame) for good, one more per emote clicked, and a frozen seek would show it at its frozen weight.
  private fading = new Set<THREE.AnimationAction>();
  private stopping = false;
  private request = 0; // latest play/stop wins when clip downloads overlap
  private disposed = false;
  private translationScale = 1; // the bound body's class skeleton scale (bind; prepareTake builds for it)
  private listeners = new Set<() => void>();
  private poseListeners = new Set<() => void>(); // the held frame moved (seek, scrub, step): no state change
  // The emote in front was paused, scrubbed or stepped by the viewer: it stays on its last frame instead of returning
  // to the idle. Set by the viewer's transport only (a link that plays on from its time still returns to the idle).
  private inspecting = false;
  private seeking = false; // inside hold(): a preroll reaching the clip's end is not the emote ending
  private pendingScrub: number | null = null; // a slider drag's latest time, applied once per frame by update()
  // A video export owns the clock (beginRecording): what to put back afterwards.
  private recorder: { action: THREE.AnimationAction; clip: RecordableClip; time: number; paused: boolean; inspecting: boolean } | null = null;
  // A take's render (poseTake): what to give back, and every action it posed (to switch off when not in a frame).
  private taker: { mixer: THREE.AnimationMixer; request: number; front: THREE.AnimationAction | null; time: number; paused: boolean;
    inspecting: boolean; enabled: Map<THREE.AnimationAction, boolean>; touched: Set<THREE.AnimationAction>;
    propsClip: string | null | undefined; sway: boolean } | null = null;
  private takeClips = new Map<string, THREE.AnimationClip>(); // loaded by prepareTake, by clip id
  /** The viewer is dragging the timeline: the pose changes every frame (the still view uses its motion path). */
  scrubbing = false;
  // The static pose of every bone, captured as playback starts (and for bones an outfit change adds while it plays),
  // so a still render (the share card, an export) can be drawn mid-animation. Cleared once the pose is static again.
  private still = new Map<THREE.Object3D, [THREE.Vector3, THREE.Quaternion, THREE.Vector3]>();
  private holding = false;
  private held: PoseRecord | null = null;
  private snapshot: AnimatorState = { active: false, moving: false, paused: false, sway: true, loopEmote: false, speed: 1, face: true,
    idle: null, current: null, loading: null, error: null };
  /** Rebuilt by the viewer once an outfit pass settles (the chains change with the outfit); reset before unpinning. */
  readonly springs = new SpringBones();
  /** The body's ported deformation rig (null for a body without the helper joints); built when the mixer binds. */
  private deform: DeformationRig | null = null;
  /** Run the deformation rig while animating (?deform=0 turns it off, for comparisons). */
  deformEnabled: boolean;
  /** The props emotes spawn (none when the manifest names no props file). */
  readonly props: EmoteProps;
  /** The worn head's facial animation (inert when the manifest names no faces index, or while switched off). */
  readonly face: FaceAnimator;
  /** The worn head's skinned sections, head-wrapped parts and the worn items' face masks, set by the viewer. */
  private faceSource: (() => FaceSource) | null = null;
  /** The sounds emotes play (silent when the manifest names no sounds file, or none is passed: automated browsers). */
  readonly sounds: EmoteSounds;

  constructor(readonly manifest: AnimationManifest, private readonly clipBase: string,
    options: { sway?: boolean; deform?: boolean; loopEmote?: boolean; speed?: number; propsUrl?: string | null; facesUrl?: string | null;
      face?: boolean; soundsUrl?: string | null; clipFiles?: ClipFileCache } = {}) {
    this.clipFiles = options.clipFiles ?? new Map();
    this.snapshot.sway = options.sway ?? true;
    this.snapshot.loopEmote = options.loopEmote ?? false;
    this.snapshot.speed = clampSpeed(options.speed ?? 1);
    this.snapshot.face = options.face ?? true;
    this.deformEnabled = options.deform ?? true;
    this.props = new EmoteProps(options.propsUrl ?? null, manifest.attachBones ?? [], manifest.componentSpace ?? null);
    // Off, it still knows the faces index, so the viewer can switch it on later (it fetches nothing until then).
    this.face = new FaceAnimator(options.facesUrl ?? null, { enabled: this.snapshot.face });
    // A head's poses arriving while a frame is held: the next update poses it; the still view must draw that frame again.
    this.face.onReady = () => { if (this.snapshot.paused) this.poseListeners.forEach(listener => listener()); };
    this.sounds = new EmoteSounds(options.soundsUrl ?? null);
  }

  /** Where the worn head comes from (the viewer's rig). */
  setFaceSource(source: (() => FaceSource) | null): void {
    this.faceSource = source;
  }

  /** Bind the worn head for facial animation. Call while its bones are still at rest: as playback starts (play() does)
   *  and once an outfit change during playback has settled, after rememberStillPose. Resolves when its poses are ready. */
  bindFace(): Promise<void> {
    const source = this.faceSource?.();
    return this.face.bind(source?.meshes ?? [], source?.wraps ?? [], source?.masks ?? []);
  }

  /** Turn the facial animation on or off (the viewer's switch; ?face=0 opens with it off). Off puts the face back to rest
   *  and fetches nothing more. On binds the worn head (its bones are at rest while the face is off) and fetches the face
   *  curves of the clips in play; a held frame is drawn again once they are ready. Publishing redraws a held frame now. */
  setFace(on: boolean): void {
    if (on === this.snapshot.face) return;
    this.face.setEnabled(on);
    this.publish({ face: on });
    if (!on) return;
    const sources = [this.emoteAction, this.idleAction].map(action => action ? this.info(action.getClip().name)?.source : undefined);
    void Promise.all([this.bindFace(), ...sources.map(source => this.face.prepareClip(source))]).then(() => {
      if (!this.face.enabled || this.disposed) return; // switched off again meanwhile
      this.runFace();
      if (this.snapshot.paused) this.poseListeners.forEach(listener => listener());
    });
  }

  /** The emote speed, 0.25x to 4x (see the top of this file). A held frame stays where it is. */
  setSpeed(speed: number): void {
    const next = clampSpeed(speed);
    if (next === this.snapshot.speed) return;
    this.emoteAction?.setEffectiveTimeScale(next);
    this.publish({ speed: next });
  }

  /** An action's own time scale: the emote speed for the emote in front, normal for the idle. */
  private scaleFor(action: THREE.AnimationAction): number {
    return action === this.emoteAction ? this.snapshot.speed : 1;
  }

  /** Pose the face from the clips the mixer is actually running (a stopped action keeps its last weight: skip it). */
  private runFace(): void {
    if (!this.mixer) return;
    const samples: FaceSample[] = [];
    for (const action of new Set([this.emoteAction, this.idleAction, ...this.fading]))
      if (action && action.enabled && action.isScheduled())
        samples.push({ source: this.info(action.getClip().name)?.source, time: action.time, weight: action.getEffectiveWeight() });
    this.face.apply(samples);
  }

  /** Fetch the props manifest; the state republishes when it arrives (what each emote shows changes). */
  loadProps(): void {
    void Promise.all([this.props.load(), this.sounds.load()]).then(() => this.publish({}));
  }

  /** Turn the deformation rig on or off; off puts its joints back to the still pose. */
  setDeform(on: boolean): void {
    this.deformEnabled = on;
    if (!on) this.deform?.restore();
    else if (this.snapshot.active) this.deform?.apply();
  }

  private runDeform(): void {
    if (this.deformEnabled) this.deform?.apply();
  }

  setSway(on: boolean): void {
    if (!on) this.springs.reset();
    this.publish({ sway: on });
  }

  /** Loop emotes (11 Nov 2026): the emote in front, and every emote after it, repeats until turned off, closed or
   *  replaced. Turned off mid-play, it finishes its current pass and returns to the idle as before. */
  setLoopEmote(on: boolean): void {
    this.publish({ loopEmote: on });
    if (this.emoteAction) this.emoteLoop(this.emoteAction);
  }

  /** A one-shot clip's loop mode. Off: once, clamped on its last frame, so "finished" fires (see onFinished). On: three
   *  wraps the clock past the end and never fires "finished"; the props follow the wrapped time (props.update). */
  private emoteLoop(action: THREE.AnimationAction): void {
    if (this.snapshot.loopEmote) action.setLoop(THREE.LoopRepeat, Infinity);
    else action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  }

  get state(): AnimatorState { return this.snapshot; }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Notified on every state change and whenever a held frame moves (a seek, scrub or step while paused). */
  subscribePose(listener: () => void): () => void {
    const unsubscribe = this.subscribe(listener);
    this.poseListeners.add(listener);
    return () => { unsubscribe(); this.poseListeners.delete(listener); };
  }

  private publish(patch: Partial<AnimatorState>) {
    const next = { ...this.snapshot, ...patch };
    next.active = !!(this.idleAction || this.emoteAction);
    next.moving = next.active && !next.paused;
    next.current = this.emoteAction?.getClip().name ?? this.idleAction?.getClip().name ?? null;
    next.idle = this.idleAction?.getClip().name ?? null;
    this.snapshot = next;
    this.listeners.forEach(listener => listener());
  }

  info(id: string): ClipInfo | undefined { return this.manifest.clips.find(c => c.id === id); }

  /** Seconds per frame of a clip (from its file; 1/30, the exporter's rate, until that has loaded). */
  frameTime(id: string): number { return this.frameTimes.get(id) ?? 1 / 30; }

  /** The clip in front: the emote while one is up, else the idle. */
  private front(): THREE.AnimationAction | null { return this.emoteAction ?? this.idleAction; }

  /** What a video would record now: the emote in front, else the idle (one loop). Null with nothing playing. */
  recordable(): RecordableClip | null {
    const action = this.front();
    if (!this.mixer || !action || this.stopping || this.snapshot.loading) return null;
    const clip = action.getClip(), info = this.info(clip.name);
    return { clip: clip.name, label: info?.label ?? clip.name, source: info?.source, duration: clip.duration,
      loop: action.loop === THREE.LoopRepeat, kind: info?.kind ?? "emote", speed: this.scaleFor(action) };
  }

  /** A video export is driving the clock (update() leaves the pose alone; the viewer's camera turns no springs). */
  get recording(): boolean { return !!this.recorder || !!this.taker; }

  /**
   * Video export (21 Nov 2026): take the clip in front over for a frame-by-frame render. It plays alone, from `start`
   * (clip seconds: a video range's start, 22 Nov), at the times recordFrame() gives; sway, deformation, face and props
   * follow as in playback, sounds stay silent. The sway chains start from rest and settle on the first frame first, so
   * every export of the same outfit, clip and range draws the same frames. endRecording() puts the viewer back.
   */
  beginRecording(start = 0): RecordableClip | null {
    const clip = this.recordable(), action = this.front();
    if (!clip || !action || !this.mixer || this.recording) return null;
    this.recorder = { action, clip, time: Math.min(action.time, clip.duration), paused: this.snapshot.paused, inspecting: this.inspecting };
    this.pendingScrub = null;
    this.sounds.cut();
    for (const other of [this.emoteAction, this.idleAction, ...this.fading]) if (other && other !== action) other.stop();
    this.fading.clear();
    action.enabled = true;
    action.stopFading().setEffectiveWeight(1);
    if (this.snapshot.sway && this.root) { this.springs.reset(); this.springs.rebuild(this.root); }
    this.recordFrame(start, 0);
    for (let i = 0; i < SETTLE_STEPS && this.snapshot.sway; i++) this.springs.update(1 / 60);
    return clip;
  }

  /** Pose the recorded clip at `time` (seconds from its start; a loop wraps), the sway chains stepped `delta` seconds. */
  recordFrame(time: number, delta: number): void {
    const recorder = this.recorder;
    if (!recorder || !this.mixer) return;
    const { action, clip } = recorder;
    this.seeking = true; // a one-shot's last frame touches its end: not the emote ending
    try {
      action.time = clip.loop ? ((time % clip.duration) + clip.duration) % clip.duration : Math.max(0, Math.min(time, clip.duration));
      action.paused = false;
      this.mixer.timeScale = 0;
      this.mixer.update(0);
      action.paused = false; // three sets it when a clamped one-shot reaches its end
      this.runDeform();
      this.runFace();
    } finally {
      this.seeking = false;
    }
    this.props.update(action === this.emoteAction ? action.time : null);
    if (this.snapshot.sway && delta > 0) this.springs.update(delta);
  }

  /** The recorded clip is still the one in front (the viewer picked nothing else meanwhile). */
  recordingCurrent(): boolean {
    return !!this.recorder && this.front() === this.recorder.action && !this.stopping;
  }

  /** Give the clock back: the clip at the time it was at, paused or playing on as before. */
  endRecording(): void {
    const recorder = this.recorder;
    if (!recorder) return;
    this.recorder = null;
    if (!this.mixer || this.front() !== recorder.action) return; // replaced meanwhile: the new clip already owns the pose
    this.seek(recorder.time);
    this.inspecting = recorder.inspecting;
    if (!recorder.paused) this.setPaused(false);
  }

  // --- Takes (22 Nov 2026, lib/video-take.ts) ----------------------------------------------------------------------
  // Recording samples what the mixer blends each frame (takeSample). Rendering takes the clock over like a video export,
  // but poses any blend of clips per frame (poseTake): an idle under an emote, a crossfade, the still pose.

  /** The clips the mixer blends now (weight above zero), and whether the front emote advances audibly (as its sounds
   *  are told each frame: updateSounds). */
  takeSample(): { actions: TakeAction[]; audible: boolean; moving: boolean; sway: boolean } {
    const actions: TakeAction[] = [];
    const mixer = this.mixer;
    if (mixer && !this.recording) {
      for (const action of new Set([this.emoteAction, this.idleAction, ...this.fading])) {
        if (!action || !action.enabled || !action.isScheduled()) continue;
        const weight = action.getEffectiveWeight();
        if (!(weight > 1e-4)) continue;
        const clip = action.getClip();
        actions.push({ clip: clip.name, time: THREE.MathUtils.clamp(action.time, 0, clip.duration), weight,
          rate: action.paused ? 0 : action.getEffectiveTimeScale() * mixer.timeScale, loop: action.loop === THREE.LoopRepeat,
          front: action === this.emoteAction });
      }
    }
    const audible = !!this.emoteAction && !this.stopping && this.snapshot.moving && !!mixer && mixer.timeScale > 0 && !this.scrubbing;
    return { actions, audible, moving: this.snapshot.moving, sway: this.snapshot.sway };
  }

  /** Before rendering a take: load its clips, their faces and props. Resolves with the ids this clip set lacks (a take
   *  from the other game version). */
  async prepareTake(ids: readonly string[]): Promise<string[]> {
    const known = ids.filter(id => this.info(id)), unknown = ids.filter(id => !this.info(id));
    await Promise.all([this.bindFace().catch(() => undefined), ...known.map(async id => {
      const info = this.info(id)!;
      this.takeClips.set(id, await this.clip(id, this.translationScale));
      await Promise.all([this.face.prepareClip(info.source).catch(() => undefined),
        info.loop ? undefined : this.props.prepare(info.source).catch(() => undefined)]);
    })]);
    return unknown;
  }

  /** Take the clock over for a take's render (false with no body bound, or another recording running). Every clip
   *  then shows only as poseTake() says; endTake() gives the viewer back what it had. */
  beginTake(): boolean {
    if (!this.mixer || !this.root || this.recording) return false;
    const front = this.front();
    const touched = new Set([this.emoteAction, this.idleAction, ...this.fading].filter((a): a is THREE.AnimationAction => !!a));
    this.taker = { mixer: this.mixer, request: this.request, front, time: front ? Math.min(front.time, front.getClip().duration) : 0,
      paused: this.snapshot.paused, inspecting: this.inspecting, enabled: new Map([...touched].map(a => [a, a.enabled])), touched,
      propsClip: undefined, sway: this.snapshot.sway };
    this.pendingScrub = null;
    this.sounds.cut();
    this.fading.clear();
    this.springs.reset();
    this.springs.rebuild(this.root);
    return true;
  }

  /** The take's render still owns the clock: no emote picked, stopped or closed, and the same body. */
  takeCurrent(): boolean {
    return !!this.taker && this.taker.mixer === this.mixer && this.taker.request === this.request;
  }

  /**
   * Pose one frame of a take: each clip at its time and weight, everything else off (none: the still pose). The sway
   * steps `delta` seconds while the take's character moved, turned first by the camera's `turn` round it (radians) as
   * orbiting turns it in playback. `settle`: the first frame, whose chains settle from rest as a video export's do.
   */
  poseTake(frame: { actions: readonly { clip: string; time: number; weight: number; front: boolean }[]; sway: boolean; moving: boolean },
    delta: number, turn = 0, settle = false): void {
    const taker = this.taker, mixer = this.mixer;
    if (!taker || !mixer || mixer !== taker.mixer) return;
    const posed = new Set<THREE.AnimationAction>(), faces: FaceSample[] = [];
    let front: { id: string; time: number; weight: number } | null = null;
    this.seeking = true; // a one-shot posed on its last frame is not the emote ending
    try {
      for (const entry of frame.actions) {
        const clip = this.takeClips.get(entry.clip);
        if (!clip) continue;
        const action = mixer.clipAction(clip);
        posed.add(action);
        taker.touched.add(action);
        if (!action.isScheduled()) action.play();
        action.enabled = true;
        action.setEffectiveTimeScale(1).setEffectiveWeight(entry.weight); // (stops any fade)
        action.time = THREE.MathUtils.clamp(entry.time, 0, clip.duration);
        action.paused = false;
        faces.push({ source: this.info(entry.clip)?.source, time: action.time, weight: entry.weight });
        if (entry.front && (!front || entry.weight > front.weight)) front = { id: entry.clip, time: action.time, weight: entry.weight };
      }
      for (const action of taker.touched) if (!posed.has(action)) action.enabled = false;
      mixer.timeScale = 0;
      mixer.update(0); // with nothing enabled, three blends every bone back to its static pose
      for (const action of posed) action.paused = false; // three sets it when a clamped one-shot reaches its end
      if (posed.size) this.runDeform(); else this.deform?.restore();
      this.face.apply(faces); // none: the face at rest
    } finally {
      this.seeking = false;
    }
    const propsClip = front?.id ?? null;
    if (propsClip !== taker.propsClip) {
      taker.propsClip = propsClip;
      this.props.setEmote(propsClip ? this.info(propsClip)?.source : null, propsClip ? this.propClocks.get(propsClip) ?? null : null);
    }
    this.props.update(front ? front.time : null);
    if (frame.sway !== taker.sway) { if (!frame.sway) this.springs.reset(); taker.sway = frame.sway; }
    if (!frame.sway) return;
    if (settle) { for (let i = 0; i < SETTLE_STEPS; i++) this.springs.update(1 / 60); return; }
    if (frame.moving && delta > 0) {
      if (turn) this.springs.turn(turn);
      this.springs.update(delta);
    }
  }

  /** Give the clock back: the clips the take used stopped, the viewer's clip at the time it was at, playing or paused as
   *  before (or the still pose, if nothing played). A clip picked meanwhile keeps the front. */
  endTake(): void {
    const taker = this.taker;
    if (!taker) return;
    this.taker = null;
    const mixer = this.mixer;
    if (!mixer || mixer !== taker.mixer) return;
    for (const action of taker.touched) {
      if (action === this.emoteAction || action === this.idleAction) action.enabled = taker.enabled.get(action) ?? true;
      else action.stop();
    }
    const emote = this.emoteAction?.getClip().name ?? null;
    this.props.setEmote(emote ? this.info(emote)?.source : null, emote ? this.propClocks.get(emote) ?? null : null);
    const front = this.front();
    if (front !== taker.front) return; // picked, stopped or closed meanwhile: that now owns the pose
    if (!front) {
      mixer.timeScale = 1;
      mixer.update(0); // nothing enabled: the static pose
      this.deform?.restore();
      this.face.restore();
      this.springs.reset();
      this.props.update(null);
      return;
    }
    if (!front.isScheduled()) front.play();
    this.seek(taker.time);
    this.inspecting = taker.inspecting;
    if (!taker.paused) this.setPaused(false);
  }

  /** The emote in front and where it is, or null without one (the idle alone has no timeline). */
  timeline(): Timeline | null {
    const action = this.emoteAction;
    if (!this.mixer || !action || this.stopping) return null;
    const clip = action.getClip();
    return { clip: clip.name, time: THREE.MathUtils.clamp(this.pendingScrub ?? action.time, 0, clip.duration),
      duration: clip.duration, frameTime: this.frameTime(clip.name), paused: this.snapshot.paused };
  }

  /** The frame a share records: the emote in front, playing or paused, or the idle when paused on it. Null while the
   *  idle simply plays (the default) or nothing does: the share then shows the still pose, as before poses. */
  sharePose(): PoseCapture | null {
    if (!this.mixer || this.stopping || this.holding) return null;
    const action = this.emoteAction ?? (this.snapshot.paused ? this.idleAction : null);
    if (!action) return null;
    const clip = action.getClip(), frameTime = this.frameTime(clip.name);
    const pose: SharePose = { clip: clip.name, time: THREE.MathUtils.clamp(action.time, 0, clip.duration), paused: this.snapshot.paused };
    return { ...pose, label: this.info(clip.name)?.label ?? clip.name,
      frame: frameAt(pose.time, frameTime), lastFrame: frameAt(clip.duration, frameTime) };
  }

  /** A clip's thumbnail URL, if the set has one. */
  iconUrl(info: ClipInfo): string | null { return info.icon ? this.clipBase + info.icon : null; }

  /** Remember the static pose of bones under `root` not seen before. Call before anything moves them: as playback
   *  starts, and after an outfit change during playback (its new garment bones are still at their authored pose). */
  rememberStillPose(root: THREE.Object3D): void {
    root.traverse(o => {
      if ((o as THREE.Bone).isBone && !this.still.has(o)) this.still.set(o, [o.position.clone(), o.quaternion.clone(), o.scale.clone()]);
    });
  }

  /** Run a synchronous draw with every bone in its static pose, then put the animated pose back. With nothing
   *  playing it just draws. The draw must finish before returning: the next frame re-applies the animation. */
  withStillPose<T>(draw: () => T): T {
    if (!this.snapshot.active || !this.still.size) return draw();
    const live = this.livePose();
    this.applyStill();
    this.props.setHidden(true); // a prop belongs to the emote, not the outfit
    try {
      return draw();
    } finally {
      this.props.setHidden(false);
      restorePose(live);
    }
  }

  /** Hold the static pose over several frames (a multi-frame job such as the 3D export, which bakes the outfit as the
   *  still view shows it): applied at once, re-applied every frame, and the clips' clocks stop until released. Release
   *  puts back the pose from the moment of holding. It must: the mixer only writes a bone when its blended value
   *  changes, so a paused or constant clip would otherwise leave the still pose in place. */
  holdStill(on: boolean): void {
    if (on === this.holding) return;
    this.holding = on;
    this.props.setHidden(on);
    if (on) {
      if (!this.snapshot.active) return;
      this.held = this.livePose();
      this.applyStill();
    } else {
      if (this.held) restorePose(this.held);
      this.held = null;
    }
  }

  private livePose(): PoseRecord {
    return [...this.still.keys()].map(o => [o, o.position.clone(), o.quaternion.clone(), o.scale.clone()] as const);
  }

  private applyStill(): void {
    for (const [o, [p, q, s]] of this.still) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    this.face.restore(); // the same rest for bones the record has; a head that arrived mid-play may not be in it yet
  }

  // `scale`: the class translation scale of the body the clip will play on, read from that body by the caller. Never
  // from the bound body: the first play on a new body builds its clip before bind() (29 Nov 2026: every Light page
  // load played its idle at the Medium pelvis height, the body floating ~15 cm, Heavy sunk as far).
  private clip(id: string, scale: number): Promise<THREE.AnimationClip> {
    const key = `${id}@${scale}`;
    let pending = this.clips.get(key);
    if (!pending) {
      const info = this.info(id);
      if (!info) return Promise.reject(new Error(`Unknown clip ${id}`));
      const href = this.clipBase + info.file;
      let data = this.clipFiles.get(href);
      if (!data) {
        const download = fetch(href).then(async response => {
          if (!response.ok) throw new Error(`Clip ${id} request failed (${response.status})`);
          return await response.json() as ClipData;
        });
        download.catch(() => { if (this.clipFiles.get(href) === download) this.clipFiles.delete(href); }); // a failed download may be retried
        this.clipFiles.set(href, data = download);
      }
      // Each id gets its own AnimationClip (cheap: the tracks are rebuilt from the shared data), so the playing
      // clip's name is always the emote that was picked, not whichever emote first downloaded the file.
      pending = data.then(json => {
        const clock = propClock(json);
        if (clock) this.propClocks.set(id, clock);
        if (json.frameTime > 0) this.frameTimes.set(id, json.frameTime);
        return buildClip(json, id, scale);
      });
      pending.catch(() => this.clips.delete(key));
      this.clips.set(key, pending);
    }
    return pending;
  }

  /** Bind to the rig's current body scene. A different body (a reload) drops every action on the old one. */
  private bind(root: THREE.Object3D): THREE.AnimationMixer {
    if (this.mixer && this.root === root) return this.mixer;
    this.reset();
    this.root = root;
    // A body of another class (rig/Archetype.ts) plays clips built with that class's translation scale; the others go.
    const scale = archetypeTranslationScale(root);
    if (scale !== this.translationScale) {
      this.translationScale = scale;
      for (const key of [...this.clips.keys()]) if (!key.endsWith(`@${scale}`)) this.clips.delete(key);
    }
    // Prop attach bones first: the mixer resolves each track's target node by name once, when an action binds.
    this.props.attach(root);
    this.mixer = new THREE.AnimationMixer(root);
    // Built before anything moves: it keeps the still pose of the joints it drives, to restore them exactly.
    this.deform = DeformationRig.find(root, archetypeTranslationScale(root));
    this.mixer.addEventListener("finished", this.onFinished);
    return this.mixer;
  }

  private onFinished = (event: { action: THREE.AnimationAction }) => {
    // Not an end: a preroll inside hold() touching the last frame, or an emote fading out under stop().
    if (event.action !== this.emoteAction || this.seeking || this.stopping) return;
    if (this.inspecting) {
      // Being studied: stay on the last frame, paused (three set its own flag at the clamp; ours is the timeScale). Its
      // sounds end as at a natural end (the pause that follows does not cut them).
      event.action.paused = false;
      this.mixer!.timeScale = 0;
      this.sounds.release();
      this.publish({ paused: true });
      return;
    }
    this.returnFromEmote(true);
    this.publish({});
  };

  /** The emote in front ends: back to the idle when one plays (or ran under it), else to the static pose. `natural`: it
   *  played to its end, so its sounds end as in the game; closed by the viewer, they fade out. */
  private returnFromEmote(natural = false): void {
    const ended = this.emoteAction;
    if (!ended) return;
    this.emoteAction = null;
    this.inspecting = false;
    this.pendingScrub = null;
    this.props.setEmote(null);
    this.sounds.setEmote(null, { ringOut: natural });
    ended.paused = true; // its frame holds while it fades out (the fade runs on the mixer's clock, not the action's)
    if (this.idleAction) {
      this.idleAction.enabled = true;
      this.idleAction.setEffectiveWeight(1);
      // Keep the idle starting from its own first frame, as the game re-enters it.
      ended.crossFadeTo(this.idleAction.reset().play(), FADE, false);
      this.fading.add(ended);
    } else {
      ended.fadeOut(FADE);
      this.stopping = true;
    }
  }

  /** The viewer leaves the emote (the timeline's close button): as if it had ended. */
  leaveEmote(): void {
    if (!this.mixer || !this.emoteAction) return;
    ++this.request;
    this.returnFromEmote();
    this.mixer.timeScale = 1;
    this.publish({ paused: false, loading: null });
  }

  /** Play an idle (loops, becomes the resting motion) or a one-shot emote/reaction (returns to the idle after). */
  async play(root: THREE.Object3D, id: string): Promise<void> {
    const info = this.info(id);
    if (!info) throw new Error(`Unknown clip ${id}`);
    if (this.disposed) return;
    const request = ++this.request;
    this.publish({ loading: id, error: null });
    // The face too (its curves and the worn head's poses; a failure leaves the face at rest): a held frame must not
    // change when they arrive late. Bound now, while the head is at rest or already bound.
    const face = Promise.all([this.bindFace(), this.face.prepareClip(info.source)]);
    let clip: THREE.AnimationClip;
    try {
      // An emote waits for its props and sounds too (a failed one stays hidden or silent): they must not come in late.
      [clip] = await Promise.all([this.clip(id, archetypeTranslationScale(root)), info.loop ? undefined : this.props.prepare(info.source).catch(() => undefined),
        info.loop ? undefined : this.sounds.prepare(info.source).catch(() => undefined), face]);
    } catch (error) {
      if (request === this.request) this.publish({ loading: null, error: `Couldn’t load ${info.label}` });
      throw error;
    }
    if (request !== this.request) return; // superseded while downloading
    const mixer = this.bind(root);
    this.inspecting = false;
    this.pendingScrub = null;
    if (!this.snapshot.active) { this.still.clear(); this.rememberStillPose(root); } // nothing applied yet: static
    const action = mixer.clipAction(clip);
    this.fading.delete(action); // picked again while it faded out: it is the incoming action now
    action.enabled = true;
    action.setEffectiveTimeScale(info.loop ? 1 : this.snapshot.speed).setEffectiveWeight(1);
    this.stopping = false;
    if (info.loop) {
      action.setLoop(THREE.LoopRepeat, Infinity);
      const previous = this.emoteAction ?? this.idleAction;
      if (previous === action) { this.publish({ loading: null, paused: false }); mixer.timeScale = 1; return; }
      action.reset().play();
      if (previous) { previous.crossFadeTo(action, FADE, false); this.fading.add(previous); } else action.fadeIn(FADE);
      if (this.idleAction && this.idleAction !== action && this.idleAction !== previous) {
        this.idleAction.fadeOut(FADE);
        this.fading.add(this.idleAction);
      }
      this.emoteAction = null;
      this.idleAction = action;
      this.props.setEmote(null);
      this.sounds.setEmote(null);
    } else {
      this.emoteLoop(action);
      const previous = this.emoteAction ?? this.idleAction;
      action.reset().play();
      if (previous && previous !== action) previous.crossFadeTo(action, FADE, false); else if (!previous) action.fadeIn(FADE);
      // A replaced emote is done; the idle stays, faded under the emote, to come back when it ends.
      if (this.emoteAction && this.emoteAction !== action) this.fading.add(this.emoteAction);
      this.emoteAction = action;
      this.props.setEmote(info.source, this.propClocks.get(id) ?? null);
      this.props.update(0);
      this.sounds.setEmote(info.source);
    }
    mixer.timeScale = 1;
    this.publish({ loading: null, paused: false });
  }

  /** Start an idle without taking the front (21 Nov 2026): the viewer's first motion once the outfit has loaded, when
   *  the viewer already picked an emote while it was loading (AnimationControls). The emote stays in front and the
   *  idle runs under it, as play() leaves an idle under an emote, so the emote comes back to it when it ends. Takes no
   *  new request, so an emote still downloading is not superseded; it waits for that one to land. With nothing up any
   *  more (the emote ended, or failed to load) it plays as play() would. Does nothing (resolves false) when an idle
   *  already runs or the viewer stopped or closed their emote meanwhile. */
  async playUnder(root: THREE.Object3D, id: string): Promise<boolean> {
    if (!this.info(id)?.loop) throw new Error(`Not an idle: ${id}`);
    const request = this.request;
    const clip = await this.clip(id, archetypeTranslationScale(root));
    while (this.snapshot.loading !== null) { // the viewer's pick still downloading: look again once it lands or fails
      if (this.disposed) return false;
      await new Promise<void>(resolve => { const off = this.subscribe(() => { off(); resolve(); }); });
    }
    if (this.disposed || this.idleAction) return false;
    if (this.emoteAction && !this.stopping && this.mixer && this.root === root) {
      const action = this.mixer.clipAction(clip);
      this.fading.delete(action);
      action.setEffectiveTimeScale(1).setEffectiveWeight(1); // as play() sets an idle (normal speed)
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.reset().play();
      action.enabled = false; // no weight until the emote ends into it (returnFromEmote)
      this.idleAction = action;
      this.publish({});
      return true;
    }
    if (request !== this.request) return false; // stopped or closed meanwhile: the viewer's choice
    await this.play(root, id);
    return this.snapshot.idle === id;
  }

  /** Fade back to the static pose. */
  stop(): void {
    ++this.request;
    this.inspecting = false;
    this.pendingScrub = null;
    if (!this.mixer) return;
    for (const action of [this.emoteAction, this.idleAction]) action?.fadeOut(FADE);
    this.props.setEmote(null);
    this.sounds.setEmote(null);
    this.mixer.timeScale = 1;
    this.stopping = true;
    this.publish({ paused: false, loading: null });
  }

  /** Pause or resume. A pause is a hold of the frame on screen (see the top of this file); pausing an emote marks it
   *  inspected. Resuming an emote that sits on its last frame plays it again from the start. */
  setPaused(paused: boolean): void {
    if (this.recording) return; // a video export owns the clock
    const action = this.front();
    if (!this.mixer || !this.snapshot.active || !action || this.stopping) return;
    if (paused) {
      if (action === this.emoteAction) this.inspecting = true;
      this.hold(action.time, false); // no preroll: the chains keep the swing they have
      return;
    }
    this.pendingScrub = null;
    if (action === this.emoteAction && action.time >= action.getClip().duration - 1e-4) action.reset(); // still scheduled
    action.paused = false;
    this.mixer.timeScale = 1;
    this.publish({ paused: false });
  }

  /** Hold the clip in front at a time (seconds), paused. `preroll` (default on): with sway on, the last 1.5 s are
   *  played through first at 60 Hz so the chains carry the motion leading into that frame. `inspect`: the viewer's
   *  own seek (the timeline), which keeps an emote on its last frame at its end. Captures and links leave it off. */
  seek(seconds: number, options: { preroll?: boolean; inspect?: boolean } = {}): void {
    if (this.recording) return;
    if (options.inspect && this.emoteAction) this.inspecting = true;
    this.hold(seconds, options.preroll ?? true);
  }

  /** A timeline drag: the latest time is held on the next frame without the preroll (one hold per frame, however
   *  many input events arrive). A seek on release settles the chains. */
  scrub(seconds: number): void {
    if (!this.emoteAction || this.recording) return;
    this.inspecting = true;
    this.pendingScrub = seconds;
    this.poseListeners.forEach(listener => listener());
  }

  /** Step whole frames from the frame on screen (between two frames, one step reaches the next boundary), paused. */
  step(frames: number): void {
    const action = this.front();
    if (!this.mixer || !action || !frames || this.recording) return;
    const clip = action.getClip(), frameTime = this.frameTime(clip.name);
    const at = (this.pendingScrub ?? action.time) / frameTime;
    const frame = frames > 0 ? Math.floor(at + 1e-3) + frames : Math.ceil(at - 1e-3) + frames;
    this.seek(THREE.MathUtils.clamp(frame * frameTime, 0, clip.duration), { inspect: true });
  }

  private hold(seconds: number, preroll: boolean): void {
    const action = this.front();
    if (!this.mixer || !action) return;
    this.pendingScrub = null;
    this.sounds.cut(); // every pause, seek, scrub and step comes through here: silent at once, not a frame later
    for (const other of [this.emoteAction, this.idleAction, ...this.fading]) if (other && other !== action) other.stop();
    this.fading.clear();
    action.enabled = true;
    action.stopFading().setEffectiveWeight(1);
    const target = Math.max(0, Math.min(seconds, action.getClip().duration));
    const lead = preroll && this.snapshot.sway && this.springs.count ? Math.min(1.5, target) : 0;
    this.seeking = true;
    action.setEffectiveTimeScale(1); // the preroll plays at normal speed: the held frame is the same at any speed
    try {
      action.time = target - lead;
      action.paused = false;
      this.mixer.timeScale = 1;
      this.mixer.update(0);
      this.runDeform();
      for (let t = 0; t < lead - 1e-6; t += 1 / 60) {
        const step = Math.min(1 / 60, lead - t);
        this.mixer.update(step);
        this.runDeform();
        this.springs.update(step);
      }
      action.time = target; // exact, whatever rounding the steps left
      action.paused = false; // three sets it if the lead touched the end of a one-shot
      this.mixer.timeScale = 0;
      this.mixer.update(0);
      this.runDeform();
      this.runFace();
    } finally {
      action.setEffectiveTimeScale(this.scaleFor(action));
      this.seeking = false;
    }
    this.props.update(action === this.emoteAction ? action.time : null);
    if (this.snapshot.paused) this.poseListeners.forEach(listener => listener());
    else this.publish({ paused: true });
  }

  /** Open a shared pose (lib/share-pose.ts): its clip at its time, held there or playing on. `idle`, for an emote:
   *  the idle to start under it first when none runs (it comes back when the emote ends). Resolves false when the
   *  clip is unknown or the viewer picked something else meanwhile. */
  async openPose(root: THREE.Object3D, pose: SharePose, options: { idle?: string | null; play?: boolean } = {}): Promise<boolean> {
    const info = this.info(pose.clip);
    if (!info) return false;
    if (options.idle && !info.loop && !this.idleAction && this.info(options.idle)) {
      await this.play(root, options.idle);
      if (this.snapshot.idle !== options.idle) return false;
    }
    await this.play(root, pose.clip);
    if (this.front()?.getClip().name !== pose.clip) return false; // superseded: never seek what the viewer chose
    // A link's milliseconds name a frame: land on it exactly (1.233 s at 30 fps is frame 37, 1.2333... s).
    const frameTime = this.frameTime(pose.clip), frames = pose.time / frameTime;
    const time = Math.abs(frames - Math.round(frames)) < 0.02 ? Math.round(frames) * frameTime : pose.time;
    this.seek(time, { inspect: pose.paused });
    if (!pose.paused && options.play !== false) this.setPaused(false);
    return true;
  }

  update(delta: number): void {
    if (!this.mixer) return;
    if (this.recording) { this.sounds.update(null, false); return; } // a video export poses each frame itself
    if (this.holding) { if (this.snapshot.active) this.applyStill(); this.sounds.update(null, false); return; }
    if (this.pendingScrub !== null) this.hold(this.pendingScrub, false);
    const step = Math.min(delta, 0.1); // a hidden tab must not jump half an emote
    this.mixer.update(step);
    this.runDeform();
    this.runFace();
    this.props.update(this.emoteAction ? this.emoteAction.time : null);
    this.updateSounds();
    for (const action of this.fading) {
      if (action === this.emoteAction || action === this.idleAction) this.fading.delete(action);
      else if (action.getEffectiveWeight() <= 0 || !action.isScheduled()) { action.stop(); this.fading.delete(action); }
    }
    if (this.snapshot.sway && this.snapshot.moving) this.springs.update(step);
    if (this.stopping) {
      // Every action has faded to zero weight: deactivate them so three restores the static pose exactly.
      const live = [this.emoteAction, this.idleAction].filter((a): a is THREE.AnimationAction => !!a);
      if (live.every(action => action.getEffectiveWeight() <= 0 || !action.isScheduled())) {
        this.mixer.stopAllAction();
        this.fading.clear();
        this.deform?.restore(); // the mixer restores the bones it animated; the rig's joints are put back here
        this.face.restore(); // and the face's bones (before the viewer unpins a legacy head's branches)
        this.springs.reset(); // before the viewer unpins legacy branches (it reacts to the state published below)
        this.emoteAction = this.idleAction = null;
        this.still.clear();
        this.stopping = false;
        this.publish({ paused: false });
      }
    }
  }

  /** The viewer is done with this animator: it unmounts, or Chinals mode swapped the clip set (site-mode.ts). Like
   *  reset(), and a play() or openPose() still downloading its clip returns without binding when the download lands
   *  (else it would build a mixer on the shared body that nothing updates, leave its prop showing, and the next
   *  animator would take that frame for the still pose). */
  dispose(): void {
    this.disposed = true;
    ++this.request;
    this.reset();
    this.sounds.dispose();
    // The head is shared with the next animator (Chinals mode, site-mode.ts): its bones back to rest, and a bind still
    // waiting for the head's files is dropped, so this face never touches it again.
    this.face.unbind();
  }

  /** The emote's clock for its sounds, advancing only while it plays (paused, held by a seek or scrubbed: silent), and
   *  how fast: the emote speed. */
  private updateSounds(): void {
    const emote = this.emoteAction;
    const clock = emote && !this.stopping
      ? { time: emote.time, duration: emote.getClip().duration, looping: emote.loop === THREE.LoopRepeat, rate: this.snapshot.speed } : null;
    this.sounds.update(clock, !!clock && this.snapshot.moving && this.mixer!.timeScale > 0 && !this.scrubbing);
  }

  /** Drop every action now (no fade): the body is being replaced or the viewer unmounts. */
  reset(): void {
    this.springs.reset();
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer.removeEventListener("finished", this.onFinished);
      if (this.root) this.mixer.uncacheRoot(this.root);
    }
    this.deform?.restore();
    this.deform = null;
    this.face.restore(); // the binding stays: the viewer binds again once a new outfit has settled
    this.props.detach();
    this.sounds.setEmote(null);
    this.mixer = null;
    this.root = null;
    this.idleAction = this.emoteAction = null;
    this.fading.clear();
    this.stopping = false;
    this.inspecting = false;
    this.seeking = false;
    this.pendingScrub = null;
    this.recorder = null; // a new body: the export watching recordingCurrent() stops
    this.taker = null; // and a take's render watching takeCurrent()
    this.still.clear();
    this.held = null; // a new body: the old bones' poses mean nothing (a running hold stays, as its owner expects)
    if (this.snapshot.active || this.snapshot.paused) this.publish({ paused: false });
  }
}
