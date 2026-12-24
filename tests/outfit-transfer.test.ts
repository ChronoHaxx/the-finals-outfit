// Saved outfits as a file (4 Dec 2026): export from one browser, import into another. The loss paths: importing twice,
// an older file over newer work, deletions both ways, a file from a newer version of the site, a cut-short or foreign
// file, the cap, Undo, a tab killed mid-import, and a round trip into an empty browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OutfitLibrary, type OutfitBackend, type OutfitRecord } from '../src/lib/outfit-library';
import { MemoryBackend, storageJournal } from '../src/lib/outfit-storage';
import {
  LIBRARY_FORMAT, planImport, readLibraryFile, serializeLibraryFile, type ImportPlan,
} from '../src/lib/outfit-transfer';
import { manualScheduler, memoryStorage } from './helpers/saved-outfits';

let time = 1_000;
const tick = (ms = 1000) => { time += ms; };

/** One browser: its own storage. `open()` is a visit (a new tab session, so a new writer). */
function browser(name: string, backend: OutfitBackend = new MemoryBackend(true)) {
  const storage = memoryStorage();
  let n = 0;
  const open = (cap?: number) => OutfitLibrary.open({ backend, journal: storageJournal(storage), schedule: manualScheduler().schedule,
    now: () => time, newId: () => `${name}-${++n}`, cap });
  return { backend, storage, open };
}

async function exportText(lib: OutfitLibrary) {
  const { records } = await lib.exportRecords();
  return serializeLibraryFile(records, { build: 'test', now: time });
}

function plan(lib: OutfitLibrary, text: string): ImportPlan {
  const read = readLibraryFile(text);
  assert.ok(read.ok, read.ok ? '' : read.message);
  return planImport(lib.allRecords(), read.file, lib.cap);
}

async function importInto(lib: OutfitLibrary, text: string) {
  const p = plan(lib, text);
  const receipt = p.changes && !p.overCap ? lib.applyImport(p.actions, p.liveBefore) : null;
  assert.notEqual(receipt, 'stale');
  await lib.flush();
  return { plan: p, receipt: receipt === 'stale' ? null : receipt };
}

const storedAll = async (backend: OutfitBackend) =>
  new Map((await backend.readAll()).map(raw => [(raw as { id: string }).id, raw as Record<string, unknown>]));
const liveNames = (lib: OutfitLibrary) => lib.live().map(record => record.name).sort();

test('round trip: export, then import into an empty browser, gives the same records, every field', async () => {
  const a = browser('a');
  const tab = await a.open();
  const one = tab.create({ name: 'Red', slots: { face: 'x', feet: 'y' }, labels: { x: 'X' }, bodyType: 'androgynous',
    playerNumber: 7, archetype: 'heavy', cameraViews: [{ id: 'v1', name: 'Close', position: [0, 1, 2], target: [0, 1, 0], roll: 0, createdAt: 1, updatedAt: 1 }] })!;
  const two = tab.create({ name: 'Blue', slots: { face: 'z' } })!;
  tab.create({ name: 'Gone', slots: {} });
  await tab.flush();
  tab.remove(tab.live().find(r => r.name === 'Gone')!.id);
  await tab.flush();
  // A field from a newer version of the site, written straight into storage.
  await a.backend.update(two.id, raw => ({ ...(raw as object), dyes: { face: '#ff0000' } }));
  const reopened = await a.open();
  const text = await exportText(reopened);
  assert.deepEqual([...(await storedAll(a.backend)).keys()].length, 3, 'export wrote nothing new');

  const b = browser('b');
  const empty = await b.open();
  const { plan: p } = await importInto(empty, text);
  assert.equal(p.counts.added, 2);
  assert.equal(p.counts.noted, 1, 'the deletion travels too');
  const before = await storedAll(a.backend), after = await storedAll(b.backend);
  assert.deepEqual([...after.keys()].sort(), [...before.keys()].sort());
  for (const [id, record] of before) assert.deepEqual(after.get(id), record, `record ${id} arrives exactly as stored`);
  assert.deepEqual((after.get(two.id) as { dyes: unknown }).dyes, { face: '#ff0000' }, 'unknown fields arrive');
  assert.deepEqual((after.get(one.id) as { cameraViews: unknown[] }).cameraViews.length, 1, 'camera views travel inside');
});

test('importing the same file twice changes nothing the second time', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  tabA.create({ name: 'One', slots: { face: 'a' } });
  await tabA.flush();
  const tabB = await b.open();
  const mine = tabB.create({ name: 'Mine', slots: { face: 'm' } })!;
  await tabB.flush();
  // B and A both change a shared outfit, so the first import keeps a copy; the second must not make another.
  const shared = tabA.create({ name: 'Shared', slots: { face: 's' } })!;
  await tabA.flush();
  await importInto(tabB, await exportText(tabA));
  tabA.setContent(shared.id, { face: 's2' }, undefined, false);
  tabB.setContent(shared.id, { face: 's3' }, undefined, false);
  await tabA.flush(); await tabB.flush();
  const text = await exportText(tabA);
  const first = await importInto(tabB, text);
  assert.equal(first.plan.counts.copies, 1);
  const stored = await storedAll(b.backend);
  const second = plan(tabB, text);
  assert.equal(second.changes, false, 'nothing to write');
  assert.equal(second.counts.copies, 0);
  assert.deepEqual(await storedAll(b.backend), stored);
  assert.ok(tabB.get(mine.id), 'outfits only here are untouched');
  // And after a reload too (a new tab session).
  const again = await b.open();
  assert.equal(plan(again, text).changes, false);
});

test('an older file never replaces newer work here, across visits', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const oldFile = await exportText(tabA);
  // Edited in a later visit (another writer), then the old file comes back.
  const later = await a.open();
  tick();
  later.setContent(outfit.id, { face: 'newer' }, undefined, false);
  await later.flush();
  const result = await importInto(later, oldFile);
  assert.equal(result.plan.counts.keptLocal, 1);
  assert.equal(result.plan.changes, false);
  assert.deepEqual(later.get(outfit.id)?.slots, { face: 'newer' });

  // The same through a second browser: B imports, A edits, B's untouched copy comes back to A.
  await importInto(await b.open(), oldFile);
  const fromB = await exportText(await b.open());
  const third = await a.open();
  third.setContent(outfit.id, { face: 'newest' }, undefined, false);
  await third.flush();
  const back = await importInto(third, fromB);
  assert.equal(back.plan.counts.keptLocal, 1);
  assert.deepEqual(third.get(outfit.id)?.slots, { face: 'newest' });
});

test('a newer file updates an outfit here that has not changed since', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  const editB = await b.open();
  editB.setContent(outfit.id, { face: 'edited on b' }, undefined, false);
  editB.rename(outfit.id, 'Look 2');
  await editB.flush();
  const result = await importInto(await a.open(), await exportText(editB));
  assert.equal(result.plan.counts.updated, 1);
  const stored = (await storedAll(a.backend)).get(outfit.id)!;
  assert.deepEqual(stored.slots, { face: 'edited on b' });
  assert.equal(stored.name, 'Look 2');
});

test('a file deleting an outfit that was edited here later keeps the edit', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  const deleteOnB = await b.open();
  deleteOnB.remove(outfit.id);
  await deleteOnB.flush();
  const editOnA = await a.open();
  editOnA.setContent(outfit.id, { face: 'kept' }, undefined, false);
  await editOnA.flush();
  const result = await importInto(editOnA, await exportText(deleteOnB));
  assert.equal(result.plan.counts.deleted, 0);
  assert.equal(result.plan.counts.keptLocal, 1);
  assert.equal(editOnA.get(outfit.id)?.deletedAt, undefined, 'a deletion never beats an edit');
  assert.deepEqual(editOnA.get(outfit.id)?.slots, { face: 'kept' });
});

test('a file deleting an outfit that has not changed here deletes it, with Undo', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  tabA.create({ name: 'Other', slots: {} });
  await tabA.flush();
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  const deleteOnB = await b.open();
  deleteOnB.remove(outfit.id);
  await deleteOnB.flush();
  const back = await a.open();
  const result = await importInto(back, await exportText(deleteOnB));
  assert.equal(result.plan.counts.deleted, 1);
  assert.deepEqual(result.plan.names.deleted, ['Look'], 'named before it happens');
  assert.notEqual(back.get(outfit.id)?.deletedAt, undefined);
  const undo = back.undoImport(result.receipt!);
  assert.deepEqual(undo, { undone: 1, changedSince: 0 });
  assert.equal(back.get(outfit.id)?.deletedAt, undefined);
  assert.deepEqual(back.get(outfit.id)?.slots, { face: 'a' });
});

test('an outfit deleted here after the file was made stays deleted', async () => {
  const a = browser('a');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const oldFile = await exportText(tabA);
  const later = await a.open();
  later.remove(outfit.id);
  await later.flush();
  const result = await importInto(later, oldFile);
  assert.equal(result.plan.changes, false);
  assert.equal(result.plan.counts.keptDeleted, 1);
  assert.deepEqual(result.plan.names.bringBack, ['Look'], 'offered, unticked (24 Dec 2026: a backup must be able to restore it)');
  assert.notEqual(later.get(outfit.id)?.deletedAt, undefined, 'not brought back');
});

test('deleted here while the other browser kept editing it: it stays deleted unless brought back, then comes back once', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  await importInto(await b.open(), await exportText(tabA));
  const editOnB = await b.open();
  editOnB.setContent(outfit.id, { face: 'edited' }, undefined, false);
  await editOnB.flush();
  const deleteOnA = await a.open();
  deleteOnA.remove(outfit.id);
  await deleteOnA.flush();
  const text = await exportText(editOnB);
  // Both changed since they parted: nothing proves which came first, so the deletion stays unless the visitor ticks
  // "bring back" (review of PR #159).
  const unticked = plan(deleteOnA, text);
  assert.equal(unticked.counts.keptDeleted, 1);
  assert.deepEqual(unticked.names.bringBack, ['Look']);
  assert.equal(unticked.changes, false);
  const ticked = planImport(deleteOnA.allRecords(), (readLibraryFile(text) as { file: never }).file, deleteOnA.cap, { bringBack: true });
  deleteOnA.applyImport(ticked.actions, ticked.liveBefore);
  await deleteOnA.flush();
  const result = { plan: ticked };
  assert.equal(result.plan.counts.restored, 1);
  assert.deepEqual(deleteOnA.get(outfit.id)?.slots, { face: 'edited' });
  assert.equal(deleteOnA.get(outfit.id)?.deletedAt, undefined);
  assert.equal(plan(deleteOnA, text).changes, false, 'importing it again is a no-op');
});

test('changed in both browsers: both kept, the file\'s as a copy beside it', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  await importInto(await b.open(), await exportText(tabA));
  const editOnB = await b.open();
  editOnB.setContent(outfit.id, { face: 'b' }, undefined, false);
  await editOnB.flush();
  const editOnA = await a.open();
  editOnA.setContent(outfit.id, { face: 'a2' }, undefined, false);
  await editOnA.flush();
  const result = await importInto(editOnA, await exportText(editOnB));
  assert.equal(result.plan.counts.copies, 1);
  assert.deepEqual(editOnA.get(outfit.id)?.slots, { face: 'a2' }, 'this browser\'s version keeps its place');
  const copy = editOnA.live().find(record => record.id !== outfit.id)!;
  assert.deepEqual(copy.slots, { face: 'b' });
  assert.equal(copy.name, 'Look (2)');
  assert.equal(copy.importedFrom?.id, outfit.id);
  // Deleting the copy and importing again does not bring it back.
  editOnA.remove(copy.id);
  await editOnA.flush();
  assert.equal(plan(editOnA, await exportText(editOnB)).changes, false);
});

test('a file from a newer version: unknown fields kept through import and later edits, newer records skipped', async () => {
  const b = browser('b');
  const tab = await b.open();
  const local = tab.create({ name: 'Here', slots: { face: 'h' } })!;
  await tab.flush();
  const fromNewer = JSON.stringify({
    format: LIBRARY_FORMAT, version: 1, build: 'abc1234', exportedAt: new Date(time).toISOString(),
    squads: [{ id: 's1' }],
    outfits: [
      { v: 1, id: 'n1', rev: 3, writer: 'w-new', name: 'Dyed', createdAt: 5, updatedAt: 6, slots: { face: 'd' },
        dyes: { face: '#00ff00' }, lineage: [{ rev: 1, writer: 'w-old', extra: true }], futureFlag: { deep: [1, 2] } },
      { v: 2, id: 'n2', rev: 1, name: 'From the future', slots: 'a different shape entirely' },
    ],
  });
  const p = plan(tab, fromNewer);
  assert.equal(p.counts.added, 1);
  assert.equal(p.counts.newer, 1, 'a newer-schema record is skipped and counted, never cut down');
  const read = readLibraryFile(fromNewer);
  assert.ok(read.ok && read.file.otherParts === 1, 'a part this version cannot read is counted');
  tab.applyImport(p.actions, p.liveBefore);
  await tab.flush();
  let stored = (await storedAll(b.backend)).get('n1')!;
  assert.deepEqual(stored.dyes, { face: '#00ff00' });
  assert.deepEqual(stored.futureFlag, { deep: [1, 2] });
  assert.equal((await storedAll(b.backend)).has('n2'), false);
  // A later visit edits it: the unknown fields stay.
  const later = await b.open();
  later.setContent('n1', { face: 'd2' }, undefined, false);
  await later.flush();
  stored = (await storedAll(b.backend)).get('n1')!;
  assert.deepEqual(stored.dyes, { face: '#00ff00' });
  assert.deepEqual(stored.slots, { face: 'd2' });
  assert.ok(later.get(local.id));
  // A newer file format is refused outright.
  const newerFormat = readLibraryFile(JSON.stringify({ format: LIBRARY_FORMAT, version: 2, outfits: [], somethingElse: {} }));
  assert.equal(newerFormat.ok, false);
  assert.equal(!newerFormat.ok && newerFormat.reason, 'newer-format');
});

test('a cut-short, damaged or foreign file is refused whole and changes nothing', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  for (let i = 0; i < 3; i++) tabA.create({ name: `A${i}`, slots: { face: `${i}` } });
  await tabA.flush();
  const good = await exportText(tabA);
  const tabB = await b.open();
  tabB.create({ name: 'Mine', slots: {} });
  await tabB.flush();
  const before = await storedAll(b.backend);
  const journal = b.storage.keys().slice();

  const cases: [string, string, string][] = [
    ['half-written', good.slice(0, Math.floor(good.length / 2)), 'damaged'],
    ['one byte short', good.trimEnd().slice(0, -1), 'damaged'],
    ['empty', '', 'damaged'],
    ['wrong format', JSON.stringify({ hello: 'world', outfits: [] }), 'not-library'],
    ['a share link list', JSON.stringify([{ id: 'x' }]), 'not-library'],
    ['the same outfit twice', (() => { const f = JSON.parse(good); f.outfits.push(f.outfits[0]); return JSON.stringify(f); })(), 'duplicate'],
    ['outfits not a list', JSON.stringify({ format: LIBRARY_FORMAT, version: 1, outfits: {} }), 'damaged'],
  ];
  for (const [label, text, reason] of cases) {
    const read = readLibraryFile(text);
    assert.equal(read.ok, false, label);
    assert.equal(!read.ok && read.reason, reason, label);
  }
  // One record the merge cannot read (review of PR #159): skipped and counted, the others still import.
  const lateDamage = JSON.parse(good);
  lateDamage.outfits[2].rev = 'three';
  const partly = readLibraryFile(JSON.stringify(lateDamage));
  assert.ok(partly.ok && partly.file.skipped === 1 && partly.file.records.length === 2);
  assert.deepEqual(await storedAll(b.backend), before);
  assert.deepEqual(b.storage.keys(), journal);
  assert.deepEqual(liveNames(tabB), ['Mine']);
});

test('an import that would go past the cap is refused before anything changes; up to the cap it goes ahead', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  for (let i = 0; i < 3; i++) tabA.create({ name: `A${i}`, slots: {} });
  await tabA.flush();
  const text = await exportText(tabA);
  const small = await b.open(4);
  small.create({ name: 'Mine 1', slots: {} });
  small.create({ name: 'Mine 2', slots: {} });
  await small.flush();
  const p = plan(small, text);
  assert.equal(p.overCap, true);
  assert.equal(p.liveAfter, 5);
  assert.deepEqual(liveNames(small), ['Mine 1', 'Mine 2']);
  // Make room: exactly at the cap is fine, nothing evicted.
  small.remove(small.live()[0].id);
  await small.flush();
  const room = plan(small, text);
  assert.equal(room.overCap, false);
  assert.equal(room.liveAfter, 4);
  small.applyImport(room.actions, room.liveBefore);
  assert.equal(small.liveCount(), 4);
});

test('Undo after an import puts everything back, except outfits changed since', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const shared = tabA.create({ name: 'Shared', slots: { face: 'a' } })!;
  await tabA.flush();
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  const extra = (await a.open());
  extra.setContent(shared.id, { face: 'a2' }, undefined, false);
  const added1 = extra.create({ name: 'New 1', slots: {} })!;
  const added2 = extra.create({ name: 'New 2', slots: {} })!;
  await extra.flush();
  const visitB = await b.open();
  const beforeImport = visitB.allRecords().map(r => ({ ...r }));
  const { receipt } = await importInto(visitB, await exportText(extra));
  assert.equal(visitB.liveCount(), 3);
  // The visitor edits one imported outfit before undoing: that edit is kept.
  visitB.rename(added2.id, 'Renamed after import');
  const report = visitB.undoImport(receipt!);
  await visitB.flush();
  assert.deepEqual(report, { undone: 2, changedSince: 1 });
  assert.deepEqual(visitB.get(shared.id)?.slots, { face: 'a' }, 'the updated outfit is as it was');
  assert.notEqual(visitB.get(added1.id)?.deletedAt, undefined, 'an added outfit is deleted (a tombstone)');
  assert.equal(visitB.get(added2.id)?.name, 'Renamed after import');
  const sharedBefore = beforeImport.find(r => r.id === shared.id)!;
  const sharedAfter = visitB.get(shared.id)!;
  for (const key of ['name', 'slots', 'createdAt', 'v'] as const) assert.deepEqual(sharedAfter[key], sharedBefore[key], key);
});

test('a tab killed mid-import is completed from the journal, unknown fields and all', async () => {
  const b = browser('b');
  const tab = await b.open();
  const text = JSON.stringify({ format: LIBRARY_FORMAT, version: 1, outfits: [
    { v: 1, id: 'n1', rev: 2, writer: 'w', name: 'Dyed', createdAt: 5, updatedAt: 6, slots: { face: 'd' }, dyes: { face: '#123456' } },
  ] });
  const p = plan(tab, text);
  tab.applyImport(p.actions, p.liveBefore);
  // Killed before the debounced write.
  assert.equal((await storedAll(b.backend)).size, 0);
  const next = await b.open();
  await next.flush();
  const stored = (await storedAll(b.backend)).get('n1')!;
  assert.deepEqual(stored.dyes, { face: '#123456' });
  assert.equal(stored.rev, 2, 'stored as the file\'s own revision');
  assert.equal(plan(next, text).changes, false);
});

test('a plan made before another change is refused, not applied over it', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  const edit = await a.open();
  edit.setContent(outfit.id, { face: 'file' }, undefined, false);
  await edit.flush();
  const visit = await b.open();
  const p = plan(visit, await exportText(edit));
  assert.equal(p.counts.updated, 1);
  visit.setContent(outfit.id, { face: 'typed meanwhile' }, undefined, false); // after the preview, before confirming
  assert.equal(visit.applyImport(p.actions, p.liveBefore), 'stale');
  assert.deepEqual(visit.get(outfit.id)?.slots, { face: 'typed meanwhile' });
  const again = plan(visit, await exportText(edit));
  assert.equal(again.counts.copies, 1, 'planned again, both versions are kept');
});

test('export writes nothing, and includes deletions and edits still on their way to storage', async () => {
  const inner = new MemoryBackend(true);
  let writes = 0;
  const watched: OutfitBackend = { kind: 'memory', persistent: true, readAll: () => inner.readAll(),
    readMeta: () => inner.readMeta(), update: async (id, fn) => { writes++; return inner.update(id, fn); },
    updateMeta: async fn => { writes++; return inner.updateMeta(fn); } };
  const a = browser('a', watched);
  const tab = await a.open();
  const one = tab.create({ name: 'One', slots: { face: 'a' } })!;
  const two = tab.create({ name: 'Two', slots: {} })!;
  await tab.flush();
  tab.remove(two.id);
  tab.setContent(one.id, { face: 'pending' }, undefined, false); // not flushed yet
  const journal = a.storage.keys().map(key => a.storage.getItem(key));
  writes = 0;
  const { records } = await tab.exportRecords();
  assert.equal(writes, 0, 'nothing written to storage');
  assert.deepEqual(a.storage.keys().map(key => a.storage.getItem(key)), journal, 'nor to the journal');
  const byId = new Map((records as OutfitRecord[]).map(r => [r.id, r]));
  assert.deepEqual(byId.get(one.id)?.slots, { face: 'pending' });
  assert.notEqual(byId.get(two.id)?.deletedAt, undefined);
  const read = readLibraryFile(serializeLibraryFile(records, { build: 'test', now: time }));
  assert.ok(read.ok && read.file.records.length === 2);
});

test('lineage: each visit that edits an outfit adds the revision it started from, one entry per visit, capped', async () => {
  const a = browser('a');
  let tab = await a.open();
  const outfit = tab.create({ name: 'Look', slots: {} })!;
  await tab.flush();
  for (let visit = 0; visit < 30; visit++) {
    tab = await a.open();
    tab.setContent(outfit.id, { face: `v${visit}` }, undefined, false);
    tab.setContent(outfit.id, { face: `v${visit}b` }, undefined, false);
    await tab.flush();
  }
  const lineage = tab.get(outfit.id)!.lineage as { rev: number; writer: string }[];
  assert.equal(lineage.length, 24);
  assert.equal(new Set(lineage.map(entry => entry.writer)).size, 24, 'one entry per writer');
  // A value this version cannot read is never rewritten.
  await a.backend.update(outfit.id, raw => ({ ...(raw as object), lineage: 'some newer format' }));
  const odd = await a.open();
  odd.rename(outfit.id, 'Renamed');
  await odd.flush();
  assert.equal((await storedAll(a.backend)).get(outfit.id)?.lineage, 'some newer format');
});
