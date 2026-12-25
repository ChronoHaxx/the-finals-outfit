// Release review of v22 (24 Dec 2026): ways an import could lose an outfit, each pinned by a test that failed before its
// fix. An Undo is not an edit, a mark counts only at the Undo's own revision, and a backup can bring back a deleted outfit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OutfitLibrary, type ImportReceipt, type OutfitRecord } from '../src/lib/outfit-library';
import { MemoryBackend, storageJournal } from '../src/lib/outfit-storage';
import { planImport, readLibraryFile, serializeLibraryFile } from '../src/lib/outfit-transfer';
import { manualScheduler, memoryStorage } from './helpers/saved-outfits';

let time = 50_000;
const tick = () => { time += 1000; };
function browser(name: string) {
  const backend = new MemoryBackend(true), storage = memoryStorage(); let n = 0;
  return { name, backend, open: () => OutfitLibrary.open({ backend, journal: storageJournal(storage), schedule: manualScheduler().schedule,
    now: () => time, newId: () => `${name}-${++n}` }) };
}
const exportText = async (lib: OutfitLibrary) => serializeLibraryFile((await lib.exportRecords()).records, { build: 'test', now: time });
function plan(lib: OutfitLibrary, text: string, options?: { bringBack?: boolean }) {
  const read = readLibraryFile(text); assert.ok(read.ok);
  return planImport(lib.allRecords(), read.file, lib.cap, options);
}
async function importInto(lib: OutfitLibrary, text: string, options?: { bringBack?: boolean }) {
  const p = plan(lib, text, options), receipt = lib.applyImport(p.actions, p.liveBefore);
  assert.notEqual(receipt, 'stale'); await lib.flush(); tick();
  return { plan: p, receipt: receipt as ImportReceipt };
}
const undo = async (lib: OutfitLibrary, receipt: ImportReceipt) => { lib.undoImport(receipt); await lib.flush(); tick(); };
const edit = async (lib: OutfitLibrary, id: string, face: string) => { lib.setContent(id, { face }, undefined, false); await lib.flush(); tick(); };
const faces = (lib: OutfitLibrary) => lib.live().map(r => r.slots.face).sort();

test('an undone import that added outfits, exported, deletes nothing, and blocks nothing in a third browser', async () => {
  const a = await browser('a').open(), b = await browser('b').open(), c = await browser('c').open();
  for (const face of ['red', 'blue']) a.create({ name: face, slots: { face } }); await a.flush(); tick();
  const original = await exportText(a);
  await undo(b, (await importInto(b, original)).receipt);
  b.create({ name: 'mine', slots: { face: 'mine' } }); await b.flush(); tick();
  const back = await exportText(b), here = plan(a, back);
  assert.deepEqual([here.counts.deleted, here.counts.added], [0, 1]);
  await importInto(a, back); assert.deepEqual(faces(a), ['blue', 'mine', 'red']);
  await importInto(c, back); assert.deepEqual(faces(c), ['mine']);
  await importInto(c, original); assert.deepEqual(faces(c), ['blue', 'mine', 'red'], 'the real outfits can still come');
});

test('an undone update, exported, never sets another browser back: not the one it came from, nor one in between', async () => {
  const a = await browser('a').open(), b = await browser('b').open(), c = await browser('c').open();
  const { id } = a.create({ name: 'Look', slots: { face: 'one' } })!; await a.flush(); tick();
  await importInto(b, await exportText(a));
  await edit(a, id, 'two'); await importInto(c, await exportText(a));
  await edit(a, id, 'three'); a.rename(id, 'New name'); await a.flush(); tick();
  await undo(b, (await importInto(b, await exportText(a))).receipt); assert.deepEqual(faces(b), ['one']);
  const back = await exportText(b);
  for (const [lib, face] of [[a, 'three'], [c, 'two']] as const) {
    assert.equal(plan(lib, back).changes, false); await importInto(lib, back); assert.deepEqual(faces(lib), [face]);
  }
  // An edit after the Undo is real work, and so is what it never contained: both are kept.
  await edit(b, id, 'one, edited'); await importInto(a, await exportText(b));
  assert.deepEqual(faces(a), ['one, edited', 'three']); assert.equal(a.get(id)!.name, 'New name');
});

test('an edit after an Undo by a site that does not know the mark is newer work, and importing the file again keeps it', async () => {
  const a = await browser('a').open(), home = browser('b'), b = await home.open();
  const { id } = a.create({ name: 'Look', slots: { face: 'one' } })!; await a.flush(); tick();
  await importInto(b, await exportText(a)); await edit(a, id, 'two');
  const file = await exportText(a); await undo(b, (await importInto(b, file)).receipt);
  assert.equal(plan(b, file).counts.updated, 1, 'right after the Undo the file still offers its update');
  // The live site of 2 December, or a tab still open from it: every field it doesn't know is written back as it was.
  await home.backend.update(id, raw => { const r = raw as OutfitRecord; return { ...r, rev: r.rev + 1, writer: 'v21', name: 'My rename', slots: { face: 'my later work' }, updatedAt: time }; });
  const later = await home.open(); assert.equal(plan(later, file).changes, false);
  await importInto(later, file); assert.deepEqual(faces(later), ['my later work']); assert.equal(later.get(id)!.name, 'My rename');
  // A mark that does not say which revision the Undo left proves nothing.
  await home.backend.update(id, raw => { const r = raw as OutfitRecord; const { at: _at, ...mark } = r.undoneImport!; return { ...r, undoneImport: mark }; });
  assert.equal(plan(await home.open(), file).changes, false);
});

test('a backup offers an outfit deleted here, unticked, and brings it back when ticked', async () => {
  const a = await browser('a').open();
  const { id } = a.create({ name: 'Look', slots: { face: 'one' } })!; a.create({ name: 'Other', slots: { face: 'other' } }); await a.flush(); tick();
  const backup = await exportText(a); a.remove(id); await a.flush(); tick();
  const offered = plan(a, backup);
  assert.deepEqual([offered.names.bringBack, offered.counts.keptDeleted, offered.counts.keptLocal, offered.changes], [['Look'], 1, 0, false]);
  const { plan: ticked, receipt } = await importInto(a, backup, { bringBack: true });
  assert.equal(ticked.counts.restored, 1); assert.deepEqual(faces(a), ['one', 'other']);
  await undo(a, receipt); assert.deepEqual(faces(a), ['other'], 'and its Undo deletes it again');
});

test('undoing one file and importing an older one brings in the older one', async () => {
  const a = await browser('a').open(), b = await browser('b').open();
  const { id } = a.create({ name: 'Look', slots: { face: 'monday' } })!; await a.flush(); tick();
  const monday = await exportText(a); await edit(a, id, 'tuesday');
  await undo(b, (await importInto(b, await exportText(a))).receipt);
  assert.equal(plan(b, monday).counts.added, 1); await importInto(b, monday); assert.deepEqual(faces(b), ['monday']);
  await importInto(a, await exportText(b)); assert.equal(a.get(id)!.slots.face, 'tuesday', 'and Monday\'s does not travel back over Tuesday\'s');
});

test('two browsers undid the same file: the one that stands further back does not set the other back', async () => {
  for (const last of ['edit', 'delete']) {
    const a = await browser('a').open(), b = await browser('b').open(), c = await browser('c').open();
    const { id } = a.create({ name: 'Look', slots: { face: 'one' } })!; await a.flush(); tick();
    await importInto(b, await exportText(a)); await importInto(c, await exportText(a)); await edit(c, id, 'two');
    await importInto(a, await exportText(c)); if (last === 'edit') await edit(a, id, 'three'); else { a.remove(id); await a.flush(); tick(); }
    const file = await exportText(a);
    for (const lib of [b, c]) await undo(lib, (await importInto(lib, file)).receipt);
    assert.deepEqual([faces(b), faces(c)], [['one'], ['two']]);
    await importInto(c, await exportText(b)); assert.deepEqual(faces(c), ['two'], `after an undone ${last}`);
  }
});

// Three browsers, any order of creating, editing, deleting, exporting, importing (ticked or not), undoing and reopening.
// Every second history is long and about one outfit: fresh files go round, and half the imports are undone at once.
// The test keeps its own books: for every revision, the edits it really contains, those its copy has ever seen, and its
// past: what it contains, plus the deletions it was knowingly brought back over. Work may go only with a deletion of it.
test('random: no import takes work away, whatever was undone where', async () => {
  const seed = Number(process.env.SEED ?? 1), runs = Number(process.env.RUNS ?? 300);
  for (let run = 0; run < runs; run++) {
    let state = seed * 7919 + run; const undoing = run % 2 === 1; const log: string[] = [];
    const rnd = (n: number) => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
    type Book = { has: Set<string>; seen: Set<string>; past: Set<string>; never?: boolean }; // never: only the trace of an undone import
    const books = new Map<string, Book>(), key = (r: { id: string; rev: number; writer?: string }) => `${r.id}|${r.rev}|${r.writer}`;
    const book = (r: OutfitRecord) => { const b = books.get(key(r)); assert.ok(b, `no book for ${key(r)}\n${log.join('\n')}`); return b; };
    const within = (a: Set<string>, b: Set<string>) => [...a].every(x => b.has(x));
    const sites = await Promise.all(['a', 'b', 'c'].map(async name => { const home = browser(`${name}${run}`); return { name, home, lib: await home.open(), undo: undefined as undefined | { receipt: ImportReceipt; before: Map<string, Book> } }; }));
    const gone = new Map<string, Set<string>>(), files: string[] = []; let n = 0, undoNow: (typeof sites)[number] | undefined;
    const why = (text: string) => `run ${run}, seed ${seed}: ${text}\n${log.join('\n')}`;
    for (let step = 0; step < (undoing ? 45 : 28); step++) {
      const now = undoNow, site = now ?? sites[rnd(3)], { lib } = site, live = lib.live(), pick = live[rnd(Math.max(1, live.length))], what = now ? 6 : undoing ? [0, 1, 1, 2, 3, 6, 7, 8, 8, 8, 8, 9][rnd(12)] : rnd(10); undoNow = undefined; tick();
      const change = async (word: string, id: string, act: () => void) => { const old = word === 'new' ? undefined : book(lib.get(id)!); act(); await lib.flush(); const t = `${word}${++n}`; log.push(`${site.name} ${t} ${id}`);
        if (word === 'delete') gone.set(t, new Set(old!.has));
        books.set(key(lib.get(id)!), { has: new Set([...old?.has ?? [], t]), seen: new Set([...old?.seen ?? [], t]), past: new Set([...old?.past ?? [], t]) }); };
      if (what === 0 && live.length < (undoing ? 1 : 3)) { const made = lib.create({ name: `Look ${n}`, slots: { face: `new${n + 1}` } })!; await change('new', made.id, () => {}); }
      else if (what <= 2 && pick) await change('edit', pick.id, () => lib.setContent(pick.id, { face: `edit${n + 1}` }, undefined, false));
      else if (what === 3 && pick) await change('delete', pick.id, () => lib.remove(pick.id));
      else if (what <= 5) { files.push(await exportText(lib)); log.push(`${site.name} exports file ${files.length - 1}`); }
      else if (what === 6 && site.undo) {
        const { receipt, before } = site.undo; site.undo = undefined; log.push(`${site.name} undoes`);
        const mine = receipt.entries.filter(e => { const r = lib.get(e.id); return r && r.rev === e.after.rev && r.writer === e.after.writer; });
        const now = new Map(mine.map(e => [e.id, book(lib.get(e.id)!)])); lib.undoImport(receipt); await lib.flush();
        for (const e of mine) { const old = before.get(e.id), r = lib.get(e.id)!; if (r.rev === e.after.rev) continue;
          books.set(key(r), { has: old?.has ?? new Set(), seen: new Set([...now.get(e.id)!.seen, ...old?.seen ?? []]), past: old?.past ?? new Set(), ...(!old || old.never ? { never: true } : {}) }); }
      } else if (what === 7) { site.lib = await site.home.open(); site.undo = undefined; log.push(`${site.name} reopens`); }
      else if (files.length || undoing) {
        if (undoing && (!files.length || rnd(4))) { const from = sites[rnd(3)]; files.push(await exportText(from.lib)); log.push(`${from.name} exports file ${files.length - 1}`); }
        const f = undoing ? Math.max(0, files.length - 1 - (rnd(4) ? 0 : rnd(4))) : rnd(files.length), bringBack = rnd(3) === 0, p = plan(lib, files[f], { bringBack }), read = readLibraryFile(files[f]); assert.ok(read.ok); if (p.overCap) continue;
        const before = new Map(lib.allRecords().map(r => [r.id, { live: r.deletedAt === undefined, book: book(r) }]));
        log.push(`${site.name} imports file ${f}${bringBack ? ', ticked' : ''}`);
        const receipt = lib.applyImport(p.actions, p.liveBefore); assert.notEqual(receipt, 'stale'); await lib.flush();
        const done = receipt as ImportReceipt;
        p.actions.forEach((action, i) => { const from = book(action.record), r = lib.get(done.entries[i].id)!, was = before.get(r.id)?.book;
          if (action.kind !== 'adopt') books.set(key(r), { has: from.has, seen: new Set([...from.seen, ...was?.seen ?? []]), past: new Set([...from.past, ...was?.past ?? []]) }); });
        const source = new Map(p.actions.map(action => [action.record.id, book(action.record)]));
        for (const [id, was] of before) { const r = lib.get(id)!, now = book(r), isLive = r.deletedAt === undefined;
          const deleted = [...source.get(id)?.past ?? []].some(t => gone.has(t) && within(was.book.has, gone.get(t)!));
          if (was.live) assert.ok(within(was.book.has, now.has) || deleted, why(`${id} lost work`));
          if (was.live && !isLive) assert.ok([...now.has].some(t => t.startsWith('delete')) && !now.never, why(`${id} disappeared without a deletion`));
          if (!was.live && isLive && !was.book.never && !bringBack) assert.ok(within(was.book.has, source.get(id)!.past), why(`${id} came back unasked`)); }
        for (const r of read.file.records) { const theirs = book(r), here = before.get(r.id); if (r.deletedAt !== undefined || theirs.never || (here && within(theirs.has, here.book.seen) && here.live)) continue;
          const mine = lib.get(r.id), held = mine && !book(mine).never && within(theirs.has, book(mine).seen), copy = lib.allRecords().some(x => x.importedFrom && within(theirs.has, books.get(key(x))?.seen ?? new Set()));
          assert.ok((held && (mine.deletedAt === undefined || p.names.bringBack.includes(r.name) || within(theirs.has, book(mine).has))) || copy || p.names.bringBack.includes(r.name), why(`${r.id} from the file was silently left out`)); }
        if (p.actions.length) site.undo = { receipt: done, before: new Map([...before].map(([id, b]) => [id, b.book])) };
        if (undoing && p.actions.length && rnd(2)) undoNow = site;
      }
    }
  }
});
