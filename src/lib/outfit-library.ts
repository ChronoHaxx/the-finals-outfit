// Saved outfits: several named outfits kept in this browser, written as you go.
//
// This module is the storage-independent core. It never touches the catalogue or React, so its loss
// paths are testable in Node: src/lib/outfit-storage.ts supplies the browser backends (IndexedDB,
// localStorage, memory) and src/store/useSavedOutfits.ts connects it to the build store.
//
// Rules it enforces (the project's "never lose the user's work" rules):
// - Every outfit is its own record with an id, createdAt, updatedAt and a write counter (`rev`), so a
//   later sync can merge outfit by outfit. Deleting writes a tombstone (`deletedAt`), never removes.
// - A write is a read-modify-write of ONE record: fields this version does not know are kept from the
//   stored copy. A record written by a newer schema is never overwritten; edits to it fork a copy.
// - Edits land in memory first, then in a synchronous journal (one localStorage key per outfit), then
//   in the backend after a short debounce. A tab killed mid-session is replayed from the journal on
//   the next visit, so it costs nothing that the journal could hold.
// - Another tab's write is never overwritten: if the stored copy moved on since this tab read it, this
//   tab's version is saved as a new outfit instead ("Name (2)").
// - The number of live outfits is capped; creating past the cap is refused, never an eviction.
// - Each record remembers which earlier revisions it descends from (`lineage`), so a file exported from another
//   browser (lib/outfit-transfer.ts) can be merged outfit by outfit: a newer copy here is never replaced by an
//   older one from the file, and when both changed, both are kept.

import { samePlayerNumber, storedPlayerNumber } from "./player-number";

export const SCHEMA_VERSION = 1;
export const OUTFIT_CAP = 100;
export const NAME_MAX = 40;
/** Writers kept in a record's lineage; past it the oldest go (a merge then keeps both copies instead of choosing). */
export const LINEAGE_MAX = 24;
const DEBOUNCE_MS = 300;

export type SlotMap = Record<string, string>;

export interface OutfitRecord {
  v: number;
  id: string;
  /** Write counter. Conflicts are detected by comparing it with the counter this tab last read. */
  rev: number;
  /** The tab session that made this revision; lets a tab recognise its own journal replayed elsewhere. */
  writer?: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Slot name -> item id, exactly as the user left it. May hold ids the catalogue no longer has. */
  slots: SlotMap;
  /** Item id -> item name when saved, so a piece that later leaves the catalogue can still be named. */
  labels?: Record<string, string>;
  /** Made by Randomise, Reset or New and not edited by hand since: not work worth protecting. */
  generated?: boolean;
  deletedAt?: number;
  /** The outfit's body type id (src/lib/body-type.ts), kept exactly as written, including a value from a newer site.
   *  Absent (every outfit saved before 12 Nov 2026) means Masculine. Added without a schema bump: older tabs keep
   *  it as an unknown field. */
  bodyType?: string;
  /** Camera views saved with the outfit (src/lib/camera-view.ts), kept exactly as written: entries this version cannot
   *  read stay untouched, deletions are tombstones. Normally a list; any other value (some newer format) is kept and
   *  never rewritten. Absent before 21 Nov 2026. Added without a schema bump: older tabs keep it as an unknown field. */
  cameraViews?: unknown;
  /** The outfit's player number (src/lib/player-number.ts), kept exactly as written, including a value from a newer
   *  site. Absent (every outfit saved before 21 Nov 2026) means each piece prints its own number. Added without a
   *  schema bump, like bodyType. */
  playerNumber?: number;
  /** The outfit's archetype (src/lib/archetype.ts: light, medium, heavy), kept exactly as written, including a value
   *  from a newer site. Absent (every outfit saved before 22 Nov 2026) means Medium. Added without a schema bump, like
   *  bodyType: older tabs keep it as an unknown field. */
  archetype?: string;
  /** Earlier revisions this one descends from: one entry per tab session that wrote it, holding that session's last
   *  revision (src/lib/outfit-transfer.ts reads it to merge an exported file). A session's own revisions follow one
   *  another, so its latest stands for all of them. Added 4 Dec 2026 without a schema bump: older tabs keep it as an
   *  unknown field, and a revision they write is simply not listed (a merge then keeps both copies). Any value that is
   *  not such a list (some newer format) is kept and never rewritten. */
  lineage?: unknown;
  /** On a copy made by an import because both browsers changed the outfit: the file's revision it holds, so importing
   *  the same file again does not copy it twice. */
  importedFrom?: { id: string; rev: number; writer?: string };
  /** Set by an import's Undo on the revision it writes: the import's revision it undid (`added`: the import had added the
   *  outfit). Importing that file again then brings it in again instead of reading the Undo as newer work. `at`: the
   *  Undo's own revision. The mark counts only while the record is still at exactly that one, so any later change ends it,
   *  also one by an older tab or site that does not know the field. `back`: the revision the Undo went back to. */
  undoneImport?: Revision & { added?: boolean; at?: Revision; back?: Revision };
  [field: string]: unknown;
}

const KNOWN_FIELDS = ["v", "id", "rev", "writer", "name", "createdAt", "updatedAt", "slots", "labels",
  "generated", "deletedAt", "bodyType", "playerNumber", "cameraViews", "archetype", "lineage", "importedFrom",
  "undoneImport"] as const;

/** The import revision an Undo undid on this record, while the Undo's revision is still the latest. */
export function undoneImportOf(record: OutfitRecord): (Revision & { added?: boolean; back?: Revision }) | undefined {
  const undone = record.undoneImport;
  return isObject(undone) && isRevision(undone) && isRevision(undone.at) && undone.at.rev === record.rev
    && undone.at.writer === record.writer ? undone : undefined;
}
const KNOWN = new Set<string>(KNOWN_FIELDS);

/** One revision of one record: its write counter and the tab session that wrote it. `undone`, in a lineage: this record
 *  has seen that revision and an import's Undo took it out again, so its work is not in here. */
export interface Revision { rev: number; writer: string; undone?: true }

const isRevision = (value: unknown): value is Revision => isObject(value) && typeof value.writer === "string"
  && !!value.writer && typeof value.rev === "number" && Number.isFinite(value.rev);

/** The record's own revision, or undefined for a record with no writer (nothing can be proved about it). */
export const revisionOf = (record: Pick<OutfitRecord, "rev" | "writer">): Revision | undefined =>
  record.writer ? { rev: record.rev, writer: record.writer } : undefined;

/** The lineage entries this version can read; an unreadable lineage reads as none (nothing proved, never a guess). */
export function readLineage(value: unknown): Revision[] {
  return Array.isArray(value) && value.every(isRevision) ? value : [];
}

/** `lineage` with `ancestors` added: one entry per writer at its latest revision, and one for a later revision of it that
 *  was undone, the most recent last, at most LINEAGE_MAX. Undefined when `lineage` is something this version cannot
 *  read: it is then left exactly as it is. */
export function withAncestors(lineage: unknown, ...ancestors: (Revision | undefined)[]): Revision[] | undefined {
  if (lineage !== undefined && !(Array.isArray(lineage) && lineage.every(isRevision))) return undefined;
  const latest = new Map<string, number>(), undone = new Map<string, number>();
  for (const entry of [...(lineage as Revision[] | undefined ?? []), ...ancestors]) {
    if (!entry) continue;
    const seen = entry.undone ? undone : latest, rev = Math.max(entry.rev, seen.get(entry.writer) ?? -Infinity);
    seen.delete(entry.writer); // re-inserted last: the most recent writer goes to the end
    seen.set(entry.writer, rev);
  }
  const out = [...undone].filter(([writer, rev]) => rev > (latest.get(writer) ?? -Infinity));
  return [...out.map(([writer, rev]) => ({ rev, writer, undone: true as const })),
    ...[...latest].map(([writer, rev]) => ({ rev, writer }))].slice(-LINEAGE_MAX);
}

/** True when the work of `revision` is in `record`: its own revision, or an earlier one that was not undone. */
export function contains(record: Pick<OutfitRecord, "rev" | "writer" | "lineage">, revision: Revision | undefined): boolean {
  if (!revision) return false;
  return (record.writer === revision.writer && revision.rev <= record.rev)
    || readLineage(record.lineage).some(entry => !entry.undone && entry.writer === revision.writer && revision.rev <= entry.rev);
}

/** True when `record` knows `revision`: it contains it, or saw it and undid it. False means "not proved", not "no". */
export function descendsFrom(record: Pick<OutfitRecord, "rev" | "writer" | "lineage">, revision: Revision | undefined): boolean {
  if (!revision) return false;
  if (record.writer === revision.writer && revision.rev <= record.rev) return true;
  return readLineage(record.lineage).some(entry => entry.writer === revision.writer && revision.rev <= entry.rev);
}

/** The fields of a record this version does not know (a newer site's additions), for a copy that must keep them. */
export function extraFields(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([key]) => !KNOWN.has(key)));
}

/** What an outfit shows, as opposed to its bookkeeping. */
export interface OutfitContent {
  name: string; slots: SlotMap; labels?: SlotMap; generated?: boolean; bodyType?: string; playerNumber?: number;
  cameraViews?: unknown; archetype?: string;
}

// Absent and "masculine" are the same body type; compare by meaning so the field's arrival is not an edit.
const bodyTypeKey = (value: unknown) => typeof value === "string" && value ? value : "masculine";
// Absent and "medium" are the same archetype, likewise.
const archetypeKey = (value: unknown) => typeof value === "string" && value ? value : "medium";
// No camera views and an empty list are the same; anything else compares by its exact stored form.
const viewsKey = (value: unknown) => value === undefined ? "[]" : JSON.stringify(value);

/** `whole`: the record is written exactly as it is, every field (an import or its undo), not merged with the stored
 *  copy's unknown fields. `from`: the import-file revision the record holds while its import is on its way to storage
 *  (for a fork's importedFrom if another tab wrote first). */
export interface JournalEntry { record: OutfitRecord; base?: number; whole?: true; from?: ImportedFrom }

export type ImportedFrom = { id: string; rev: number; writer?: string };

function readFrom(value: unknown): ImportedFrom | undefined {
  return isObject(value) && typeof value.id === "string" && !!value.id && typeof value.rev === "number"
    && (value.writer === undefined || typeof value.writer === "string") ? value as ImportedFrom : undefined;
}

/** Persistent storage. `update` is an atomic read-modify-write of one record; `fn` must be synchronous. */
export interface OutfitBackend {
  readonly kind: "indexeddb" | "localstorage" | "memory";
  /** False when nothing survives the tab (storage blocked): the UI says saving is off. */
  readonly persistent: boolean;
  readAll(): Promise<unknown[]>;
  update(id: string, fn: (stored: unknown) => unknown): Promise<void>;
  readMeta(): Promise<unknown>;
  updateMeta(fn: (stored: unknown) => unknown): Promise<void>;
}

/** Synchronous per-outfit journal. Every method swallows its own errors. */
export interface Journal {
  write(id: string, entry: JournalEntry): void;
  /** Forget the entry once revision `rev` (or a later one) is safely in the backend. */
  settle(id: string, rev: number): void;
  readAll(): unknown[];
}

export interface Channel { post(): void; listen(onChange: () => void): () => void }
export interface TabMemory { get(): string | null; set(id: string): void }

export type SaveStatus = "saved" | "saving" | "off" | "error";

/** An outfit on screen that is not (yet) a saved record: an opened share link, one of the game's own outfits, or a roll
 *  at the cap. */
export interface Draft {
  name: string;
  slots: SlotMap;
  labels?: SlotMap;
  generated?: boolean;
  bodyType?: string;
  playerNumber?: number;
  cameraViews?: unknown;
  archetype?: string;
  /** "link": an opened share link; "preset": one of the game's own outfits; "cap": made at the cap, so it could not be saved. */
  reason: "link" | "preset" | "cap";
  /** Edited by hand while it could not be saved. Leaving it then needs a confirmation. */
  edited?: boolean;
}

export type Current = { kind: "record"; id: string } | { kind: "draft"; draft: Draft };

export interface LibrarySnapshot {
  status: SaveStatus;
  backend: OutfitBackend["kind"];
  /** Live outfits, newest first. */
  outfits: readonly OutfitRecord[];
  current: Current | null;
  cap: number;
  /** One-off explanation of something the library did on its own (a fork, an adopted change). */
  notice?: string;
  error?: string;
}

export interface LibraryOptions {
  backend: OutfitBackend;
  journal?: Journal;
  channel?: Channel;
  tab?: TabMemory;
  now?: () => number;
  newId?: () => string;
  /** Debounce timer. Returns a cancel function. Tests pass a manual scheduler. */
  schedule?: (run: () => void, ms: number) => () => void;
  debounceMs?: number;
  cap?: number;
}

export function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch { /* insecure context */ }
  return `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);

function stringMap(value: unknown): SlotMap {
  if (!isObject(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === "string" && !!e[1]));
}

const finite = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** Validate a stored record, keeping every field it carries. Returns undefined for something unusable. */
export function readRecord(raw: unknown): OutfitRecord | undefined {
  if (!isObject(raw) || typeof raw.id !== "string" || !raw.id) return undefined;
  const record: OutfitRecord = {
    ...raw,
    v: finite(raw.v, SCHEMA_VERSION),
    id: raw.id,
    rev: finite(raw.rev, 0),
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : "Outfit",
    createdAt: finite(raw.createdAt, 0),
    updatedAt: finite(raw.updatedAt, 0),
    slots: stringMap(raw.slots),
  };
  if (typeof raw.writer !== "string") delete record.writer;
  if (raw.labels === undefined) delete record.labels; else record.labels = stringMap(raw.labels);
  if (raw.generated !== true) delete record.generated;
  if (typeof raw.deletedAt !== "number") delete record.deletedAt;
  if (typeof raw.bodyType !== "string" || !raw.bodyType) delete record.bodyType;
  if (typeof raw.archetype !== "string" || !raw.archetype) delete record.archetype;
  if (storedPlayerNumber(raw.playerNumber) === null) delete record.playerNumber;
  return record;
}

/** A record from a newer app version: shown, never overwritten. */
export const isReadOnly = (record: OutfitRecord) => record.v > SCHEMA_VERSION;

function knownFields(record: OutfitRecord): Partial<OutfitRecord> {
  const out: Record<string, unknown> = {};
  for (const key of KNOWN_FIELDS) if (record[key] !== undefined) out[key] = record[key];
  return out as Partial<OutfitRecord>;
}

/** Read, change, write back: the stored copy's unknown fields survive, the known ones are ours. With no stored copy
 *  (storage cleared under an open tab), ours come along too, as in squad-library.ts: they were read from it. */
function mergeForWrite(stored: unknown, mine: OutfitRecord): Record<string, unknown> {
  const base: Record<string, unknown> = isObject(stored) ? { ...stored } : { ...mine };
  for (const key of KNOWN_FIELDS) delete base[key];
  return { ...base, ...knownFields(mine) };
}

const sameMap = (a: SlotMap | undefined, b: SlotMap | undefined) => {
  const left = Object.entries(a ?? {}), right = b ?? {};
  return left.length === Object.keys(right).length && left.every(([k, v]) => right[k] === v);
};

export function sameContent(a: OutfitRecord, b: OutfitRecord): boolean {
  return a.name === b.name && sameMap(a.slots, b.slots) && sameMap(a.labels, b.labels)
    && !!a.generated === !!b.generated && a.deletedAt === b.deletedAt && bodyTypeKey(a.bodyType) === bodyTypeKey(b.bodyType)
    && samePlayerNumber(a.playerNumber, b.playerNumber) && viewsKey(a.cameraViews) === viewsKey(b.cameraViews)
    && archetypeKey(a.archetype) === archetypeKey(b.archetype);
}

/** The content fields of a record or draft, for a copy (a duplicate, a fork, a promoted draft). */
const contentOf = (source: OutfitContent): OutfitContent => ({ name: source.name, slots: source.slots,
  labels: source.labels, generated: source.generated, bodyType: source.bodyType, playerNumber: source.playerNumber,
  cameraViews: source.cameraViews, archetype: source.archetype });

/** A fork of a record written whole (an imported outfit) keeps everything but its identity: the fields this version
 *  does not know are a newer site's content, and the file's revision it came from keeps a second import from copying
 *  it again. `from`: the file revision the record holds when it is not a copy already (an adopted or merged import). */
const forkExtras = (record: OutfitRecord, from?: ImportedFrom): ForkExtras => {
  const importedFrom = record.importedFrom ?? from;
  return { extra: extraFields(record), ...(importedFrom ? { importedFrom } : {}) };
};
interface ForkExtras { extra?: Record<string, unknown>; importedFrom?: OutfitRecord["importedFrom"] }

/** The revision of an id that an import plan saw here; null when there was no record with that id. */
export type Seen = { rev: number; writer?: string } | null;

export const seenOf = (record: OutfitRecord | undefined): Seen =>
  record ? { rev: record.rev, ...(record.writer ? { writer: record.writer } : {}) } : null;
const sameSeen = (a: Seen, b: Seen) => a === null || b === null ? a === b : a.rev === b.rev && a.writer === b.writer;

/** One step of an import (lib/outfit-transfer.ts plans them; OutfitLibrary.applyImport carries them out). `seen` is
 *  the revision the plan saw here, so a plan made before some other change is refused rather than applied over it. */
export type ImportAction =
  /** Store the file's record exactly as it is (`raw`, every field as the file has it; `record` is how this version
   *  reads it): new here, or a later revision of the one here. */
  | { kind: "adopt"; record: OutfitRecord; raw: Record<string, unknown>; seen: Seen }
  /** The file's record as a new revision here, past the one here and descending from both: an outfit deleted here that
   *  the other browser went on editing, or a file revision imported once and undone. */
  | { kind: "merge"; record: OutfitRecord; raw: Record<string, unknown>; seen: Exclude<Seen, null> }
  /** Both browsers changed it: the file's version becomes a new outfit beside the one here. */
  | { kind: "copy"; record: OutfitRecord };

/** What an import changed, for its Undo: each record as it was before (undefined: not here), the revision the import
 *  left (so Undo only reverts records nobody has changed since), and the file's revision it applied (what the Undo
 *  marks as undone: for a merge the revision left is this tab's, not the file's). */
export interface ImportReceipt { entries: { id: string; before?: OutfitRecord; after: Revision; applied?: ImportedFrom }[] }

/** What an Undo did: records put back, and records left alone because they changed after the import. */
export interface UndoReport { undone: number; changedSince: number }

/** "Outfit" -> "Outfit 1", "Outfit 2"...; "Name (2)" style when `paren` is set. */
export function uniqueName(stem: string, taken: Iterable<string>, opts: { numberFirst?: boolean; paren?: boolean } = {}): string {
  const used = new Set([...taken].map(name => name.toLocaleLowerCase()));
  const clip = (name: string) => name.slice(0, NAME_MAX);
  if (!opts.numberFirst && !used.has(clip(stem).toLocaleLowerCase())) return clip(stem);
  for (let n = opts.numberFirst ? 1 : 2; ; n++) {
    const suffix = opts.paren ? ` (${n})` : ` ${n}`;
    const name = clip(stem.slice(0, NAME_MAX - suffix.length) + suffix);
    if (!used.has(name.toLocaleLowerCase())) return name;
  }
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
}

type Verdict = "write" | "same" | "conflict";

function judge(stored: OutfitRecord | undefined, mine: OutfitRecord, base: number | undefined, writer: string): Verdict {
  // Missing: a new outfit, or storage was cleared under an open tab. Writing it back loses nothing.
  if (!stored) return "write";
  if (stored.rev === mine.rev && stored.writer === mine.writer && sameContent(stored, mine)) return "same";
  if (isReadOnly(stored)) return "conflict";
  if (stored.rev === base) return "write";
  // Our own earlier revision, replayed from this tab's journal by a tab that opened meanwhile.
  if (stored.writer === writer && stored.rev < mine.rev) return "write";
  return "conflict";
}

const defaultSchedule = (run: () => void, ms: number) => {
  const timer = setTimeout(run, ms);
  return () => clearTimeout(timer);
};

export class OutfitLibrary {
  readonly backend: OutfitBackend;
  readonly cap: number;
  private readonly journal?: Journal;
  private readonly channel?: Channel;
  private readonly tab?: TabMemory;
  private readonly now: () => number;
  private readonly newId: () => string;
  private readonly schedule: (run: () => void, ms: number) => () => void;
  private readonly debounceMs: number;
  private readonly writer: string;

  private readonly records = new Map<string, OutfitRecord>();
  /** The revision of each outfit known to be in the backend (what this tab last read or wrote). */
  private readonly confirmed = new Map<string, number>();
  /** Outfits with changes the backend does not have yet. */
  private readonly dirty = new Set<string>();
  /** Dirty outfits to be written exactly as they are, every field (an import or its undo), not merged with the stored
   *  copy's unknown fields: the file's copy is the newer one, and its unknown fields are a newer site's content. */
  private readonly whole = new Set<string>();
  /** For a whole write of a record exactly as an import file has it: that exact form (the in-memory record is how this
   *  version reads it). Dropped as soon as the record changes again. */
  private readonly exact = new Map<string, Record<string, unknown>>();
  /** For a record an import adopted or merged, until it is in storage: the file revision it holds. If another tab wrote
   *  first and the import is kept as a copy, the copy names it, so importing that file again does not copy it twice. */
  private readonly heldFrom = new Map<string, ImportedFrom>();
  private queue: Promise<void> = Promise.resolve();
  private cancelTimer?: () => void;
  private current: Current | null = null;
  private failure?: string;
  private notice?: string;
  private metaCurrent: string | null = null;
  private listeners = new Set<() => void>();
  private snap?: LibrarySnapshot;
  private stopListening?: () => void;

  private constructor(options: LibraryOptions) {
    this.backend = options.backend;
    this.journal = options.journal;
    this.channel = options.channel;
    this.tab = options.tab;
    this.now = options.now ?? Date.now;
    this.newId = options.newId ?? makeId;
    this.schedule = options.schedule ?? defaultSchedule;
    this.debounceMs = options.debounceMs ?? DEBOUNCE_MS;
    this.cap = options.cap ?? OUTFIT_CAP;
    this.writer = makeId();
  }

  /** Load every outfit, replay the journal of a tab that died with unsaved changes, and start listening. */
  static async open(options: LibraryOptions): Promise<OutfitLibrary> {
    const library = new OutfitLibrary(options);
    await library.load();
    library.replayJournal();
    library.stopListening = library.channel?.listen(() => void library.refresh());
    if (library.dirty.size) library.scheduleWrite();
    return library;
  }

  private async load() {
    try {
      for (const raw of await this.backend.readAll()) {
        const record = readRecord(raw);
        if (!record) continue;
        this.records.set(record.id, record);
        this.confirmed.set(record.id, record.rev);
      }
      const meta = await this.backend.readMeta();
      if (isObject(meta) && typeof meta.currentId === "string") this.metaCurrent = meta.currentId;
    } catch (error) {
      this.fail(error);
    }
  }

  private replayJournal() {
    for (const raw of this.journal?.readAll() ?? []) {
      if (!isObject(raw)) continue;
      const entry = readRecord(raw.record);
      const base = typeof raw.base === "number" ? raw.base : undefined;
      if (!entry) continue;
      const whole = raw.whole === true;
      const stored = this.records.get(entry.id);
      const ownLater = !!stored && stored.writer === entry.writer && stored.rev < entry.rev;
      // An imported record landed only as that very revision: its unknown fields are part of what was imported.
      const landed = !!stored && sameContent(stored, entry)
        && (!whole || (stored.rev === entry.rev && stored.writer === entry.writer));
      if (landed) {
        this.journal?.settle(entry.id, entry.rev); // it landed (or someone wrote the same thing)
      } else if (!stored || ((stored.rev === base || ownLater) && !isReadOnly(stored))) {
        // The backend never got this revision: it is the newest copy of the work. Writing it merges with
        // the stored copy, so fields this version does not know survive (an import is written whole).
        this.records.set(entry.id, entry);
        this.dirty.add(entry.id);
        if (whole) {
          this.whole.add(entry.id);
          this.exact.set(entry.id, raw.record as Record<string, unknown>); // journaled exactly as it is to be stored
          const from = readFrom(raw.from);
          if (from) this.heldFrom.set(entry.id, from);
        }
      } else {
        // Someone else changed it after this journal entry was made: keep both.
        if (entry.deletedAt === undefined) {
          this.addRecord({ ...contentOf(entry), name: uniqueName(entry.name, this.liveNames(), { paren: true }) },
            whole ? forkExtras(entry, readFrom(raw.from)) : {});
          this.notice = `Recovered unsaved changes to “${entry.name}” as a separate outfit.`;
        }
        this.journal?.settle(entry.id, entry.rev);
      }
    }
  }

  // ---------------------------------------------------------------- reading

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  snapshot(): LibrarySnapshot {
    if (this.snap) return this.snap;
    const outfits = [...this.records.values()].filter(r => r.deletedAt === undefined)
      .sort((a, b) => b.createdAt - a.createdAt || a.id.localeCompare(b.id));
    this.snap = {
      status: !this.backend.persistent ? "off" : this.failure ? "error" : this.dirty.size ? "saving" : "saved",
      backend: this.backend.kind,
      outfits,
      current: this.current,
      cap: this.cap,
      ...(this.notice ? { notice: this.notice } : {}),
      ...(this.failure ? { error: this.failure } : {}),
    };
    return this.snap;
  }

  get(id: string): OutfitRecord | undefined {
    return this.records.get(id);
  }

  live(): OutfitRecord[] {
    return [...this.snapshot().outfits];
  }

  liveCount(): number {
    let count = 0;
    for (const record of this.records.values()) if (record.deletedAt === undefined) count++;
    return count;
  }

  liveNames(): string[] {
    return [...this.records.values()].filter(r => r.deletedAt === undefined).map(r => r.name);
  }

  getCurrent(): Current | null {
    return this.current;
  }

  /** This tab's last outfit, else the last one any tab selected, else the most recently edited. */
  bootCurrentId(): string | null {
    const isLive = (id: string | null | undefined): id is string => !!id && this.records.get(id)?.deletedAt === undefined;
    const tab = this.tab?.get();
    if (isLive(tab)) return tab;
    if (isLive(this.metaCurrent)) return this.metaCurrent;
    return this.mostRecent();
  }

  mostRecent(except?: string): string | null {
    let best: OutfitRecord | undefined;
    for (const record of this.records.values())
      if (record.deletedAt === undefined && record.id !== except && (!best || record.updatedAt > best.updatedAt)) best = record;
    return best?.id ?? null;
  }

  // ---------------------------------------------------------------- changing

  select(id: string) {
    if (this.records.get(id)?.deletedAt !== undefined) return;
    this.current = { kind: "record", id };
    this.tab?.set(id);
    this.metaCurrent = id;
    this.queue = this.queue.then(() => this.backend.updateMeta(meta =>
      ({ ...(isObject(meta) ? meta : {}), v: SCHEMA_VERSION, currentId: id }))).catch(error => this.fail(error));
    this.changed();
  }

  setDraft(draft: Draft) {
    this.current = { kind: "draft", draft };
    this.changed();
  }

  /** A new outfit, or null at the cap (nothing is evicted to make room). */
  create(content: OutfitContent): OutfitRecord | null {
    if (this.liveCount() >= this.cap) return null;
    return this.addRecord(content);
  }

  // Uncapped: recovered work (a conflict fork, a journal replay) is kept even past the cap. `extras` (a fork of an
  // imported record) are written whole: a new record has no stored copy to keep its unknown fields from.
  private addRecord(content: OutfitContent, extras: ForkExtras = {}) {
    const time = this.now();
    const extra = extras.extra && Object.keys(extras.extra).length ? extras.extra : undefined;
    const record: OutfitRecord = { ...extra, v: SCHEMA_VERSION, id: this.newId(), rev: 1, writer: this.writer,
      name: cleanName(content.name) || "Outfit", createdAt: time, updatedAt: time, slots: { ...content.slots } };
    if (content.labels) record.labels = { ...content.labels };
    if (content.generated) record.generated = true;
    if (content.bodyType) record.bodyType = content.bodyType;
    if (content.archetype) record.archetype = content.archetype;
    if (storedPlayerNumber(content.playerNumber) !== null) record.playerNumber = content.playerNumber;
    if (content.cameraViews !== undefined)
      record.cameraViews = Array.isArray(content.cameraViews) ? [...content.cameraViews] : content.cameraViews;
    if (extras.importedFrom) record.importedFrom = { ...extras.importedFrom };
    this.records.set(record.id, record);
    this.dirty.add(record.id);
    if (extra) this.whole.add(record.id);
    this.journal?.write(record.id, { record, ...(extra ? { whole: true as const } : {}) });
    this.scheduleWrite();
    this.changed();
    return record;
  }

  /** A copy with a fresh id. Fields this version does not know are NOT copied: they may identify the original. */
  duplicate(id: string): OutfitRecord | null {
    const source = this.records.get(id);
    if (!source || source.deletedAt !== undefined) return null;
    return this.create({ ...contentOf(source), name: uniqueName(`${source.name} copy`, this.liveNames()),
      generated: undefined });
  }

  rename(id: string, name: string) {
    const clean = cleanName(name);
    const record = this.records.get(id);
    if (!record || !clean || clean === record.name) return;
    this.touch(id, r => ({ ...r, name: clean }));
  }

  /** Replace what the outfit shows. `bodyType` undefined keeps the outfit's own; so does `playerNumber` undefined
   *  (null clears it: each piece's own number), and `archetype` undefined. */
  setContent(id: string, slots: SlotMap, labels: SlotMap | undefined, generated: boolean, bodyType?: string,
    playerNumber?: number | null, archetype?: string) {
    const record = this.records.get(id);
    if (!record) return;
    const sameBodyType = bodyType === undefined || bodyTypeKey(record.bodyType) === bodyTypeKey(bodyType);
    const sameNumber = playerNumber === undefined || samePlayerNumber(record.playerNumber, playerNumber);
    const sameArchetype = archetype === undefined || archetypeKey(record.archetype) === archetypeKey(archetype);
    if (sameMap(record.slots, slots) && sameMap(record.labels, labels) && !!record.generated === generated
      && sameBodyType && sameNumber && sameArchetype) return;
    this.touch(id, r => {
      const next: OutfitRecord = { ...r, slots: { ...slots } };
      if (labels) next.labels = { ...labels }; else delete next.labels;
      if (generated) next.generated = true; else delete next.generated;
      if (!sameBodyType) next.bodyType = bodyType;
      if (!sameArchetype) next.archetype = archetype;
      if (!sameNumber) {
        if (storedPlayerNumber(playerNumber) === null) delete next.playerNumber; else next.playerNumber = playerNumber!;
      }
      return next;
    });
  }

  /** Replace the outfit's camera views (camera-view.ts builds the list). Saving a view is work worth keeping, so the
   *  outfit stops being a roll that Randomise or Reset may replace in place. */
  setCameraViews(id: string, cameraViews: unknown[]) {
    const record = this.records.get(id);
    if (!record || viewsKey(record.cameraViews) === viewsKey(cameraViews)) return;
    this.touch(id, r => {
      const next: OutfitRecord = { ...r, cameraViews };
      delete next.generated;
      return next;
    });
  }

  /** Tombstone: the record stays in storage with `deletedAt`, so a sync cannot bring an old copy back. */
  remove(id: string) {
    const record = this.records.get(id);
    if (!record || record.deletedAt !== undefined) return;
    this.touch(id, r => ({ ...r, deletedAt: this.now() }));
  }

  undelete(id: string): boolean {
    const record = this.records.get(id);
    if (!record || record.deletedAt === undefined) return false;
    if (this.liveCount() >= this.cap) return false;
    this.touch(id, r => { const next = { ...r }; delete next.deletedAt; return next; });
    return true;
  }

  dismissNotice() {
    if (!this.notice) return;
    this.notice = undefined;
    this.changed();
  }

  private touch(id: string, change: (record: OutfitRecord) => OutfitRecord) {
    const record = this.records.get(id)!;
    const next: OutfitRecord = { ...change(record), rev: record.rev + 1, writer: this.writer,
      updatedAt: Math.max(this.now(), record.updatedAt + 1) };
    delete next.undoneImport; // a change after an import's Undo is newer work: the Undo mark no longer stands alone
    // The first edit by this tab: the revision it started from joins the lineage, so a file holding that revision
    // can later be recognised as older than this one.
    if (record.writer && record.writer !== this.writer) {
      const lineage = withAncestors(next.lineage, revisionOf(record));
      if (lineage) next.lineage = lineage;
    }
    this.put(next);
  }

  /** Into memory, the journal and the write queue: the one path every change takes. `exact`: for a whole write, the
   *  form to store, field for field (an import file's record), when it differs from how this version reads it. */
  private put(record: OutfitRecord, whole = false, exact?: Record<string, unknown>, from?: ImportedFrom) {
    const id = record.id;
    this.records.set(id, record);
    this.dirty.add(id);
    if (whole) this.whole.add(id);
    if (exact) this.exact.set(id, exact); else this.exact.delete(id);
    if (from) this.heldFrom.set(id, from);
    const held = this.heldFrom.get(id);
    const journaled = (exact ?? record) as OutfitRecord;
    this.journal?.write(id, { record: journaled, base: this.confirmed.get(id), ...(this.whole.has(id) ? { whole: true as const } : {}),
      ...(held ? { from: held } : {}) });
    this.scheduleWrite();
    this.changed();
  }

  // ---------------------------------------------------------------- export and import (lib/outfit-transfer.ts)

  /** Every record here, tombstones included, as this tab holds it. Read-only: for planning an import. */
  allRecords(): readonly OutfitRecord[] {
    return [...this.records.values()];
  }

  /** Every record exactly as stored, every field (unknown ones and tombstones too), with this tab's changes that are
   *  still on their way to storage in the form they will be stored. Writes nothing. If storage cannot be read, this
   *  tab's copies stand in, so a failing browser can still hand its outfits over. */
  async exportRecords(): Promise<{ records: unknown[]; fromMemory: boolean }> {
    let raws: unknown[] | undefined;
    try { raws = await this.backend.readAll(); } catch (error) { console.warn("[saved outfits] export read failed", error); }
    const out = new Map<string, unknown>();
    for (const raw of raws ?? []) {
      const record = readRecord(raw);
      if (record && !out.has(record.id)) out.set(record.id, raw);
    }
    for (const [id, mine] of this.records) {
      if (this.dirty.has(id)) out.set(id, this.whole.has(id) ? { ...(this.exact.get(id) ?? mine) } : mergeForWrite(out.get(id), mine));
      else if (!out.has(id)) out.set(id, { ...mine });
    }
    const records = [...out.values()].sort((a, b) => {
      const left = readRecord(a)!, right = readRecord(b)!;
      return left.createdAt - right.createdAt || left.id.localeCompare(right.id);
    });
    return { records, fromMemory: !raws };
  }

  /**
   * Carry out an import plan (lib/outfit-transfer.ts). All or nothing: if any record the plan looked at has changed
   * since, or the number of live outfits has, nothing is done and "stale" comes back (plan again). Every change goes
   * through the journal and the write queue like an edit; imported records are written whole, every field kept.
   */
  applyImport(actions: readonly ImportAction[], liveBefore: number): ImportReceipt | "stale" {
    if (this.liveCount() !== liveBefore) return "stale";
    for (const action of actions) {
      if (action.kind === "copy") { if (this.importedCopyOf(action.record)) return "stale"; continue; }
      if (!sameSeen(seenOf(this.records.get(action.record.id)), action.seen)) return "stale";
    }
    const entries: ImportReceipt["entries"] = [];
    for (const action of actions) {
      const source = action.record;
      const applied: ImportedFrom = { id: source.id, rev: source.rev, ...(source.writer ? { writer: source.writer } : {}) };
      if (action.kind === "copy") {
        const copy = this.addRecord({ ...contentOf(source), name: uniqueName(source.name, this.liveNames(), { paren: true }) },
          { extra: extraFields(source), importedFrom: applied });
        entries.push({ id: copy.id, after: revisionOf(copy)!, applied });
        continue;
      }
      const before = this.records.get(source.id);
      let next: OutfitRecord = { ...source };
      let exact: Record<string, unknown> = { ...action.raw };
      if (action.kind === "merge" && before) {
        // A new revision descending from both: rev past both, this tab as writer, both lineages.
        // The writer is this import's own, not the tab's: an Undo can then say that this revision's work is out again.
        const bookkeeping: Record<string, unknown> = { rev: Math.max(before.rev, source.rev) + 1, writer: makeId(),
          updatedAt: Math.max(this.now(), before.updatedAt + 1, source.updatedAt + 1) };
        const lineage = withAncestors(before.lineage, ...readLineage(source.lineage), revisionOf(before), revisionOf(source));
        if (lineage) bookkeeping.lineage = lineage;
        next = { ...source, ...bookkeeping } as OutfitRecord;
        exact = { ...action.raw, ...bookkeeping };
      }
      this.put(next, true, exact, applied);
      entries.push({ id: next.id, ...(before ? { before } : {}), after: { rev: next.rev, writer: next.writer ?? "" }, applied });
    }
    return { entries };
  }

  /** A copy an earlier import made of this very revision of the file's record (kept even once deleted here, unless an
   *  import's Undo deleted it: importing the file again then makes the copy again). */
  importedCopyOf(source: OutfitRecord): OutfitRecord | undefined {
    for (const record of this.records.values()) {
      const from = record.importedFrom;
      if (record.deletedAt !== undefined && undoneImportOf(record)) continue;
      if (from && from.id === source.id && from.rev === source.rev && from.writer === source.writer) return record;
    }
    return undefined;
  }

  /** Undo an import: each record it changed goes back to how it was (a deletion for one it added), as a new revision
   *  past the import's, marked with the FILE's revision it undid, so importing that file again brings it back in (for a
   *  merge, a bring-back or a re-import after an Undo, the revision the import left is this tab's own). A record changed
   *  again since is left alone and counted. Uncapped: it restores what was here. */
  undoImport(receipt: ImportReceipt): UndoReport {
    let undone = 0, changedSince = 0;
    for (const { id, before, after, applied } of receipt.entries) {
      const now = this.records.get(id);
      if (!now || now.rev !== after.rev || (now.writer ?? "") !== after.writer) { changedSince++; continue; }
      const undoneRevision = applied?.writer ? { rev: applied.rev, writer: applied.writer } : after;
      const earlier = before && undoneImportOf(before); // an Undo already: it went back to the same place
      const back = earlier ? earlier.back : before && revisionOf(before);
      const mark = { ...undoneRevision, ...(before && !earlier?.added ? {} : { added: true }), ...(back ? { back } : {}) };
      if (!before) {
        // An added outfit is deleted (a tombstone, like any deletion); a deletion noted from the file stays noted.
        if (now.deletedAt === undefined) this.markUndone(now, { ...now, deletedAt: this.now() }, mark, undefined);
      } else {
        this.markUndone(now, { ...before }, mark, before); // exactly as it was, every field
      }
      undone++;
    }
    return { undone, changedSince };
  }

  /** The Undo's revision: `content` as a new revision past `now`, marked with what it undid. It descends from the outfit
   *  as it was `before`; what the import brought is listed as undone, so no other browser takes this for newer work. */
  private markUndone(now: OutfitRecord, content: OutfitRecord, mark: Revision & { added?: boolean; back?: Revision }, before: OutfitRecord | undefined) {
    const at = { rev: now.rev + 1, writer: this.writer };
    const next: OutfitRecord = { ...content, ...at, updatedAt: Math.max(this.now(), now.updatedAt + 1), undoneImport: { ...mark, at } };
    const imported = [...readLineage(now.lineage), revisionOf(now)].map(entry => entry && { ...entry, undone: true as const });
    const lineage = withAncestors(before?.lineage, before && revisionOf(before), ...imported);
    if (lineage) next.lineage = lineage; // else the outfit's own, in a form this version cannot read: left as it is
    this.heldFrom.delete(now.id); // it no longer holds the file's revision
    this.put(next, !!before);
  }

  // ---------------------------------------------------------------- writing

  private scheduleWrite() {
    this.cancelTimer?.();
    this.cancelTimer = this.schedule(() => { this.cancelTimer = undefined; void this.flush(); }, this.debounceMs);
  }

  /** Write every pending change now (page hidden, page unloading, tests). Resolves when the backend has them. */
  flush(): Promise<void> {
    this.cancelTimer?.();
    this.cancelTimer = undefined;
    this.queue = this.queue.then(() => this.writeDirty()).catch(error => this.fail(error));
    return this.queue;
  }

  private async writeDirty() {
    let wrote = false;
    for (const id of [...this.dirty]) {
      // Snapshot at write time, not at schedule time: the newest edit is the one that lands.
      const mine = this.records.get(id);
      if (!mine) { this.dirty.delete(id); continue; }
      const base = this.confirmed.get(id);
      const whole = this.whole.has(id);
      const exact = this.exact.get(id);
      let verdict = "write" as Verdict; // assigned inside the transaction callback
      let stored = undefined as OutfitRecord | undefined;
      try {
        await this.backend.update(id, raw => {
          stored = readRecord(raw);
          verdict = judge(stored, mine, base, this.writer);
          return verdict === "write" ? (whole ? { ...(exact ?? mine) } : mergeForWrite(raw, mine)) : undefined;
        });
      } catch (error) {
        this.fail(error);
        return; // stays dirty (and journaled); the next change or flush retries
      }
      this.failure = undefined;
      if (verdict === "conflict" && stored) this.resolveConflict(mine, stored, whole);
      else {
        this.confirmed.set(id, mine.rev);
        if (this.records.get(id)?.rev === mine.rev) {
          this.dirty.delete(id); this.whole.delete(id); this.exact.delete(id); this.heldFrom.delete(id);
        }
        this.journal?.settle(id, mine.rev);
        wrote = true;
      }
    }
    if (wrote) this.channel?.post();
    if (this.dirty.size && !this.cancelTimer) this.scheduleWrite();
    this.changed();
  }

  private resolveConflict(mine: OutfitRecord, stored: OutfitRecord, whole = false) {
    const id = mine.id;
    this.records.set(id, stored);
    this.confirmed.set(id, stored.rev);
    const from = this.heldFrom.get(id);
    this.dirty.delete(id);
    this.whole.delete(id);
    this.exact.delete(id);
    this.heldFrom.delete(id);
    this.journal?.settle(id, mine.rev);
    if (mine.deletedAt !== undefined) {
      // A deletion never beats someone else's edit: their version stays.
      this.notice = `“${stored.name}” was changed in another tab, so it was not deleted.`;
      return;
    }
    const copy = this.addRecord({ ...contentOf(mine), name: uniqueName(mine.name, this.liveNames(), { paren: true }) },
      whole ? forkExtras(mine, from) : {});
    if (this.current?.kind === "record" && this.current.id === id) this.select(copy.id);
    this.notice = isReadOnly(stored)
      ? `“${stored.name}” was saved by a newer version of the site, so your changes were saved as “${copy.name}”.`
      : `“${stored.name}” was changed in another tab, so your version was saved as “${copy.name}”.`;
  }

  /** Re-read storage after another tab wrote. Outfits with no local changes take the stored version. */
  async refresh(): Promise<void> {
    let raws: unknown[];
    try { raws = await this.backend.readAll(); } catch (error) { this.fail(error); return; }
    const seen = new Set<string>();
    for (const raw of raws) {
      const stored = readRecord(raw);
      if (!stored) continue;
      seen.add(stored.id);
      const mine = this.records.get(stored.id);
      if (this.dirty.has(stored.id)) continue; // our pending write decides
      if (!mine || mine.rev !== stored.rev || mine.writer !== stored.writer) {
        this.records.set(stored.id, stored);
        this.confirmed.set(stored.id, stored.rev);
      }
    }
    // Confirmed outfits that vanished from storage (site data cleared under an open tab): write them back.
    for (const id of this.records.keys()) if (!seen.has(id) && this.confirmed.has(id)) this.dirty.add(id);
    if (this.dirty.size) this.scheduleWrite();
    this.changed();
  }

  close() {
    this.stopListening?.();
    this.cancelTimer?.();
  }

  private fail(error: unknown) {
    this.failure = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.warn("[saved outfits] storage failed", error);
    this.changed();
  }

  private changed() {
    this.snap = undefined;
    for (const listener of this.listeners) listener();
  }
}
