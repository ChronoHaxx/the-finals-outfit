// An edit made while a write that turns out to be a conflict is in flight is dropped from the page.
import { OutfitLibrary, type OutfitBackend } from '../../../../src/lib/outfit-library';
import { OutfitLibrary as V21 } from './v21-outfit-library';
import { MemoryBackend, storageJournal } from '../../../../src/lib/outfit-storage';
import { manualScheduler, memoryStorage } from '../../../../tests/helpers/saved-outfits';
for (const [label, Lib] of [['v22', OutfitLibrary], ['v21', V21 as unknown as typeof OutfitLibrary]] as const) {
  const mem = new MemoryBackend(true), storage = memoryStorage();
  let gate: Promise<void> | undefined;
  const slow = { kind: 'indexeddb', persistent: true, readAll: () => mem.readAll(), readMeta: () => mem.readMeta(), updateMeta: (f: never) => mem.updateMeta(f),
    async update(id: string, fn: never) { await mem.update(id, fn); if (gate) await gate; } } as unknown as OutfitBackend;
  const open = (backend: OutfitBackend, st = storage) => Lib.open({ backend, journal: storageJournal(st), schedule: manualScheduler().schedule });
  const seed = await open(mem); const x = seed.create({ name: 'Look', slots: { face: 'a' } })!; await seed.flush();
  const A = await open(slow), B = await open(mem); A.select(x.id);
  B.setContent(x.id, { face: 'b' }, undefined, false); await B.flush();
  A.setContent(x.id, { face: 'a', hat: '1' }, undefined, false);
  let release!: () => void; gate = new Promise(r => { release = r; });
  const flushing = A.flush(); await new Promise(r => setTimeout(r, 5));
  A.setContent(x.id, { face: 'a', hat: '1', shoes: '2 (last click)' }, undefined, false);
  gate = undefined; release(); await flushing; await A.flush();
  console.log(label, 'tab A holds:', JSON.stringify(A.live().map(r => [r.name, r.slots])));
  console.log(label, 'journal left:', storage.keys());
  const next = await open(mem); console.log(label, 'next visit:', JSON.stringify(next.live().map(r => [r.name, r.slots])), next.snapshot().notice);
}
