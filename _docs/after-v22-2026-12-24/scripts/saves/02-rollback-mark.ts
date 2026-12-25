// v22: import + Undo. Then v21 (rolled back, or an old tab) edits the outfit. Then v22 imports the same file again.
import { browser, exportText, imp, nz, plan, show, tick } from './common';
const other = browser('other'), here = browser('here');
const o = await other.open(); const x = o.create({ name: 'Look', slots: { face: 'v1' } })!; await o.flush(); tick();
await imp(await here.open(), await exportText(o)); tick();
const o2 = await other.open(); o2.setContent(x.id, { face: 'v2 from file' }, undefined, false); await o2.flush(); tick();
const file = await exportText(o2);
const h = await here.open(); const r = await imp(h, file); h.undoImport(r.receipt!); await h.flush(); tick();
const old = await here.openV21(); old.setContent(x.id, { face: 'MY LATER WORK' }, undefined, false); old.rename(x.id, 'My rename'); await old.flush(); tick();
const raw = (await here.backend.readAll())[0] as Record<string, unknown>;
console.log('stored after v21 edit:', JSON.stringify({ rev: raw.rev, undoneImport: raw.undoneImport, slots: raw.slots, name: raw.name }));
const h2 = await here.open(); const p = plan(h2, file);
console.log('v22 preview:', nz(p.counts), 'before:', show(h2));
await imp(h2, file); console.log('after:', show(await here.open()));
// control: the same edit made by v22
const c = browser('c'); await imp(await c.open(), await exportText(await (async () => { const b = browser('z'); const l = await b.open(); l.create({ name: 'q', slots: {} }); await l.flush(); return l; })()));
