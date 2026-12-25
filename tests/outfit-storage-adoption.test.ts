// Release review of v22 (24 Dec 2026): IndexedDB is away for one visit, so outfits go to localStorage, and the next visit
// moves them into IndexedDB. Newest-wins was safe while a localStorage copy could only be a new outfit; since import, a
// backup can put an OLDER copy of a stored outfit there, and an edit then makes it the newest.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OutfitLibrary } from '../src/lib/outfit-library';
import { openOutfitStorage } from '../src/lib/outfit-storage';
import { planImport, readLibraryFile, serializeLibraryFile } from '../src/lib/outfit-transfer';
import { fakeIndexedDB } from './helpers/fake-indexeddb';
import { manualScheduler, memoryStorage } from './helpers/saved-outfits';

test('a backup imported and edited while IndexedDB was away never replaces the newer outfit stored there', async () => {
  const idb = fakeIndexedDB(), local = memoryStorage(); let time = 50_000;
  const visit = async () => { time += 1000; const storage = await openOutfitStorage({ indexedDB: idb.factory, localStorage: local, sessionStorage: memoryStorage(), timeoutMs: 30 });
    return OutfitLibrary.open({ ...storage, channel: undefined, now: () => time, schedule: manualScheduler().schedule }); };
  const looks = (lib: OutfitLibrary) => lib.live().map(r => `${r.name}: ${r.slots.face}`).sort();
  const monday = await visit(); const { id } = monday.create({ name: 'Look', slots: { face: 'monday' } })!; await monday.flush();
  const backup = serializeLibraryFile((await monday.exportRecords()).records, { build: 'test', now: time });
  const tuesday = await visit(); tuesday.setContent(id, { face: 'tuesday' }, undefined, false); await tuesday.flush();

  idb.control.hang = true;
  const away = await visit(); assert.deepEqual(looks(away), [], 'IndexedDB is away');
  const read = readLibraryFile(backup); assert.ok(read.ok);
  const plan = planImport(away.allRecords(), read.file, away.cap); assert.notEqual(away.applyImport(plan.actions, plan.liveBefore), 'stale');
  time += 1000; away.rename(id, 'Renamed'); away.create({ name: 'New', slots: { face: 'new' } }); await away.flush();
  idb.control.hang = false;

  const both = ['Look: tuesday', 'New: new', 'Renamed (2): monday'];
  assert.deepEqual(looks(await visit()), both, 'Tuesday\'s work stays, and so does what was done meanwhile');
  assert.deepEqual(looks(await visit()), both, 'once');
});
