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

// ----------------------------------------------------------------------------------------------------------------
// Finding 2: a deleted outfit could come back when nothing proves which came first. The deletion is kept by default; an
// unticked "bring back" choice lists those outfits, and ticking it restores them.

test('review 2: a deletion whose order is unproven stays deleted unless the visitor ticks bring back', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const file = await exportText(tabA);
  // This browser has the outfit, then deletes it in a tab that records no lineage (an older version of the site).
  const tabB = await b.open();
  await importInto(tabB, file);
  await b.backend.update(outfit.id, raw => ({ ...(raw as object), rev: 9, writer: 'old-tab', deletedAt: time, updatedAt: time }));
  const visit = await b.open();
  const kept = plan(visit, file);
  assert.equal(kept.counts.restored, 0, 'not brought back by default');
  assert.equal((kept.counts as { keptDeleted?: number }).keptDeleted, 1);
  assert.deepEqual((kept.names as { bringBack?: string[] }).bringBack, ['Look'], 'offered by name');
  assert.equal(kept.changes, false);
  const ticked = plan(visit, file, { bringBack: true });
  assert.equal(ticked.counts.restored, 1);
  visit.applyImport(ticked.actions, ticked.liveBefore);
  assert.equal(visit.get(outfit.id)?.deletedAt, undefined, 'ticked: it comes back');
  assert.ok(visit.get(outfit.id)!.rev > 9, 'as a new revision past the deletion');
});

test('review 2: a deletion proven older than the file\'s edit still loses to the edit, no tick needed', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const outfit = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  // B gets it and deletes it; A gets the deletion, brings the outfit back by hand and edits it; B imports that.
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  const deleteOnB = await b.open();
  deleteOnB.remove(outfit.id);
  await deleteOnB.flush();
  const onA = await a.open();
  await importInto(onA, await exportText(deleteOnB));
  assert.ok(onA.undelete(outfit.id));
  onA.setContent(outfit.id, { face: 'edited after the deletion' }, undefined, false);
  await onA.flush();
  const back = plan(await b.open(), await exportText(onA));
  assert.equal(back.counts.restored, 1);
  assert.equal(back.actions.length, 1);
});

// ----------------------------------------------------------------------------------------------------------------
// Finding 3: Undo stranded imported outfits. An Undo now marks what it undid, so importing that file again brings it
// in again (as a new revision, never a rev going backwards), in this visit or after a reload.

async function twoBrowsersWithShared() {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const shared = tabA.create({ name: 'Shared', slots: { face: 'a' } })!;
  await tabA.flush();
  const tabB = await b.open();
  await importInto(tabB, await exportText(tabA));
  return { a, b, shared };
}

test('review 3: importing a file again after undoing it adds its outfits again, past the undo', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const one = tabA.create({ name: 'One', slots: { face: '1' } })!;
  tabA.create({ name: 'Two', slots: { face: '2' } });
  await tabA.flush();
  const file = await exportText(tabA);
  const tabB = await b.open();
  const { receipt } = await importInto(tabB, file);
  tabB.undoImport(receipt!);
  await tabB.flush();
  const undoneRev = tabB.get(one.id)!.rev;
  const reloaded = await b.open(); // the Undo itself is gone after a reload; the file still works
  const again = plan(reloaded, file);
  assert.equal(again.counts.added, 2, 'shown as new again');
  assert.equal(again.counts.keptLocal, 0, 'never "newer here" when the only newer thing is an Undo');
  reloaded.applyImport(again.actions, again.liveBefore);
  await reloaded.flush();
  assert.equal(reloaded.liveCount(), 2);
  assert.ok(reloaded.get(one.id)!.rev > undoneRev, 'a new revision past the undo, never backwards');
  assert.deepEqual(reloaded.get(one.id)!.slots, { face: '1' });
  assert.equal(plan(reloaded, file).changes, false, 'and a third import is a no-op');
});

test('review 3: importing a file again after undoing its update applies the update again', async () => {
  const { a, b, shared } = await twoBrowsersWithShared();
  const editA = await a.open();
  editA.setContent(shared.id, { face: 'from a' }, undefined, false);
  await editA.flush();
  const file = await exportText(editA);
  const tabB = await b.open();
  const { plan: first, receipt } = await importInto(tabB, file);
  assert.equal(first.counts.updated, 1);
  tabB.undoImport(receipt!);
  await tabB.flush();
  assert.deepEqual(tabB.get(shared.id)!.slots, { face: 'a' });
  const again = plan(await b.open(), file);
  assert.equal(again.counts.updated, 1, 'offered again as an update');
  assert.equal(again.counts.keptLocal, 0);
});

test('review 3: importing a file again after undoing a copy makes the copy again', async () => {
  const { a, b, shared } = await twoBrowsersWithShared();
  const editA = await a.open();
  editA.setContent(shared.id, { face: 'from a' }, undefined, false);
  await editA.flush();
  const editB = await b.open();
  editB.setContent(shared.id, { face: 'from b' }, undefined, false);
  await editB.flush();
  const file = await exportText(editA);
  const { plan: first, receipt } = await importInto(editB, file);
  assert.equal(first.counts.copies, 1);
  editB.undoImport(receipt!);
  await editB.flush();
  assert.equal(plan(await b.open(), file).counts.copies, 1);
});

test('review 3: an edit made after undoing an import is never overwritten by importing that file again', async () => {
  const { a, b, shared } = await twoBrowsersWithShared();
  const editA = await a.open();
  editA.setContent(shared.id, { face: 'from a' }, undefined, false);
  await editA.flush();
  const file = await exportText(editA);
  const tabB = await b.open();
  const { receipt } = await importInto(tabB, file);
  tabB.undoImport(receipt!);
  tabB.setContent(shared.id, { face: 'typed after the undo' }, undefined, false);
  await tabB.flush();
  const later = await b.open();
  const again = plan(later, file);
  assert.equal(again.counts.updated, 0, 'not applied over the later edit');
  assert.equal(again.counts.keptLocal, 1, 'a real edit after the undo: newer here is true');
  assert.equal(again.changes, false);
  assert.deepEqual(later.get(shared.id)!.slots, { face: 'typed after the undo' });
});

// ----------------------------------------------------------------------------------------------------------------
// Finding 4: after a two-tab race the fork of an imported record had no importedFrom, so the next import of the same
// file copied it again.

test('review 4: an imported update that loses a two-tab race is kept as a copy that a second import recognises', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const look = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  await importInto(await b.open(), await exportText(tabA));
  const editA = await a.open();
  editA.setContent(look.id, { face: 'from a' }, undefined, false);
  await editA.flush();
  const file = await exportText(editA);
  const tab1 = await b.open(), tab2 = await b.open();
  const p = plan(tab1, file);
  assert.equal(p.counts.updated, 1);
  tab1.applyImport(p.actions, p.liveBefore); // not written yet...
  tab2.setContent(look.id, { face: 'tab 2 meanwhile' }, undefined, false);
  await tab2.flush(); // ...when the other tab writes first
  await tab1.flush();
  const fork = tab1.live().find(record => record.id !== look.id);
  assert.ok(fork, 'the import kept as a copy');
  assert.deepEqual(fork!.importedFrom, { id: look.id, rev: editA.get(look.id)!.rev, writer: editA.get(look.id)!.writer });
  const again = plan(await b.open(), file);
  assert.equal(again.counts.copies, 0, 'not copied a second time');
});

test('review 4: a brought-back outfit that loses a two-tab race is kept as a copy that a second import recognises', async () => {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const look = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  const file = await exportText(tabA);
  await importInto(await b.open(), file);
  await b.backend.update(look.id, raw => ({ ...(raw as object), rev: 9, writer: 'old-tab', deletedAt: time }));
  const tab1 = await b.open(), tab2 = await b.open();
  const p = plan(tab1, file, { bringBack: true });
  assert.equal(p.counts.restored, 1);
  tab1.applyImport(p.actions, p.liveBefore);
  assert.ok(tab2.undelete(look.id));
  tab2.rename(look.id, 'Undeleted in tab 2');
  await tab2.flush();
  await tab1.flush();
  const fork = tab1.live().find(record => record.id !== look.id);
  assert.ok(fork, 'the brought-back version kept as a copy');
  assert.equal(fork!.importedFrom?.id, look.id);
  assert.equal(fork!.importedFrom?.rev, tabA.get(look.id)!.rev, 'naming the file\'s revision, not the merge revision');
  assert.equal(plan(await b.open(), file, { bringBack: true }).counts.copies, 0);
});

// ----------------------------------------------------------------------------------------------------------------
// Finding 5: deleted outfits travel in the file (so they stay deleted elsewhere), and the export now says so.

test('review 5: the export message says the file also carries deleted outfits, and why', async () => {
  await import('./helpers/load-catalog');
  const store = await import('../src/store/useSavedOutfits') as Record<string, unknown>;
  const message = store.exportMessage as ((result: { outfits: number; deleted: number; fileName: string; fromMemory: boolean }) => string) | undefined;
  assert.equal(typeof message, 'function');
  assert.equal(message!({ outfits: 3, deleted: 2, fileName: 'f.json', fromMemory: false }),
    'Saved 3 outfits and 2 deleted ones (kept so they stay deleted) to f.json.');
  assert.equal(message!({ outfits: 1, deleted: 1, fileName: 'f.json', fromMemory: false }),
    'Saved 1 outfit and 1 deleted one (kept so it stays deleted) to f.json.');
  assert.equal(message!({ outfits: 2, deleted: 0, fileName: 'f.json', fromMemory: false }), 'Saved 2 outfits to f.json.');
});

// ----------------------------------------------------------------------------------------------------------------
// Protections no test pinned (review of PR #159): each test below fails if its protection is removed. All work over an
// EXISTING record here, where a normal merge would keep the stored copy's unknown fields and drop the file's.

/** B holds Look with a field only it has; A's later revision of Look carries a field only A has. */
async function existingRecordSetup() {
  const a = browser('a'), b = browser('b');
  const tabA = await a.open();
  const look = tabA.create({ name: 'Look', slots: { face: 'a' } })!;
  await tabA.flush();
  await importInto(await b.open(), await exportText(tabA));
  await b.backend.update(look.id, raw => ({ ...(raw as object), localOnly: { from: 'b' } }));
  const editA = await a.open();
  editA.setContent(look.id, { face: 'from a' }, undefined, false);
  await editA.flush();
  await a.backend.update(look.id, raw => ({ ...(raw as object), fileOnly: { from: 'a' } }));
  const file = await exportText(await a.open());
  const fileRecord = (JSON.parse(file).outfits as { id: string }[]).find(r => r.id === look.id)!;
  return { a, b, look, file, fileRecord };
}

test('protection: an imported update is stored exactly as in the file, over an existing record', async () => {
  const { b, look, file, fileRecord } = await existingRecordSetup();
  const tab = await b.open();
  const { plan: p } = await importInto(tab, file);
  assert.equal(p.counts.updated, 1);
  assert.deepEqual(await stored(b.backend, look.id), fileRecord, 'the file\'s fields, and only those');
});

test('protection: a tab killed mid-import replays the update exactly as in the file, over an existing record', async () => {
  const { b, look, file, fileRecord } = await existingRecordSetup();
  const tab = await b.open();
  const p = plan(tab, file);
  tab.applyImport(p.actions, p.liveBefore); // killed before the write
  const next = await b.open();
  await next.flush();
  assert.deepEqual(await stored(b.backend, look.id), fileRecord);
});

test('protection: a copy kept because both changed keeps the file\'s unknown fields', async () => {
  const { b, look, file } = await existingRecordSetup();
  const tab = await b.open();
  tab.setContent(look.id, { face: 'changed on b too' }, undefined, false);
  await tab.flush();
  const { plan: p } = await importInto(tab, file);
  assert.equal(p.counts.copies, 1);
  const copy = tab.live().find(record => record.id !== look.id)!;
  assert.deepEqual((await stored(b.backend, copy.id))!.fileOnly, { from: 'a' });
  assert.equal((await stored(b.backend, copy.id))!.localOnly, undefined, 'and nothing of the copy here');
});

test('protection: Undo puts the old record back exactly, every field, over the import', async () => {
  const { b, look, file } = await existingRecordSetup();
  const tab = await b.open();
  const before = { ...(await stored(b.backend, look.id))! };
  const { receipt } = await importInto(tab, file);
  tab.undoImport(receipt!);
  await tab.flush();
  const after = (await stored(b.backend, look.id))!;
  assert.deepEqual(after.localOnly, { from: 'b' }, 'the field only this browser had is back');
  assert.equal(after.fileOnly, undefined, 'the file\'s field is gone');
  for (const key of ['name', 'slots', 'createdAt', 'v', 'labels']) assert.deepEqual(after[key], before[key], key);
});

test('protection: a record written back after storage was cleared under an open tab keeps its unknown fields', async () => {
  const a = browser('a');
  const tab = await a.open();
  const look = tab.create({ name: 'Look', slots: {} })!;
  await tab.flush();
  await a.backend.update(look.id, raw => ({ ...(raw as object), dyes: { face: '#abcdef' } }));
  const open = await a.open();
  a.backend.records.clear(); // site data cleared while the tab is open
  await open.refresh();
  await open.flush();
  assert.deepEqual((await stored(a.backend, look.id))?.dyes, { face: '#abcdef' });
});

// ----------------------------------------------------------------------------------------------------------------
// Browser check (5 Dec): Undo of a brought-back outfit stranded it. The Undo's mark named the merge revision this tab
// wrote, not the file's revision, so importing the same file again read the Undo as newer work.

test('review 6: after undoing a brought-back outfit, the same file offers it again, unticked, also after undoing that', async () => {
  const b = browser('b');
  const tab = await b.open();
  tab.create({ name: 'Outfit 1', slots: { face: '1' } });
  const two = tab.create({ name: 'Outfit 2', slots: { face: '2' } })!;
  await tab.flush();
  tab.remove(two.id);
  await tab.flush();
  // The browser repro: the export edited so Outfit 2 is live, from another browser, with no lineage.
  const edited = JSON.parse(await exportText(tab));
  const record = edited.outfits.find((r: { id: string }) => r.id === two.id);
  delete record.deletedAt; delete record.lineage;
  Object.assign(record, { rev: 5, writer: 'other-browser-test' });
  const file = JSON.stringify(edited);

  const visit = await b.open();
  assert.deepEqual(plan(visit, file).names.bringBack, ['Outfit 2'], 'offered, unticked');
  const ticked = plan(visit, file, { bringBack: true });
  assert.equal(ticked.counts.restored, 1);
  const first = visit.applyImport(ticked.actions, ticked.liveBefore);
  assert.notEqual(first, 'stale');
  await visit.flush();
  visit.undoImport(first as Exclude<typeof first, 'stale'>);
  await visit.flush();
  assert.notEqual(visit.get(two.id)?.deletedAt, undefined, 'undone: deleted again');

  for (const round of ['after undoing the bring-back', 'after undoing the re-import']) {
    const again = await b.open(); // after a reload too
    const offer = plan(again, file);
    assert.equal(offer.counts.keptLocal, 0, `${round}: never "newer here" when only an Undo is newer`);
    // It was brought back and that was undone: it stays deleted unless asked for again (release review, 24 Dec 2026).
    assert.deepEqual([offer.names.bringBack, offer.counts.keptDeleted, offer.changes], [['Outfit 2'], 1, false], `${round}: offered, unticked`);
    const p = plan(again, file, { bringBack: true });
    assert.equal(p.counts.restored, 1, `${round}: ticked, it comes back`);
    const receipt = again.applyImport(p.actions, p.liveBefore);
    assert.notEqual(receipt, 'stale');
    await again.flush();
    assert.equal(again.get(two.id)?.deletedAt, undefined, `${round}: back`);
    assert.deepEqual(again.get(two.id)?.slots, { face: '2' });
    again.undoImport(receipt as Exclude<typeof receipt, 'stale'>);
    await again.flush();
  }
});
