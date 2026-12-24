// Saved outfits, wired into the builder.
//
// The outfit on screen is always one of: a saved outfit (every hand edit is saved into it as you go), or a
// draft that is not saved yet (an opened share link, or a roll made while at the cap). Nothing here ever
// overwrites work the user made by hand:
// - Opening a share link shows it as a draft. Your saved outfits are untouched; the first edit (or Save)
//   makes it a saved outfit of its own. Until then the link stays in the address bar, so a reload shows it.
// - Randomise and Reset replace the outfit in place only when that outfit was itself made by Randomise,
//   Reset or New and not edited since. A hand-made outfit is kept; the roll goes into a new outfit.
// - Delete is a tombstone with an Undo.
import { create } from "zustand";
import {
  isReadOnly, makeId, OutfitLibrary, readRecord, uniqueName,
  type Draft, type ImportReceipt, type LibraryOptions, type LibrarySnapshot, type OutfitRecord, type SlotMap,
} from "../lib/outfit-library";
import { MemoryBackend, openOutfitStorage, requestPersistentStorage, type StorageEnvironment } from "../lib/outfit-storage";
import {
  libraryFileName, planImport, readLibraryFile, serializeLibraryFile, type ImportCounts, type ImportPlan, type LibraryFile,
} from "../lib/outfit-transfer";
import { keepMissing, labelsFor, resolveSavedSlots, sameBuild, type MissingPiece } from "../lib/saved-outfit-pieces";
import { readOutfitLink } from "../lib/share-url";
import { POSE_KEYS } from "../lib/share-pose";
import { LIGHTING_PARAM } from "../lib/share-lighting";
import { builderHashMode, builderHashParams, builderPath } from "../lib/site-mode";
import type { Slot } from "../lib/slots";
import { BODY_TYPE_PARAM, DEFAULT_BODY_TYPE } from "../lib/body-type";
import { DEFAULT_ARCHETYPE } from "../lib/archetype";
import {
  VIEW_CAP, VIEW_PARAM, hasDeletedView, liveViews, viewsWritable, withViewAdded, withViewDeleted, withViewRenamed, withViewRestored,
  type CameraView,
} from "../lib/camera-view";
import { PLAYER_NUMBER_PARAM, samePlayerNumber, storedPlayerNumber } from "../lib/player-number";
import { getBrowseItem } from "../lib/browse-catalog";
import { getItemById } from "../lib/catalog";
import { startingOutfit, useBuildStore, type Displaced } from "./useBuildStore";

export interface Toast {
  id: number;
  message: string;
  /** "roll" toasts (Randomise, Reset, an equip that took pieces off) expire on the next edit: undoing then would also
   *  undo that edit. */
  kind: "roll" | "info";
  undo?: () => void;
}

interface SavedOutfitsState {
  library: LibrarySnapshot | null;
  /** Pieces of the outfit on screen that are saved but cannot be shown with today's catalogue. */
  missing: MissingPiece[];
  toast: Toast | null;
  /** The last import in this tab, while it can still be undone (what it did, in words). */
  lastImport?: { message: string } | null;
}

export const useSavedOutfits = create<SavedOutfitsState>(() => ({ library: null, missing: [], toast: null, lastImport: null }));

let library: OutfitLibrary | undefined;
/** Set while this module changes the build or the library itself, so neither is mistaken for a hand edit. */
let applying = false;
let ownChange = false;
/** The record content last put on screen (by identity): a different object means another tab changed it. */
let appliedSlots: SlotMap | undefined;
let urlCleaner: (() => void) | undefined;
let confirmLeave = (message: string) => { try { return window.confirm(message); } catch { return true; } };
let toastSeq = 0;
let teardown: (() => void)[] = [];
/** The last import's Undo: what it changed, and the blank outfit made only because it deleted every outfit here. */
let lastImport: { receipt: ImportReceipt; replacement?: string } | undefined;

// ------------------------------------------------------------------ start / stop

export interface StartOptions {
  env?: StorageEnvironment;
  /** Test seams: clock, scheduler, ids, or a ready backend. */
  library?: Partial<LibraryOptions>;
  confirm?: (message: string) => boolean;
}

/** Opens storage and loads saved outfits. Never rejects: with no usable storage, saving is off. */
export async function startSavedOutfits(options: StartOptions = {}): Promise<void> {
  stopSavedOutfits();
  if (options.confirm) confirmLeave = options.confirm;
  try {
    const storage = options.library?.backend ? {} : await openOutfitStorage(options.env);
    library = await OutfitLibrary.open({ ...storage, ...options.library } as LibraryOptions);
  } catch (error) {
    console.error("[saved outfits] could not start; saving is off", error);
    library = await OutfitLibrary.open({ backend: new MemoryBackend(false) });
  }
  const lib = library;
  teardown.push(lib.subscribe(onLibraryChange));
  teardown.push(useBuildStore.subscribe((state, previous) => {
    if (!applying && (state.build !== previous.build || state.bodyType !== previous.bodyType
      || state.playerNumber !== previous.playerNumber || state.archetype !== previous.archetype))
      onHandEdit(state.displaced !== previous.displaced ? state.displaced : null);
  }));
  teardown.push(() => lib.close());
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    // Write before the page can be frozen or closed, and catch up on other tabs when it comes back.
    const visibility = () => { if (document.visibilityState === "hidden") void lib.flush(); else void lib.refresh(); };
    const hide = () => void lib.flush();
    const show = (event: PageTransitionEvent) => { if (event.persisted) void lib.refresh(); };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", show);
    teardown.push(() => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", show);
    });
  }
  useSavedOutfits.setState({ library: lib.snapshot(), missing: [], toast: null });
}

/** Tests: drop the library without writing anything (a killed tab), and forget module state. */
export function stopSavedOutfits() {
  for (const stop of teardown.splice(0)) stop();
  library = undefined;
  appliedSlots = undefined;
  urlCleaner = undefined;
  lastImport = undefined;
  useSavedOutfits.setState({ library: null, missing: [], toast: null, lastImport: null });
}

/** Tests and page hide: write pending changes now. */
export function flushSavedOutfits(): Promise<void> {
  return library?.flush() ?? Promise.resolve();
}

/** The builder registers its router so removing a link from the address bar goes through it. */
export function setUrlCleaner(cleaner: (() => void) | undefined) {
  urlCleaner = cleaner;
}

// ------------------------------------------------------------------ internals

function own<T>(change: () => T): T {
  const outer = ownChange;
  ownChange = true;
  try { return change(); } finally { ownChange = outer; }
}

// An outfit's stored body type, as the build store holds it: absent (saved before body types) is Masculine.
const storedBodyType = (bodyType: string | undefined) => bodyType || DEFAULT_BODY_TYPE;
// Likewise its archetype: absent (saved before archetypes, 22 Nov 2026) is Medium.
const storedArchetype = (archetype: string | undefined) => archetype || DEFAULT_ARCHETYPE;

function show(slots: SlotMap, labels: Record<string, string> | undefined, bodyType: string | undefined,
  playerNumber: number | undefined, archetype: string | undefined) {
  const resolved = resolveSavedSlots(slots, labels);
  const state = useBuildStore.getState();
  const nextBodyType = storedBodyType(bodyType);
  const nextArchetype = storedArchetype(archetype);
  // Absent (saved before player numbers) is null: each piece prints its own number, as the site always showed.
  const nextNumber = storedPlayerNumber(playerNumber);
  if (!sameBuild(state.build, resolved.build) || state.bodyType !== nextBodyType || state.playerNumber !== nextNumber
    || state.archetype !== nextArchetype) {
    applying = true;
    try { state.load(resolved.build, nextBodyType, nextNumber, nextArchetype); } finally { applying = false; }
  }
  useSavedOutfits.setState({ missing: resolved.missing });
}

function showRecord(record: OutfitRecord) {
  appliedSlots = record.slots;
  show(record.slots, record.labels, record.bodyType, record.playerNumber, record.archetype);
}

function showDraft(draft: Draft) {
  appliedSlots = undefined;
  show(draft.slots, draft.labels, draft.bodyType, draft.playerNumber, draft.archetype);
}

function publish() {
  if (library) useSavedOutfits.setState({ library: library.snapshot() });
}

function onLibraryChange() {
  const lib = library;
  if (!lib) return;
  const current = lib.getCurrent();
  if (current?.kind === "record" && !ownChange) {
    const record = lib.get(current.id);
    if (!record || record.deletedAt !== undefined) {
      // Deleted in another tab while shown here (with no unsaved changes here, or it would have forked).
      const next = lib.mostRecent() ?? createStarting(lib).id;
      own(() => lib.select(next));
      showRecord(lib.get(next)!);
      toast(`“${record?.name ?? "This outfit"}” was deleted in another tab.`, "info");
    } else if (record.slots !== appliedSlots) {
      showRecord(record); // another tab's change, or our version moved to a fork
    }
  }
  publish();
}

function onHandEdit(displaced: Displaced | null = null) {
  const lib = library;
  if (!lib) return;
  const { build, bodyType, playerNumber, archetype } = useBuildStore.getState();
  const number = playerNumber ?? undefined; // a record or draft field: absent for each piece's own
  const missingBefore = useSavedOutfits.getState().missing;
  const { slots, missing } = keepMissing(build, missingBefore);
  const current = lib.getCurrent();
  if (useSavedOutfits.getState().toast?.kind === "roll") useSavedOutfits.setState({ toast: null });
  if (current?.kind === "record") {
    const record = lib.get(current.id)!;
    own(() => lib.setContent(record.id, slots, labelsFor(slots, record.labels), false, bodyType, playerNumber, archetype));
    appliedSlots = lib.get(record.id)!.slots;
  } else if (current?.kind === "draft") {
    promoteDraft({ ...current.draft, slots, labels: labelsFor(slots, current.draft.labels), generated: false, bodyType,
      playerNumber: number, archetype }, true);
  } else {
    // Nothing on screen was chosen yet (should not happen after openFromUrl): keep the edit anyway.
    promoteDraft({ name: "Outfit", slots, labels: labelsFor(slots), bodyType, playerNumber: number, archetype, reason: "cap" }, true);
  }
  useSavedOutfits.setState({ missing });
  publish();
  if (displaced) announceDisplaced(displaced, missingBefore);
}

/**
 * Name the pieces an equip took off because they cannot be worn with the new one, with Undo. The edit is already saved
 * (the outfit no longer holds them), so this is what keeps a hand edit from losing a piece unannounced. Undo puts the
 * build and the unshown pieces back as they were and saves that, but only while that equip is still what is on screen.
 */
function announceDisplaced(displaced: Displaced, missing: MissingPiece[]) {
  const name = (id: string) => `“${getBrowseItem(id)?.name ?? getItemById(id)?.name ?? id}”`; // the name the picker shows
  const names = displaced.removed.map((piece) => name(piece.id));
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  const after = useBuildStore.getState().build;
  toast(`Removed ${list}: ${names.length > 1 ? "they" : "it"} can’t be worn with ${name(displaced.by)}.`, "roll", () => {
    useSavedOutfits.setState({ toast: null });
    if (useBuildStore.getState().build !== after) return; // something changed since: undoing would undo that too
    useSavedOutfits.setState({ missing });
    useBuildStore.getState().load(displaced.before); // a hand edit like any other: saved by onHandEdit
  });
}

const nextName = (lib: OutfitLibrary, stem: string) => uniqueName(stem, lib.liveNames(), { numberFirst: true });

// New, Reset, Randomise and the first outfit keep the body type on screen: it is the user's choice, not the roll's.
const currentBodyType = () => useBuildStore.getState().bodyType;
// The player number too (absent from the record when each piece prints its own).
const currentPlayerNumber = () => useBuildStore.getState().playerNumber ?? undefined;
// And the archetype: a roll dresses the contestant on screen, it does not change their class.
const currentArchetype = () => useBuildStore.getState().archetype;

function createStarting(lib: OutfitLibrary): OutfitRecord {
  const slots = startingOutfit() as SlotMap;
  // Uncapped only in effect: called when there are no live outfits at all.
  return own(() => lib.create({ name: nextName(lib, "Outfit"), slots, labels: labelsFor(slots), generated: true,
    bodyType: currentBodyType(), playerNumber: currentPlayerNumber(), archetype: currentArchetype() }))!;
}

/** The draft becomes a saved outfit. At the cap it stays a draft (and says so). */
function promoteDraft(draft: Draft, edited: boolean): boolean {
  const lib = library!;
  const record = own(() => lib.create({ name: uniqueName(draft.name, lib.liveNames()), slots: draft.slots,
    labels: draft.labels, generated: draft.generated, bodyType: draft.bodyType, playerNumber: draft.playerNumber,
    cameraViews: draft.cameraViews, archetype: draft.archetype }));
  if (record) {
    own(() => lib.select(record.id));
    appliedSlots = record.slots;
    cleanUrl();
    return true;
  }
  own(() => lib.setDraft({ ...draft, reason: "cap", edited: !!draft.edited || edited }));
  return false;
}

function leavingDraft(): boolean {
  const current = library?.getCurrent();
  if (current?.kind !== "draft") return true;
  if (current.draft.edited && !confirmLeave(`“${current.draft.name}” is not saved (you have ${library!.cap} saved outfits). Leave it anyway?`))
    return false;
  cleanUrl();
  return true;
}

/** Remove the share link from the address bar once it has done its job, so a reload shows the saved outfit. A link's
 *  pose (share-pose.ts), camera view (camera-view.ts) and lighting (share-lighting.ts) go with it: the builder read them
 *  before this could run. */
function cleanUrl() {
  if (typeof window === "undefined") return;
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ["outfit", "o", "look", BODY_TYPE_PARAM, PLAYER_NUMBER_PARAM, VIEW_PARAM, LIGHTING_PARAM, ...POSE_KEYS])
      if (url.searchParams.has(key)) { url.searchParams.delete(key); changed = true; }
    if (changed) window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    // Either builder route (lib/site-mode.ts): tidying a link away never leaves Chinals mode.
    const hashLink = builderHashParams(url.hash)?.has("o") ?? false;
    if (!hashLink) return;
    if (urlCleaner) urlCleaner();
    else window.history.replaceState(window.history.state, "", url.pathname + url.search + "#" + builderPath(builderHashMode(url.hash) ?? "global"));
  } catch (error) {
    console.warn("[saved outfits] could not tidy the address bar", error);
  }
}

function toast(message: string, kind: Toast["kind"], undo?: () => void) {
  useSavedOutfits.setState({ toast: { id: ++toastSeq, message, kind, undo } });
}

function ensureCurrent(createIfEmpty: boolean) {
  const lib = library;
  if (!lib || lib.getCurrent()) return;
  const id = lib.bootCurrentId();
  if (id) {
    own(() => lib.select(id));
    showRecord(lib.get(id)!);
  } else if (createIfEmpty) {
    const record = createStarting(lib);
    own(() => lib.select(record.id));
    showRecord(record);
  }
  publish();
}

// ------------------------------------------------------------------ opening the page

/** `declined`: the viewer chose to keep an unsaved draft instead (the link's pose must not apply either). */
export interface LinkResult { omitted: boolean; error: boolean; declined?: boolean }

/**
 * Show what the address asks for. Idempotent (StrictMode runs effects twice; the router re-runs it after
 * the link is removed): a link already on screen, or no link at all, changes nothing.
 */
export function openFromUrl(href: string): LinkResult {
  let decoded;
  try {
    decoded = readOutfitLink(href);
  } catch (error) {
    console.warn("[outfit] ignoring invalid share code", error);
    ensureCurrent(true);
    return { omitted: false, error: true };
  }
  if (!decoded) {
    ensureCurrent(true);
    return { omitted: false, error: false };
  }
  // The link's own pieces, through the same corrections and clash rule as a saved outfit (resolveSavedSlots runs
  // migrateSlots and resolveEquipmentSlots itself). Resolving clashes before this (migrateOutfit) dropped the piece that
  // cannot be worn with another before it could be named: the draft lost it and the viewer was never told.
  const resolved = resolveSavedSlots(decoded.slots as SlotMap);
  // A link describes the exact look: without a body type it is Masculine, as every link made before body types was.
  const bodyType = storedBodyType(decoded.bodyType);
  // Likewise the player number: a link without one shows each piece's own number.
  const playerNumber = storedPlayerNumber(decoded.playerNumber);
  // And the archetype: a link without one is Medium, as every link made before archetypes was.
  const archetype = storedArchetype(decoded.archetype);
  const result = { omitted: resolved.missing.length > 0, error: false };
  const lib = library;
  if (!lib) {
    useBuildStore.getState().load(resolved.build, bodyType, playerNumber, archetype);
    return result;
  }
  const opened = openUnsaved(lib, decoded.presetName?.trim() || "Shared outfit", resolved.slots, resolved.build, bodyType,
    playerNumber, "link", "Open the link anyway?", archetype);
  return opened.kind === "declined" ? { ...result, declined: true } : result;
}

type Opened = { kind: "same" } | { kind: "declined" } | { kind: "record"; record: OutfitRecord } | { kind: "draft"; draft: Draft };

/**
 * Show an outfit that is not saved yet: a share link, or one of the game's own outfits. It becomes a draft beside the
 * saved outfits, so nothing saved changes until the user edits it or presses Save (which makes a NEW saved outfit).
 * An outfit already on screen changes nothing; a saved outfit with exactly these pieces is shown instead of a draft.
 * `slots` is what the draft keeps, `build` what it wears, `bodyType` the body it is worn on and `playerNumber` the number
 * its garments print (stored form: null for each piece's own): the look is the pieces, the body and the number together,
 * so the same pieces on another body or with another number are a different outfit. A link's address stays while its
 * draft is on screen (a reload shows it again); anything else removes a previous link from the address bar, after the
 * draft is in place, so the router's re-run finds the draft and leaves it alone.
 */
function openUnsaved(lib: OutfitLibrary, name: string, slots: SlotMap, build: Partial<Record<Slot, string>>,
  bodyType: string, playerNumber: number | null, reason: "link" | "preset", ask: string, archetype: string): Opened {
  ensureCurrent(false);
  const current = lib.getCurrent();
  const state = useBuildStore.getState();
  if (current && sameBuild(state.build, build) && state.bodyType === bodyType && state.playerNumber === playerNumber
    && state.archetype === archetype) {
    if (current.kind === "record" && reason === "link") cleanUrl(); // already this saved outfit (also the Roadmap round trip)
    return { kind: "same" };
  }
  if (current?.kind === "draft" && current.draft.edited && !confirmLeave(
    `“${current.draft.name}” is not saved (you have ${lib.cap} saved outfits). ${ask}`)) return { kind: "declined" };
  const match = lib.live().find(record => sameBuild(resolveSavedSlots(record.slots, record.labels).build, build)
    && storedBodyType(record.bodyType) === bodyType && samePlayerNumber(record.playerNumber, playerNumber)
    && storedArchetype(record.archetype) === archetype);
  let opened: Opened;
  if (match) {
    own(() => lib.select(match.id));
    showRecord(match);
    cleanUrl();
    opened = { kind: "record", record: match };
  } else {
    const draft: Draft = { name, slots, labels: labelsFor(slots), bodyType, playerNumber: playerNumber ?? undefined,
      ...(archetype === DEFAULT_ARCHETYPE ? {} : { archetype }), reason };
    own(() => lib.setDraft(draft));
    showDraft(draft);
    if (reason !== "link") cleanUrl();
    opened = { kind: "draft", draft };
  }
  publish();
  return opened;
}

/**
 * Put on one of the game's own outfits (src/lib/preset-outfits.ts) as an unsaved draft. `slots` is the whole outfit, built
 * by presetSlots from the outfit on screen; it is resolved against today's catalogue once, and only what can be worn
 * goes into the draft. The body type and player number on screen stay: an outfit dresses the contestant, it does not
 * change their body, and in the game the number is a player setting, not part of an outfit.
 * Undo goes back to what was on screen, but only while the draft is still the one on screen.
 */
export function openPreset(name: string, slots: SlotMap): "same" | "declined" | "draft" | "record" {
  const resolved = resolveSavedSlots(slots);
  const lib = library;
  if (!lib) { useBuildStore.getState().load(resolved.build); return "draft"; } // load keeps the body type and number
  const previous = lib.getCurrent();
  const wearing = { ...resolved.build } as SlotMap;
  const opened = openUnsaved(lib, name, wearing, resolved.build, currentBodyType(), useBuildStore.getState().playerNumber,
    "preset", `Wear “${name}” anyway?`, currentArchetype());
  if (opened.kind === "record") toast(`Your saved outfit “${opened.record.name}” already has these pieces.`, "info");
  if (opened.kind !== "draft") return opened.kind;
  const draft = opened.draft;
  const atCap = lib.liveCount() >= lib.cap;
  toast(atCap ? `Wearing “${name}”, not saved: you have ${lib.cap} saved outfits.` : `Wearing “${name}”. Changing anything saves it.`, "roll", () => {
    const now = lib.getCurrent();
    if (now?.kind === "draft" && now.draft === draft) {
      if (previous?.kind === "record" && lib.get(previous.id)?.deletedAt === undefined) {
        own(() => lib.select(previous.id));
        showRecord(lib.get(previous.id)!);
      } else if (previous?.kind === "draft") {
        own(() => lib.setDraft(previous.draft));
        showDraft(previous.draft);
      }
    }
    useSavedOutfits.setState({ toast: null });
    publish();
  });
  return "draft";
}

// ------------------------------------------------------------------ actions

export function selectOutfit(id: string) {
  const lib = library;
  if (!lib) return;
  const current = lib.getCurrent();
  const record = lib.get(id);
  if (!record || record.deletedAt !== undefined || (current?.kind === "record" && current.id === id)) return;
  if (!leavingDraft()) return;
  own(() => lib.select(id));
  showRecord(record);
  if (useSavedOutfits.getState().toast?.kind === "roll") useSavedOutfits.setState({ toast: null });
  publish();
}

const capMessage = (lib: OutfitLibrary) => `You have ${lib.cap} saved outfits, the most this browser keeps. Delete one to make room.`;

export function newOutfit(): boolean {
  const lib = library;
  if (!lib) return false;
  if (lib.liveCount() >= lib.cap) { toast(capMessage(lib), "info"); return false; }
  if (!leavingDraft()) return false;
  const record = createStarting(lib);
  own(() => lib.select(record.id));
  showRecord(record);
  requestPersistentStorage();
  publish();
  return true;
}

export function duplicateOutfit(id: string): boolean {
  const lib = library;
  if (!lib) return false;
  if (lib.liveCount() >= lib.cap) { toast(capMessage(lib), "info"); return false; }
  if (!leavingDraft()) return false;
  const copy = own(() => lib.duplicate(id));
  if (!copy) return false;
  own(() => lib.select(copy.id));
  showRecord(copy);
  requestPersistentStorage();
  publish();
  return true;
}

export function renameOutfit(id: string, name: string) {
  if (!library) return;
  own(() => library!.rename(id, name));
  requestPersistentStorage();
  publish();
}

/** Save the draft on screen as an outfit of its own. */
export function saveDraft(): boolean {
  const lib = library;
  const current = lib?.getCurrent();
  if (!lib || current?.kind !== "draft") return false;
  if (!promoteDraft(current.draft, false)) { toast(capMessage(lib), "info"); publish(); return false; }
  requestPersistentStorage();
  publish();
  return true;
}

export function deleteOutfit(id: string) {
  const lib = library;
  const record = lib?.get(id);
  if (!lib || !record || record.deletedAt !== undefined) return;
  const current = lib.getCurrent();
  const wasCurrent = current?.kind === "record" && current.id === id;
  own(() => lib.remove(id));
  let replacement: OutfitRecord | undefined;
  if (wasCurrent) {
    let next = lib.mostRecent(id);
    if (!next) { replacement = createStarting(lib); next = replacement.id; }
    const nextId = next;
    own(() => lib.select(nextId));
    showRecord(lib.get(nextId)!);
  }
  toast(`Deleted “${record.name}”`, "info", () => {
    if (!own(() => lib.undelete(id))) { toast(capMessage(lib), "info"); return; }
    if (wasCurrent) {
      own(() => lib.select(id));
      showRecord(lib.get(id)!);
      // The blank outfit made only because nothing was left goes again, if it was never touched.
      if (replacement && lib.get(replacement.id)?.rev === 1) own(() => lib.remove(replacement!.id));
    }
    useSavedOutfits.setState({ toast: null });
    publish();
  });
  publish();
}

/** Stop keeping the saved pieces that cannot be shown. Undoable. */
export function forgetMissing() {
  const lib = library;
  const current = lib?.getCurrent();
  if (!lib || current?.kind !== "record") return;
  const record = lib.get(current.id)!;
  const before = { slots: record.slots, labels: record.labels, generated: !!record.generated };
  const slots = keepMissing(useBuildStore.getState().build, []).slots;
  own(() => lib.setContent(record.id, slots, labelsFor(slots, record.labels), before.generated));
  showRecord(lib.get(record.id)!);
  toast("Removed the missing pieces from this outfit", "info", () => {
    own(() => lib.setContent(record.id, before.slots, before.labels, before.generated));
    showRecord(lib.get(record.id)!);
    useSavedOutfits.setState({ toast: null });
    publish();
  });
  publish();
}

export function randomiseOutfit(build: Partial<Record<Slot, string>>) {
  replaceWithGenerated(build, "Random", "Randomised");
}

export function resetOutfit() {
  replaceWithGenerated(startingOutfit(), "Outfit", "Back to the starting outfit");
}

/** Randomise and Reset: in place only over an outfit that is itself an untouched roll. */
function replaceWithGenerated(build: Partial<Record<Slot, string>>, stem: string, verb: string) {
  const lib = library;
  const slots = { ...build } as SlotMap;
  if (!lib) { useBuildStore.getState().load(build); return; }
  const labels = labelsFor(slots);
  const current = lib.getCurrent();
  const record = current?.kind === "record" ? lib.get(current.id) : undefined;
  if (record?.generated && !isReadOnly(record)) {
    const before = { slots: record.slots, labels: record.labels };
    own(() => lib.setContent(record.id, slots, labels, true));
    showRecord(lib.get(record.id)!);
    toast(verb, "roll", () => {
      own(() => lib.setContent(record.id, before.slots, before.labels, true));
      showRecord(lib.get(record.id)!);
      useSavedOutfits.setState({ toast: null });
      publish();
    });
    publish();
    return;
  }
  if (current?.kind === "draft" && current.draft.edited
    && !confirmLeave(`“${current.draft.name}” is not saved (you have ${lib.cap} saved outfits). Replace it anyway?`)) return;

  const goBack = () => {
    if (current?.kind === "record" && lib.get(current.id)?.deletedAt === undefined) {
      own(() => lib.select(current.id));
      showRecord(lib.get(current.id)!);
    } else if (current?.kind === "draft") {
      own(() => lib.setDraft(current.draft));
      showDraft(current.draft);
    }
  };
  const created = own(() => lib.create({ name: nextName(lib, stem), slots, labels, generated: true,
    bodyType: currentBodyType(), playerNumber: currentPlayerNumber(), archetype: currentArchetype() }));
  if (created) {
    if (current?.kind === "draft") cleanUrl();
    own(() => lib.select(created.id));
    showRecord(created);
    toast(record ? `${verb} as “${created.name}”. “${record.name}” is kept.` : `${verb} as “${created.name}”.`, "roll", () => {
      own(() => lib.remove(created.id));
      goBack();
      useSavedOutfits.setState({ toast: null });
      publish();
    });
  } else {
    // At the cap: show it unsaved. The outfit you had stays exactly as it was.
    const draft: Draft = { name: stem === "Random" ? "Random outfit" : "New outfit", slots, labels, generated: true,
      bodyType: currentBodyType(), playerNumber: currentPlayerNumber(), archetype: currentArchetype(), reason: "cap" };
    own(() => lib.setDraft(draft));
    showDraft(draft);
    toast(`${verb}, not saved: you have ${lib.cap} saved outfits.`, "roll", () => {
      goBack();
      useSavedOutfits.setState({ toast: null });
      publish();
    });
  }
  publish();
}

// ------------------------------------------------------------------ camera views
//
// Views are saved with the outfit on screen (lib/camera-view.ts keeps the list's rules). Each change is an edit of that
// outfit, written as it happens like any other. On an unsaved draft the first saved view makes it a saved outfit, as
// a hand edit does; at the cap it stays on the draft (kept for this visit, and leaving asks first).

export type ViewChange = { ok: true; name: string } | { ok: false; message: string };

interface ViewsTarget {
  list: unknown;
  change(next: unknown[]): void;
  /** The same outfit's views later (for Undo), or null once that outfit is gone or no longer this draft. */
  again(): ViewsTarget | null;
}

/** A saved outfit's stored views, for changing them; on screen or not (Undo after switching outfits). */
function recordViews(lib: OutfitLibrary, id: string): ViewsTarget | null {
  const record = lib.get(id);
  if (!record || record.deletedAt !== undefined) return null;
  return { list: record.cameraViews, change: next => own(() => lib.setCameraViews(id, next)),
    again: () => library === lib ? recordViews(lib, id) : null };
}

/** The outfit on screen's stored views, for changing them. */
function viewsOnScreen(): ViewsTarget | null {
  const lib = library;
  const current = lib?.getCurrent();
  if (!lib || !current) return null;
  if (current.kind === "record") return recordViews(lib, current.id);
  const draft = current.draft;
  return {
    list: draft.cameraViews,
    // Views only stay on a draft at the cap; Undo works while a draft is still on screen (the view's id checks it).
    again: () => library === lib && lib.getCurrent()?.kind === "draft" ? viewsOnScreen() : null,
    change: next => {
      if (!promoteDraft({ ...draft, cameraViews: next, generated: false }, true))
        toast(`The view is kept for this visit only: you have ${lib.cap} saved outfits. Delete one to save this outfit.`, "info");
      requestPersistentStorage();
    },
  };
}

const viewsUnavailable: ViewChange = { ok: false, message: "Saving views needs an outfit on screen." };
const viewsNewer: ViewChange = { ok: false, message: "This outfit's views were saved by a newer version of the site." };

/** Save the camera's current view with the outfit on screen. */
export function saveCameraView(view: CameraView, now = Date.now()): ViewChange {
  const target = viewsOnScreen();
  if (!target) return viewsUnavailable;
  if (!viewsWritable(target.list)) return viewsNewer;
  const next = withViewAdded(target.list, view, { id: makeId(), now });
  if (!next) return { ok: false, message: `An outfit keeps ${VIEW_CAP} views at most. Delete one to make room.` };
  target.change(next);
  publish();
  return { ok: true, name: liveViews(next).at(-1)!.name };
}

export function renameCameraView(id: string, name: string, now = Date.now()) {
  const target = viewsOnScreen();
  if (!target || !viewsWritable(target.list)) return;
  const next = withViewRenamed(target.list, id, name, now);
  if (JSON.stringify(next) === JSON.stringify(target.list ?? [])) return;
  target.change(next);
  publish();
}

/** Delete a view of the outfit on screen. Returns its Undo (null when nothing was deleted). */
export function deleteCameraView(id: string, now = Date.now()): (() => ViewChange) | null {
  const target = viewsOnScreen();
  if (!target || !viewsWritable(target.list) || !liveViews(target.list).some(v => v.id === id)) return null;
  const name = liveViews(target.list).find(v => v.id === id)!.name;
  target.change(withViewDeleted(target.list, id, now));
  publish();
  return () => {
    const again = target.again();
    if (!again || !viewsWritable(again.list) || !hasDeletedView(again.list, id))
      return { ok: false, message: "That view's outfit is no longer here." };
    const restored = withViewRestored(again.list, id, Date.now());
    if (!restored) return { ok: false, message: `An outfit keeps ${VIEW_CAP} views at most. Delete one to make room.` };
    again.change(restored);
    publish();
    return { ok: true, name };
  };
}

// ------------------------------------------------------------------ export and import (lib/outfit-transfer.ts)
//
// A file carries saved outfits between browsers: on an iPhone a home-screen web app keeps its own storage, apart from
// Safari's. Export writes nothing. Import shows what it will do first, merges outfit by outfit through the library's
// journal and write queue, never evicts, and has one Undo for the whole import.

/** The site build that writes a file: the deployed commit, or "dev". */
const BUILD = (import.meta.env?.VITE_BUILD ?? "").trim().slice(0, 7) || "dev";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface ExportedLibrary {
  text: string;
  fileName: string;
  /** Live outfits in the file, and deletions it carries. */
  outfits: number;
  deleted: number;
  /** Storage could not be read, so the file holds this page's copies. */
  fromMemory: boolean;
}

/** What an export saved, in words. Deleted outfits travel in the file too (with their content), so another browser
 *  cannot bring them back from an older copy: the message says so rather than leaving them unmentioned. */
export function exportMessage(result: Pick<ExportedLibrary, "outfits" | "deleted" | "fileName" | "fromMemory">): string {
  const deleted = result.deleted
    ? ` and ${plural(result.deleted, "deleted one", "deleted ones")} (kept so ${result.deleted === 1 ? "it stays" : "they stay"} deleted)`
    : "";
  const memory = result.fromMemory ? " This page’s copies were used: the browser’s storage couldn’t be read." : "";
  return `Saved ${plural(result.outfits, "outfit")}${deleted} to ${result.fileName}.${memory}`;
}

/** Every saved outfit, as the text of a file to save. Changes nothing. Null before saved outfits have started. */
export async function exportSavedOutfits(now = Date.now()): Promise<ExportedLibrary | null> {
  const lib = library;
  if (!lib) return null;
  const { records, fromMemory } = await lib.exportRecords();
  let outfits = 0, deleted = 0;
  for (const raw of records) {
    const record = readRecord(raw);
    if (record?.deletedAt === undefined) outfits++; else deleted++;
  }
  return { text: serializeLibraryFile(records, { build: BUILD, now }), fileName: libraryFileName(now), outfits, deleted, fromMemory };
}

export type ImportPreview =
  | { ok: true; plan: ImportPlan; file: LibraryFile; fileName: string }
  | { ok: false; message: string };

/** Read a file and say what importing it would do. Writes nothing; a faulty file is refused whole. */
export function previewImport(text: string, fileName = "this file"): ImportPreview {
  const lib = library;
  if (!lib) return { ok: false, message: "Saved outfits aren’t ready yet. Try again in a moment." };
  const read = readLibraryFile(text);
  if (!read.ok) return { ok: false, message: read.message };
  return { ok: true, plan: planImport(lib.allRecords(), read.file, lib.cap), file: read.file, fileName };
}

/** The same file planned again with the "bring back" choice ticked or not (outfits deleted here that the file changed,
 *  with nothing to prove which came first). Unticked, they stay deleted. */
export function replanImport(preview: Extract<ImportPreview, { ok: true }>, bringBack: boolean): Extract<ImportPreview, { ok: true }> {
  const lib = library;
  if (!lib) return preview;
  return { ...preview, plan: planImport(lib.allRecords(), preview.file, lib.cap, { bringBack }) };
}

/** Why an import cannot go ahead as planned, in words; undefined when it can. */
export function importBlocker(plan: ImportPlan): string | undefined {
  if (!plan.overCap) return undefined;
  return `This would make ${plan.liveAfter} saved outfits, and this browser keeps ${plan.cap}. `
    + `Delete ${plural(plan.liveAfter - plan.cap, "outfit")}, then import again.`;
}

/** What an import did (or will do), in words. */
export function importSummary(counts: ImportCounts): string {
  const parts = [
    counts.added && `${counts.added} new`,
    counts.updated && `${counts.updated} updated`,
    counts.restored && `${counts.restored} back`,
    counts.deleted && `${counts.deleted} deleted`,
    counts.copies && `${plural(counts.copies, "copy", "copies")} kept beside yours`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "nothing new";
}

export type ImportOutcome =
  | { kind: "done"; message: string }
  /** Something changed since the preview: here is a fresh one to confirm instead. Nothing was imported. */
  | { kind: "stale"; preview: Extract<ImportPreview, { ok: true }> }
  | { kind: "refused"; message: string };

/** Import what the preview showed, with one Undo for all of it. */
export function confirmImport(preview: Extract<ImportPreview, { ok: true }>): ImportOutcome {
  const lib = library;
  if (!lib) return { kind: "refused", message: "Saved outfits aren’t ready yet. Try again in a moment." };
  const { plan } = preview;
  const blocker = importBlocker(plan);
  if (blocker) return { kind: "refused", message: blocker };
  if (!plan.changes) return { kind: "done", message: plan.names.bringBack.length ? "Nothing was imported: the outfits deleted here stay deleted." : "Nothing to import: everything in this file is already here, or newer here." };
  const receipt = own(() => lib.applyImport(plan.actions, plan.liveBefore));
  if (receipt === "stale")
    return { kind: "stale", preview: replanImport(preview, plan.bringBack) };
  const replacement = showAfterImport(lib);
  const entry = { receipt, replacement };
  lastImport = entry;
  requestPersistentStorage();
  const message = plan.visible ? `Imported: ${importSummary(plan.counts)}.` : "Imported. Nothing you can see changed.";
  useSavedOutfits.setState({ lastImport: { message } });
  toast(message, "info", () => { if (lastImport === entry) undoImport(); });
  publish();
  return { kind: "done", message };
}

/** Undo the last import in this tab: every outfit it changed goes back, except any changed again since. */
export function undoImport(): string | null {
  const lib = library;
  const entry = lastImport;
  if (!lib || !entry) return null;
  lastImport = undefined;
  const report = own(() => lib.undoImport(entry.receipt));
  // The blank outfit made only because the import deleted every outfit goes again, if it was never touched.
  if (entry.replacement && lib.get(entry.replacement)?.rev === 1 && lib.liveCount() > 1) own(() => lib.remove(entry.replacement!));
  showAfterImport(lib);
  const message = report.changedSince
    ? `Import undone, except ${plural(report.changedSince, "outfit")} changed since, kept as you left them.`
    : "Import undone.";
  useSavedOutfits.setState({ lastImport: null });
  toast(message, "info");
  publish();
  return message;
}

/** After an import or its undo: show the outfit on screen as it now is, or another one if it was deleted. Returns the
 *  id of a blank outfit made because none was left. */
function showAfterImport(lib: OutfitLibrary): string | undefined {
  const current = lib.getCurrent();
  if (current?.kind !== "record") return undefined;
  const record = lib.get(current.id);
  if (record && record.deletedAt === undefined) { showRecord(record); return undefined; }
  let replacement: string | undefined;
  let next = lib.mostRecent();
  if (!next) { next = createStarting(lib).id; replacement = next; }
  const nextId = next;
  own(() => lib.select(nextId));
  showRecord(lib.get(nextId)!);
  return replacement;
}

export function dismissToast() {
  useSavedOutfits.setState({ toast: null });
}

export function dismissNotice() {
  library?.dismissNotice();
}
