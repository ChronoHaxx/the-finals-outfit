// PR #159 review (4 Dec 2026): the loss paths the first version missed, each pinned by a test that failed before its fix,
// and the protections that no test pinned yet (each test here fails if its protection is removed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { OutfitLibrary, type OutfitBackend } from '../src/lib/outfit-library';
import { MemoryBackend, storageJournal } from '../src/lib/outfit-storage';
import { LIBRARY_FORMAT, planImport, readLibraryFile, serializeLibraryFile, type ImportPlan } from '../src/lib/outfit-transfer';
import { manualScheduler, memoryStorage } from './helpers/saved-outfits';

let time = 50_000;
const tick = (ms = 1000) => { time += ms; };

function browser(name: string, backend: MemoryBackend = new MemoryBackend(true)) {
  const storage = memoryStorage();
  let n = 0;
  const open = (cap?: number) => OutfitLibrary.open({ backend, journal: storageJournal(storage), schedule: manualScheduler().schedule,
    now: () => time, newId: () => `${name}-${++n}-${Math.random().toString(36).slice(2, 6)}`, cap });
  return { backend, storage, open };
}

async function exportText(lib: OutfitLibrary) {
  return serializeLibraryFile((await lib.exportRecords()).records, { build: 'test', now: time });
}

function plan(lib: OutfitLibrary, text: string, options?: { bringBack?: boolean }): ImportPlan {
  const read = readLibraryFile(text);
  assert.ok(read.ok, read.ok ? '' : read.message);
  return (planImport as (...args: unknown[]) => ImportPlan)(lib.allRecords(), read.file, lib.cap, options);
}

async function importInto(lib: OutfitLibrary, text: string, options?: { bringBack?: boolean }) {
  const p = plan(lib, text, options);
  const receipt = p.changes && !p.overCap ? lib.applyImport(p.actions, p.liveBefore) : null;
  assert.notEqual(receipt, 'stale');
  await lib.flush();
  return { plan: p, receipt: receipt === 'stale' ? null : receipt };
}

const stored = async (backend: OutfitBackend, id: string) =>
  (await backend.readAll()).find(raw => (raw as { id: string }).id === id) as Record<string, unknown> | undefined;
const fileOf = (outfits: unknown[]) => JSON.stringify({ format: LIBRARY_FORMAT, version: 1, build: 'test', outfits });

// ----------------------------------------------------------------------------------------------------------------
// Finding 1: an export could be impossible to import. Only what the merge reads is checked per record; the rest is kept
// exactly, and a record the merge cannot read is skipped and counted instead of refusing the file.

test('review 1: a record whose lineage (or any other field) has another shape imports, kept exactly as in the file', async () => {
  const a = browser('a');
  const tab = await a.open();
  const outfit = tab.create({ name: 'Look', slots: { face: 'a' } })!;
  await tab.flush();
  // A newer site wrote fields this version knows in shapes it does not.
  await a.backend.update(outfit.id, raw => ({ ...(raw as object), lineage: 'some newer format', labels: { a: { rich: true } },
    cameraViews: { views: 'v3' }, dyes: [1, 2] }));
  const exported = await exportText(await a.open());
  const read = readLibraryFile(exported);
  assert.ok(read.ok, 'the file this build exported can be imported');
  const b = browser('b');
  const empty = await b.open();
  const { plan: p } = await importInto(empty, exported);
  assert.equal(p.counts.added, 1);
  assert.deepEqual(await stored(b.backend, outfit.id), await stored(a.backend, outfit.id), 'stored exactly as in the file');
});

test('review 1: a record the merge cannot read is skipped and counted; the rest of the file still imports', async () => {
  const b = browser('b');
  const tab = await b.open();
  const good = { v: 1, id: 'g1', rev: 1, writer: 'w', name: 'Good', createdAt: 1, updatedAt: 1, slots: {} };
  const file = fileOf([good, { v: 1, id: 'bad-rev', rev: 'three', name: 'x', slots: {} }, { v: 1, name: 'no id' }, 42,
    { v: 1, id: 'bad-deleted', rev: 2, deletedAt: 'yesterday', slots: {} }]);
  const read = readLibraryFile(file);
  assert.ok(read.ok, 'one unreadable record does not refuse the file');
  assert.equal((read.file as { skipped?: number }).skipped, 4);
  const p = plan(tab, file);
  assert.equal(p.counts.added, 1);
  assert.equal((p.counts as { skipped?: number }).skipped, 4, 'shown in the summary');
  // The envelope rules stay: the whole file is still refused for these.
  for (const [label, text] of [['truncated', file.slice(0, 40)], ['wrong format', JSON.stringify({ format: 'x', outfits: [] })],
    ['newer format', JSON.stringify({ format: LIBRARY_FORMAT, version: 9, outfits: [] })],
    ['duplicate ids', fileOf([good, good])]] as const)
    assert.equal(readLibraryFile(text).ok, false, label);
});
