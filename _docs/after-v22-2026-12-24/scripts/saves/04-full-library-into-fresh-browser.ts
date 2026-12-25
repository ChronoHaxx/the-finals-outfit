// 100 outfits exported on one browser cannot be imported into a fresh one: its own untouched starter counts.
import '../../../../tests/helpers/load-catalog';
import { MemoryBackend, storageJournal } from '../../../../src/lib/outfit-storage';
import { OutfitLibrary } from '../../../../src/lib/outfit-library';
import { serializeLibraryFile } from '../../../../src/lib/outfit-transfer';
import { useBuildStore } from '../../../../src/store/useBuildStore';
import { confirmImport, deleteOutfit, openFromUrl, previewImport, startSavedOutfits, useSavedOutfits } from '../../../../src/store/useSavedOutfits';
import { manualScheduler, memoryStorage } from '../../../../tests/helpers/saved-outfits';
const src = await OutfitLibrary.open({ backend: new MemoryBackend(true), schedule: manualScheduler().schedule });
for (let i = 0; i < 100; i++) src.create({ name: `Look ${i}`, slots: { face: 'head-face-01-base' } });
const text = serializeLibraryFile((await src.exportRecords()).records, { build: 'x', now: Date.now() });
useBuildStore.getState().reset();
await startSavedOutfits({ library: { backend: new MemoryBackend(true), journal: storageJournal(memoryStorage()), schedule: manualScheduler().schedule }, confirm: () => true });
openFromUrl('https://chronohaxx.github.io/the-finals-outfit/');
const names = () => useSavedOutfits.getState().library!.outfits.map(o => `${o.name} rev${o.rev} generated=${o.generated}`);
const attempt = () => { const p = previewImport(text); if (!p.ok) throw 0; return confirmImport(p); };
console.log('fresh browser holds', names()); console.log(attempt());
deleteOutfit(useSavedOutfits.getState().library!.outfits[0].id);
console.log('followed the advice (deleted it):', names()); console.log(attempt());
