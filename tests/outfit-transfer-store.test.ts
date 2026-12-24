// Export and import in the builder (4 Dec 2026): the outfit on screen while an import changes or deletes it, Undo from
// the toast, the cap, a preview that went stale, and a full round trip through the store's own export.
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import './helpers/load-catalog';
import { getItemById } from '../src/lib/catalog';
import { MemoryBackend, storageJournal } from '../src/lib/outfit-storage';
import { OutfitLibrary, type OutfitBackend } from '../src/lib/outfit-library';
import { serializeLibraryFile } from '../src/lib/outfit-transfer';
import { useBuildStore } from '../src/store/useBuildStore';
import {
  confirmImport, deleteOutfit, exportSavedOutfits, flushSavedOutfits, newOutfit, openFromUrl, previewImport, renameOutfit,
  startSavedOutfits, stopSavedOutfits, undoImport, useSavedOutfits, type ImportPreview,
} from '../src/store/useSavedOutfits';
import { manualScheduler, memoryStorage } from './helpers/saved-outfits';

const SITE = 'https://chronohaxx.github.io/the-finals-outfit/';
const HAT = 'attachment-pumpkinhead-hat';

let backend: MemoryBackend;

async function visit(options: { backend?: OutfitBackend; cap?: number } = {}) {
  stopSavedOutfits();
  useBuildStore.getState().reset();
  let n = 0;
  await startSavedOutfits({
    library: { backend: options.backend ?? backend, journal: storageJournal(memoryStorage()), schedule: manualScheduler().schedule,
      newId: () => `o-${++n}-${Math.random().toString(36).slice(2, 8)}`, cap: options.cap },
    confirm: () => true,
  });
  openFromUrl(SITE);
}

const state = () => useSavedOutfits.getState();
const names = () => state().library!.outfits.map(record => record.name).sort();
const currentName = () => {
  const current = state().library!.current;
  return current?.kind === 'record' ? state().library!.outfits.find(r => r.id === current.id)?.name : undefined;
};
const ready = (preview: ImportPreview) => { assert.ok(preview.ok, preview.ok ? '' : preview.message); return preview; };

/** A file from another browser, made by the library itself. */
async function otherBrowserFile(make: (lib: OutfitLibrary) => void | Promise<void>, other = new MemoryBackend(true)) {
  let n = 0;
  const lib = await OutfitLibrary.open({ backend: other, schedule: manualScheduler().schedule, newId: () => `x-${++n}` });
  await make(lib);
  await lib.flush();
  return serializeLibraryFile((await lib.exportRecords()).records, { build: 'test', now: Date.now() });
}

beforeEach(() => { backend = new MemoryBackend(true); });

test('import from the panel: a summary first, then the outfits, and one Undo for all of it from the toast', async () => {
  await visit();
  assert.deepEqual(names(), ['Outfit 1']);
  const file = await otherBrowserFile(lib => {
    lib.create({ name: 'Pumpkin', slots: { headwear: HAT } });
    lib.create({ name: 'Plain', slots: {} });
  });
  const preview = ready(previewImport(file, 'from-phone.json'));
  assert.equal(preview.plan.counts.added, 2);
  assert.deepEqual(names(), ['Outfit 1'], 'the preview changes nothing');
  const outcome = confirmImport(preview);
  assert.equal(outcome.kind, 'done');
  assert.deepEqual(names(), ['Outfit 1', 'Pumpkin', 'Plain'].sort());
  assert.equal(currentName(), 'Outfit 1', 'the outfit on screen stays');
  assert.match(state().toast?.message ?? '', /Imported: 2 new/);
  assert.ok(state().lastImport);
  await flushSavedOutfits();
  state().toast!.undo!();
  assert.deepEqual(names(), ['Outfit 1']);
  assert.match(state().toast?.message ?? '', /Import undone/);
  assert.equal(state().lastImport, null);
  assert.equal(undoImport(), null, 'only once');
});

test('an import that deletes the outfit on screen shows another; Undo brings it back', async () => {
  const shared = new MemoryBackend(true);
  // This browser and the other share an outfit (an earlier import); the other browser deletes it later.
  const file = await otherBrowserFile(lib => { lib.create({ name: 'Shared', slots: { headwear: HAT } }); }, shared);
  await visit();
  confirmImport(ready(previewImport(file)));
  await flushSavedOutfits();
  const sharedId = state().library!.outfits.find(r => r.name === 'Shared')!.id;
  const { selectOutfit } = await import('../src/store/useSavedOutfits');
  selectOutfit(sharedId);
  assert.equal(currentName(), 'Shared');
  const deletion = await otherBrowserFile(async lib => { lib.remove(sharedId); }, shared);
  const preview = ready(previewImport(deletion));
  assert.equal(preview.plan.counts.deleted, 1);
  assert.deepEqual(preview.plan.names.deleted, ['Shared']);
  confirmImport(preview);
  assert.deepEqual(names(), ['Outfit 1']);
  assert.equal(currentName(), 'Outfit 1', 'another outfit is on screen');
  undoImport();
  assert.deepEqual(names(), ['Outfit 1', 'Shared']);
});

test('the store refuses an import past the cap and writes nothing', async () => {
  await visit({ cap: 2 });
  const file = await otherBrowserFile(lib => { lib.create({ name: 'A', slots: {} }); lib.create({ name: 'B', slots: {} }); });
  const preview = ready(previewImport(file));
  assert.equal(preview.plan.overCap, true);
  const outcome = confirmImport(preview);
  assert.equal(outcome.kind, 'refused');
  assert.match(outcome.kind === 'refused' ? outcome.message : '', /keeps 2\. Delete 1 outfit/);
  assert.deepEqual(names(), ['Outfit 1']);
  await flushSavedOutfits();
  assert.equal((await backend.readAll()).length, 1);
});

test('a change between the summary and Import gives a fresh summary instead of importing over it', async () => {
  await visit();
  const file = await otherBrowserFile(lib => { lib.create({ name: 'A', slots: {} }); });
  const preview = ready(previewImport(file));
  newOutfit(); // meanwhile
  const outcome = confirmImport(preview);
  assert.equal(outcome.kind, 'stale');
  assert.deepEqual(names(), ['Outfit 1', 'Outfit 2']);
  assert.equal(confirmImport(outcome.kind === 'stale' ? outcome.preview : preview).kind, 'done');
  assert.deepEqual(names(), ['A', 'Outfit 1', 'Outfit 2']);
});

test('round trip through the store: export here, import into an empty browser, then again changes nothing', async () => {
  await visit();
  useBuildStore.getState().equip(getItemById(HAT)!);
  renameOutfit(state().library!.outfits[0].id, 'Hat day');
  newOutfit();
  deleteOutfit(state().library!.outfits.find(r => r.name === 'Outfit 1')?.id ?? '');
  const exported = (await exportSavedOutfits())!;
  assert.ok(exported.outfits >= 1);
  const stored = (await backend.readAll()).length;
  const original = backend;
  backend = new MemoryBackend(true);
  await visit();
  const preview = ready(previewImport(exported.text));
  confirmImport(preview);
  await flushSavedOutfits();
  for (const raw of await original.readAll()) {
    const id = (raw as { id: string }).id;
    assert.deepEqual((await backend.readAll()).find(r => (r as { id: string }).id === id), raw, `record ${id}`);
  }
  assert.equal(stored, (await original.readAll()).length, 'export wrote nothing');
  const again = ready(previewImport(exported.text));
  assert.equal(again.plan.changes, false);
  assert.match((confirmImport(again) as { message: string }).message, /already here/);
});

test('export still works when storage can no longer be read, from what the page holds', async () => {
  await visit();
  const broken: OutfitBackend = { kind: 'memory', persistent: true, readAll: async () => { throw new Error('gone'); },
    readMeta: () => backend.readMeta(), update: (id, fn) => backend.update(id, fn), updateMeta: fn => backend.updateMeta(fn) };
  await visit({ backend: broken });
  const exported = (await exportSavedOutfits())!;
  assert.equal(exported.fromMemory, true);
  assert.equal(exported.outfits, 1);
});
