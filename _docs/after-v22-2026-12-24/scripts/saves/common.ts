import { OutfitLibrary, type OutfitBackend } from '../../../../src/lib/outfit-library';
import { MemoryBackend, storageJournal } from '../../../../src/lib/outfit-storage';
import { planImport, readLibraryFile, serializeLibraryFile } from '../../../../src/lib/outfit-transfer';
import { manualScheduler, memoryStorage } from '../../../../tests/helpers/saved-outfits';
import { OutfitLibrary as V21 } from './v21-outfit-library';
export const clock = { t: 1_000_000 };
export const tick = (ms = 1000) => { clock.t += ms; };
export function browser(name: string) {
  const backend = new MemoryBackend(true); const storage = memoryStorage(); let n = 0;
  const opts = (cap?: number) => ({ backend, journal: storageJournal(storage), schedule: manualScheduler().schedule,
    now: () => clock.t, newId: () => `${name}-${++n}`, cap });
  return { backend, storage, open: (cap?: number) => OutfitLibrary.open(opts(cap)),
    openV21: (cap?: number) => V21.open(opts(cap) as never) };
}
export const exportText = async (lib: OutfitLibrary) =>
  serializeLibraryFile((await lib.exportRecords()).records, { build: 'x', now: clock.t });
export function plan(lib: OutfitLibrary, text: string, o?: { bringBack?: boolean }) {
  const r = readLibraryFile(text); if (!r.ok) throw new Error(r.message);
  return planImport(lib.allRecords(), r.file, lib.cap, o);
}
export async function imp(lib: OutfitLibrary, text: string) {
  const p = plan(lib, text); const receipt = p.changes && !p.overCap ? lib.applyImport(p.actions, p.liveBefore) : null;
  if (receipt === 'stale') throw new Error('stale'); await lib.flush(); return { p, receipt };
}
export const nz = (c: object) => Object.fromEntries(Object.entries(c).filter(([, v]) => v));
export const show = (lib: { live(): { name: string; slots: object }[] }) => JSON.stringify(lib.live().map(r => [r.name, r.slots]));
