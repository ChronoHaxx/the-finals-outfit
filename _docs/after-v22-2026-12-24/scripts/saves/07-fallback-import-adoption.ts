// IndexedDB hangs for one visit; the visitor imports a backup to get the outfits back and edits one; the next visit
// silently replaces the newer IndexedDB copy.
import { openOutfitStorage } from '../../../../src/lib/outfit-storage';
import { OutfitLibrary } from '../../../../src/lib/outfit-library';
import { memoryStorage, manualScheduler } from '../../../../tests/helpers/saved-outfits';
import { fakeIndexedDB } from './fake-idb';
import { clock, exportText, imp, nz, show, tick } from './common';
const idb = fakeIndexedDB(), local = memoryStorage();
const visit = async () => { const s = await openOutfitStorage({ indexedDB: idb.factory, localStorage: local, sessionStorage: memoryStorage(), timeoutMs: 30 });
  return OutfitLibrary.open({ ...s, channel: undefined, now: () => clock.t, schedule: manualScheduler().schedule }); };
const mon = await visit(); const x = mon.create({ name: 'Look', slots: { face: 'monday' } })!; await mon.flush(); const backup = await exportText(mon); tick();
const tue = await visit(); tue.setContent(x.id, { face: 'monday', top: 'TUESDAY WORK', shoes: 'TUESDAY WORK' }, undefined, false); await tue.flush(); console.log('tuesday', tue.snapshot().backend, show(tue)); tick();
idb.control.hang = true;
const wed = await visit(); console.log('wednesday', wed.snapshot().backend, wed.snapshot().status, 'notice:', wed.snapshot().notice, 'sees', show(wed));
const r = await imp(wed, backup); console.log('import backup', nz(r.p.counts)); tick(); wed.rename(x.id, 'Renamed look'); await wed.flush(); tick();
idb.control.hang = false;
const thu = await visit(); console.log('thursday', thu.snapshot().backend, 'notice:', thu.snapshot().notice, show(thu));
