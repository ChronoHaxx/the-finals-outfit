// At the cap, hand edits live only in memory: closing the tab loses all of them.
import '../../../../tests/helpers/load-catalog';
import { MemoryBackend, storageJournal } from '../../../../src/lib/outfit-storage';
import { useBuildStore } from '../../../../src/store/useBuildStore';
import { getItemById } from '../../../../src/lib/catalog';
import { flushSavedOutfits, openFromUrl, randomiseOutfit, startSavedOutfits, useSavedOutfits } from '../../../../src/store/useSavedOutfits';
import { manualScheduler, memoryStorage } from '../../../../tests/helpers/saved-outfits';
const backend = new MemoryBackend(true), storage = memoryStorage();
const visit = async () => { useBuildStore.getState().reset(); await startSavedOutfits({ library: { backend, journal: storageJournal(storage), schedule: manualScheduler().schedule, cap: 1 }, confirm: () => true }); openFromUrl('https://x.test/'); };
await visit();
useBuildStore.getState().unequip('feet'); // hand-made now
randomiseOutfit({ face: 'head-face-01-base' });
useBuildStore.getState().equip(getItemById('attachment-pumpkinhead-hat')!);
const cur = () => JSON.stringify(useSavedOutfits.getState().library!.current);
console.log('on screen:', cur(), 'status', useSavedOutfits.getState().library!.status); await flushSavedOutfits();
console.log('journal keys', storage.keys(), 'stored', backend.records.size);
await visit(); console.log('after reload:', cur(), 'hat', useBuildStore.getState().build.headwear);
