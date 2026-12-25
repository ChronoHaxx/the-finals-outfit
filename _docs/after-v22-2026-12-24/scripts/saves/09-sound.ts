import '../../../../tests/helpers/load-catalog';
import { LIBRARY_FORMAT, readLibraryFile } from '../../../../src/lib/outfit-transfer';
import { MemoryBackend, storageJournal } from '../../../../src/lib/outfit-storage';
import { useBuildStore } from '../../../../src/store/useBuildStore';
import { confirmImport, deleteOutfit, flushSavedOutfits, newOutfit, openFromUrl, previewImport, selectOutfit, startSavedOutfits, undoImport, useSavedOutfits } from '../../../../src/store/useSavedOutfits';
import { manualScheduler, memoryStorage } from '../../../../tests/helpers/saved-outfits';
import { browser, clock, exportText, imp, nz, plan, show, tick } from './common';
{ // clocks: the file's browser runs a year behind, then a year ahead
  for (const skew of [-3e10, 3e10]) { const a = browser('a'), b = browser('b'); clock.t = 5e10; const l = await a.open(); const x = l.create({ name: 'L', slots: { face: '1' } })!; await l.flush();
    await imp(await b.open(), await exportText(l)); clock.t += skew; const e = await b.open(); e.setContent(x.id, { face: '2' }, undefined, false); await e.flush(); clock.t = 5e10 + 1000;
    const l2 = await a.open(); const r = await imp(l2, await exportText(e)); console.log('clock skew', skew, nz(r.p.counts), show(l2), '| old file back:', nz(plan(e, await exportText(l)).counts)); } }
{ // v21 data -> v22 -> v21 -> v22 with an import between; a field nobody knows survives
  const a = browser('a'), o = browser('o'); const old = await a.openV21(); const x = old.create({ name: 'Old', slots: { face: '1', zzz: 'unknown-item' } })!; await old.flush();
  await a.backend.update(x.id, r => ({ ...(r as object), dye: [1] })); const n = await a.open(); n.rename(x.id, 'Named in v22'); await n.flush();
  const ol = await o.open(); ol.create({ name: 'From file', slots: {} }); await ol.flush(); await imp(n, await exportText(ol));
  const back = await a.openV21(); back.setContent(x.id, { face: '2', zzz: 'unknown-item' }, undefined, false); await back.flush();
  const fin = await a.open(); console.log('v21/v22 round trip', show(fin), 'dye kept', JSON.stringify(fin.get(x.id)!.dye), 'v21 file edit counts', nz(plan(fin, await exportText(ol)).counts)); }
{ // store: unknown item, duplicate names, and two deletes in a row share one Undo
  const backend = new MemoryBackend(true); useBuildStore.getState().reset();
  await startSavedOutfits({ library: { backend, journal: storageJournal(memoryStorage()), schedule: manualScheduler().schedule }, confirm: () => true }); openFromUrl('https://x.test/');
  const rec = (id: string, name: string, slots: object) => ({ v: 1, id, rev: 1, writer: 'w', name, createdAt: 1, updatedAt: 1, slots });
  const p = previewImport(JSON.stringify({ format: LIBRARY_FORMAT, version: 1, outfits: [rec('u', 'Outfit 1', { headwear: 'no-such-hat', face: 'head-face-01-base' })] })); if (!p.ok) throw 0;
  confirmImport(p); selectOutfit('u'); useBuildStore.getState().unequip('face'); await flushSavedOutfits();
  console.log('unknown item', (backend.records.get('u')!), useSavedOutfits.getState().missing, 'names', useSavedOutfits.getState().library!.outfits.map(o => o.name));
  newOutfit(); const [a, b] = useSavedOutfits.getState().library!.outfits.map(o => o.id); deleteOutfit(a); const first = useSavedOutfits.getState().toast; deleteOutfit(b); const second = useSavedOutfits.getState().toast;
  console.log('two deletes: toast', first!.message, '->', second!.message, '; live', useSavedOutfits.getState().library!.outfits.length); second!.undo!(); console.log('after the only Undo, live', useSavedOutfits.getState().library!.outfits.length, 'toast', useSavedOutfits.getState().toast);
  // two imports in a row: the first one's Undo is gone
  const q = previewImport(JSON.stringify({ format: LIBRARY_FORMAT, version: 1, outfits: [rec('q', 'Q', {})] })); if (q.ok) confirmImport(q);
  const r = previewImport(JSON.stringify({ format: LIBRARY_FORMAT, version: 1, outfits: [rec('r', 'R', {})] })); if (r.ok) confirmImport(r);
  console.log('undo:', undoImport(), 'again:', undoImport(), useSavedOutfits.getState().library!.outfits.map(o => o.name)); }
{ const t = JSON.stringify({ format: LIBRARY_FORMAT, version: 1, outfits: [] }); console.log('cut', (readLibraryFile(t.slice(0, 30)) as { reason: string }).reason); }
