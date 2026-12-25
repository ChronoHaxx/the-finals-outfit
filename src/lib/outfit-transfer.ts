// Moving saved outfits between browsers as a file (4 Dec 2026). On an iPhone a home-screen web app keeps its own storage,
// apart from Safari's, so saved outfits need a way across; the same file moves them between devices or keeps a copy.
//
// Export writes every saved outfit exactly as stored, every field (those this version does not know included), and the
// deletions too, so an older copy elsewhere cannot bring a deleted outfit back. Camera views are saved inside their
// outfit, so they travel with it. Squads are not in the file yet (they are a preview behind a flag).
//
// Import is a merge, outfit by outfit, planned here and carried out by OutfitLibrary.applyImport after the visitor has
// seen what it will do:
// - The whole file is checked before anything is written. A cut-short, damaged or foreign file changes nothing.
// - A record is replaced only by a later revision of itself, proved by its lineage (outfit-library.ts). A newer copy
//   here is never replaced by an older one from the file; when both changed, both are kept (the file's as a copy).
// - Deletions are honoured both ways: the file deletes only a copy here that is older than its deletion, and brings back
//   an outfit deleted here only if the visitor ticks it. A deletion never beats an edit made on the other side.
// - An import's Undo is not an edit: in a file, an undone outfit counts as the revision the Undo went back to.
// - Records from a newer version of the site are skipped and counted, never cut down to what this version knows.
// - The import never evicts: if it would take the outfits here past the cap, it is refused before anything changes.
// - Importing the same file again changes nothing.
import { z } from "zod";
import {
  contains, descendsFrom, extraFields, isReadOnly, readRecord, revisionOf, sameContent, SCHEMA_VERSION, seenOf, undoneImportOf, uniqueName,
  type ImportAction, type OutfitRecord,
} from "./outfit-library";

export const LIBRARY_FORMAT = "finals-outfit-library";
export const LIBRARY_FORMAT_VERSION = 1;
/** Far above any real library (100 outfits and their deletions are a few hundred kilobytes). */
export const MAX_FILE_BYTES = 25 * 1024 * 1024;

// ------------------------------------------------------------------------------------------------------------ export

export interface LibraryFileMeta {
  /** The site build that wrote the file (its commit, or "dev"). */
  build: string;
  now: number;
}

/** The file's text: the format, the version and build that wrote it, the time, and every record as stored. */
export function serializeLibraryFile(records: readonly unknown[], meta: LibraryFileMeta): string {
  const file = {
    format: LIBRARY_FORMAT,
    version: LIBRARY_FORMAT_VERSION,
    build: meta.build,
    exportedAt: new Date(meta.now).toISOString(),
    outfits: records,
  };
  return JSON.stringify(file, null, 1) + "\n";
}

export function libraryFileName(now: number): string {
  const date = new Date(now);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `finals-outfits-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
    + `-${pad(date.getHours())}${pad(date.getMinutes())}.json`;
}

// ------------------------------------------------------------------------------------------------------------- read

const finite = z.number().finite();

/** A record's id, checked first: duplicates refuse the whole file. */
const recordId = z.object({ id: z.string().min(1).max(200) }).passthrough();

/** Only what the merge reads. Every other field (lineage, slots, camera views, a newer site's additions) is kept exactly
 *  as the file has it: a field in a shape this version does not know must not make the file unimportable, not even one
 *  it exported itself. A record failing this much is skipped and counted. */
const recordSchema = z.object({
  id: z.string().min(1).max(200),
  v: z.number().int().min(1),
  rev: z.number().int().min(0),
  writer: z.string().optional(),
  deletedAt: finite.optional(),
  createdAt: finite.optional(),
  updatedAt: finite.optional(),
  name: z.string().optional(),
}).passthrough();

const envelopeSchema = z.object({
  format: z.literal(LIBRARY_FORMAT),
  version: z.number().int().min(1),
  build: z.string().max(100).optional(),
  exportedAt: z.string().max(100).optional(),
  outfits: z.array(z.unknown()),
}).passthrough();
const ENVELOPE_KEYS = new Set(["format", "version", "build", "exportedAt", "outfits"]);

export interface LibraryFile {
  /** The outfits this version can merge, as this version reads them (readRecord), for the plan. */
  records: OutfitRecord[];
  /** Each of those exactly as the file has it, by id: what an import stores. */
  exact: ReadonlyMap<string, Record<string, unknown>>;
  /** Outfits saved by a newer version of the site: skipped. */
  newer: number;
  /** Outfits missing what a merge needs (an id, a revision): skipped. */
  skipped: number;
  exportedAt?: string;
  build?: string;
  /** Other parts of the file this version does not read (a newer site's additions): left out, and said so. */
  otherParts: number;
}

export type ReadFailure = "too-big" | "damaged" | "not-library" | "newer-format" | "duplicate";
export type ReadResult = { ok: true; file: LibraryFile } | { ok: false; reason: ReadFailure; message: string };

const fail = (reason: ReadFailure, message: string): ReadResult => ({ ok: false, reason, message });

/** Check the whole file before anything is written. A cut-short or foreign file, a newer format or an id listed twice
 *  refuses it whole; a single record the merge cannot read is skipped and counted. */
export function readLibraryFile(text: string): ReadResult {
  if (text.length > MAX_FILE_BYTES) return fail("too-big", "This file is too large to be an outfits file. Nothing was imported.");
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^﻿/, ""));
  } catch {
    return fail("damaged", "This file is cut short or damaged, so nothing was imported. Export it again and retry.");
  }
  const isObject = !!json && typeof json === "object" && !Array.isArray(json);
  if (!isObject || (json as Record<string, unknown>).format !== LIBRARY_FORMAT)
    return fail("not-library", "This isn’t an outfits file exported from this site. Nothing was imported.");
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) {
    const version = (json as Record<string, unknown>).version;
    if (typeof version === "number" && version > LIBRARY_FORMAT_VERSION)
      return fail("newer-format", "This file comes from a newer version of the site. Reload this page to update it, then import again.");
    return fail("damaged", "This file is damaged, so nothing was imported. Export it again and retry.");
  }
  if (envelope.data.version > LIBRARY_FORMAT_VERSION)
    return fail("newer-format", "This file comes from a newer version of the site. Reload this page to update it, then import again.");

  const records: OutfitRecord[] = [];
  const exact = new Map<string, Record<string, unknown>>();
  const ids = new Set<string>();
  let newer = 0, skipped = 0;
  for (const raw of envelope.data.outfits) {
    const head = recordId.safeParse(raw);
    if (!head.success) { skipped++; continue; }
    if (ids.has(head.data.id)) return fail("duplicate", "This file lists the same outfit twice, so nothing was imported.");
    ids.add(head.data.id);
    const version = (raw as Record<string, unknown>).v;
    if (typeof version === "number" && Number.isInteger(version) && version > SCHEMA_VERSION) { newer++; continue; }
    const record = recordSchema.safeParse(raw).success ? readRecord(raw) : undefined;
    if (!record) { skipped++; continue; }
    records.push(record);
    exact.set(record.id, raw as Record<string, unknown>);
  }
  const extra = Object.keys(envelope.data).filter(key => !ENVELOPE_KEYS.has(key));
  return { ok: true, file: { records, exact, newer, skipped, exportedAt: envelope.data.exportedAt, build: envelope.data.build,
    otherParts: extra.length } };
}

// ------------------------------------------------------------------------------------------------------------- plan

export interface ImportCounts {
  /** New here. */
  added: number;
  /** A later revision of an outfit here. */
  updated: number;
  /** Deleted here, but kept or changed in the file later: back. */
  restored: number;
  /** Deleted in the file after the copy here was made. */
  deleted: number;
  /** Changed here after the file's copy (or deleted here, or changed here while the file deleted it): kept as is. */
  keptLocal: number;
  /** Deleted here, still an outfit in the file: they stay deleted unless the visitor ticks `bringBack`. */
  keptDeleted: number;
  /** Changed on both sides: the file's version kept beside this one. */
  copies: number;
  /** Already here exactly. */
  same: number;
  /** Deletions of outfits never seen here, noted so an older copy cannot bring them back. Nothing to see. */
  noted: number;
  /** Saved by a newer version of the site: skipped. */
  newer: number;
  /** Missing what a merge needs: skipped. */
  skipped: number;
  /** Of the counts above, outfits this file brought in before and an Undo took out again: importing brings them in again
   *  (not a bring-back: that one is offered, unticked, like the first time). */
  undone: number;
}

export interface ImportPlan {
  actions: ImportAction[];
  counts: ImportCounts;
  /** Names to show beside the counts that change what the visitor sees. */
  names: { added: string[]; updated: string[]; restored: string[]; deleted: string[]; copies: string[]; keptLocal: string[];
    /** Deleted here, still in the file: what the "bring back" choice lists (ticked or not). */
    bringBack: string[] };
  /** Whether those are brought back in this plan. */
  bringBack: boolean;
  liveBefore: number;
  liveAfter: number;
  cap: number;
  /** True when the import would take the outfits here past the cap: it is refused, nothing is evicted. */
  overCap: boolean;
  /** Something would be written. False: importing changes nothing. */
  changes: boolean;
  /** Changes the visitor would see (everything but noted deletions). */
  visible: boolean;
}

/** Keys sorted, so two records with the same fields in another order compare equal. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, inner: unknown) => inner && typeof inner === "object" && !Array.isArray(inner)
    ? Object.fromEntries(Object.entries(inner as Record<string, unknown>).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
    : inner);
}

/** Same outfit content and the same fields this version does not know. */
export const sameOutfit = (a: OutfitRecord, b: OutfitRecord) =>
  sameContent(a, b) && canonical(extraFields(a)) === canonical(extraFields(b));

const copyKey = (id: string, rev: number, writer: string | undefined) => `${id}\n${rev}\n${writer ?? ""}`;

/**
 * Decide, outfit by outfit, what importing `file` into the records here would do. Pure: nothing is written; the plan is
 * shown first and carried out by OutfitLibrary.applyImport, which refuses it if anything it looked at changed since.
 */
export function planImport(local: readonly OutfitRecord[], file: LibraryFile, cap: number,
  options: { bringBack?: boolean } = {}): ImportPlan {
  const bringBack = options.bringBack === true;
  const byId = new Map(local.map(record => [record.id, record]));
  // Copies an earlier import made; one an import's Undo deleted does not count, so importing again copies it again.
  const copied = new Set(local.flatMap(record => record.importedFrom && !(record.deletedAt !== undefined && undoneImportOf(record))
    ? [copyKey(record.importedFrom.id, record.importedFrom.rev, record.importedFrom.writer)] : []));
  const liveBefore = local.filter(record => record.deletedAt === undefined).length;
  const taken = local.filter(record => record.deletedAt === undefined).map(record => record.name);
  const counts: ImportCounts = { added: 0, updated: 0, restored: 0, deleted: 0, keptLocal: 0, keptDeleted: 0, copies: 0, same: 0, noted: 0,
    newer: file.newer, skipped: file.skipped, undone: 0 };
  const names: ImportPlan["names"] = { added: [], updated: [], restored: [], deleted: [], copies: [], keptLocal: [], bringBack: [] };
  const actions: ImportAction[] = [];
  let delta = 0;

  const exact = (record: OutfitRecord) => file.exact.get(record.id) ?? record;
  const adopt = (record: OutfitRecord, here: OutfitRecord | undefined) =>
    actions.push({ kind: "adopt", record, raw: exact(record), seen: seenOf(here) });
  const copy = (record: OutfitRecord) => {
    actions.push({ kind: "copy", record });
    const name = uniqueName(record.name, taken, { paren: true });
    taken.push(name);
    names.copies.push(name);
    counts.copies++;
    delta++;
  };
  const keep = (here: OutfitRecord) => { counts.keptLocal++; names.keptLocal.push(here.name); };
  const merge = (record: OutfitRecord, here: OutfitRecord) =>
    actions.push({ kind: "merge", record, raw: exact(record), seen: seenOf(here)! });

  for (const theirs of file.records) {
    const here = byId.get(theirs.id);
    const theirsLive = theirs.deletedAt === undefined;
    const theirUndo = undoneImportOf(theirs);
    if (theirUndo?.added) continue; // that browser undid the import that brought this outfit: it says nothing about it
    if (copied.has(copyKey(theirs.id, theirs.rev, theirs.writer))) { counts.same++; continue; } // copied by an earlier import
    const undone = here && undoneImportOf(here);
    if (here && undone && contains(theirs, undone) && (undone.added || here.deletedAt === undefined || !theirsLive)) {
      // This file's revision (or a later one) was imported here and then undone, and nothing changed since the Undo:
      // importing it again brings it in again, as a new revision past the Undo (never a revision going backwards). Not a
      // file that undid it too: its copy stands where that Undo went back to. Nor a bring-back undone here: ask again.
      if (sameOutfit(here, theirs)) { counts.same++; continue; }
      counts.undone++;
      const hereLive = here.deletedAt === undefined;
      merge(theirs, here);
      if (hereLive && theirsLive) { counts.updated++; names.updated.push(theirs.name); }
      else if (hereLive) { counts.deleted++; names.deleted.push(here.name); delta--; }
      else if (theirsLive) { counts.added++; names.added.push(theirs.name); taken.push(theirs.name); delta++; }
      else counts.noted++;
      continue;
    }
    if (!here || undone?.added) { // here only as the trace of an undone import: as good as never seen
      if (here && !theirsLive) { counts.same++; continue; }
      if (here) merge(theirs, here); else adopt(theirs, undefined);
      if (theirsLive) { counts.added++; names.added.push(theirs.name); taken.push(theirs.name); delta++; }
      else counts.noted++;
      continue;
    }
    if (sameOutfit(here, theirs)) { counts.same++; continue; }
    const hereLive = here.deletedAt === undefined;
    const sameRevision = here.rev === theirs.rev && here.writer === theirs.writer; // yet different: edited by hand
    // An undone import stands where its Undo went back to. Otherwise: newer here if this copy knows the file's (contains
    // it, or saw it and undid it), newer there only if the file's really contains this one.
    const theirRevision = theirUndo ? theirUndo.back : revisionOf(theirs);
    const hereNewer = !sameRevision && (undone ? contains : descendsFrom)(here, theirRevision);
    const theirsNewer = !sameRevision && contains(theirs, undone ? undone.back : revisionOf(here));
    if (hereNewer && (hereLive || !theirsLive || isReadOnly(here))) { keep(here); continue; }
    if (!hereNewer && theirsNewer && !isReadOnly(here)) {
      if (undone) merge(theirs, here); else adopt(theirs, here); // a revision never goes backwards
      if (hereLive && theirsLive) { counts.updated++; names.updated.push(theirs.name); }
      else if (hereLive) { counts.deleted++; names.deleted.push(here.name); delta--; }
      else if (theirsLive) { counts.restored++; names.restored.push(theirs.name); taken.push(theirs.name); delta++; }
      else counts.noted++;
      continue;
    }
    // Both changed since they parted (or nothing proves which came first), or the copy here is a newer site's.
    if (!theirsLive) { if (hereLive) keep(here); else counts.same++; continue; } // a deletion never beats an edit
    if (!hereLive && !isReadOnly(here)) {
      // Deleted here, still an outfit there: a backup from before the deletion, or changed there with nothing to prove
      // which came first. The deletion stays unless the visitor chooses to bring it back. A deletion proved older than the
      // edit was handled above: the edit wins.
      names.bringBack.push(theirs.name);
      if (!bringBack) { counts.keptDeleted++; continue; }
      merge(theirs, here);
      counts.restored++; names.restored.push(theirs.name); taken.push(theirs.name); delta++;
      continue;
    }
    copy(theirs);
  }

  const liveAfter = liveBefore + delta;
  const overCap = liveAfter > cap && liveAfter > liveBefore;
  const visible = counts.added + counts.updated + counts.restored + counts.deleted + counts.copies > 0;
  return { actions, counts, names, bringBack, liveBefore, liveAfter, cap, overCap, changes: actions.length > 0, visible };
}
