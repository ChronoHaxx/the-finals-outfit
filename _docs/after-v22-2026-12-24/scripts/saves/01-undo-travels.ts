// An Undo of an import, exported, deletes or rolls back the ORIGINAL outfits in the browser they came from.
import { browser, exportText, imp, nz, plan, show, tick } from './common';
{
  console.log('--- A: import added outfits, was undone; that browser is then exported');
  const safari = browser('safari'), home = browser('home');
  const s = await safari.open(); for (const n of ['Red', 'Blue', 'Green']) { s.create({ name: n, slots: { face: n } }); tick(); } await s.flush();
  const h = await home.open(); const r = await imp(h, await exportText(s)); tick();
  console.log('home undo', h.undoImport(r.receipt!)); h.create({ name: 'Made at home', slots: { face: 'h' } }); await h.flush(); tick();
  const back = await exportText(h);
  const s2 = await safari.open(); const p = plan(s2, back);
  console.log('safari preview:', nz(p.counts), 'deleted:', p.names.deleted);
  await imp(s2, back); console.log('safari now has:', show(await safari.open()));
}
{
  console.log('--- B: import updated an outfit, was undone; that browser is then exported');
  const desk = browser('desk'), phone = browser('phone');
  const d = await desk.open(); const x = d.create({ name: 'Look', slots: { face: 'OLD' } })!; await d.flush(); tick();
  await imp(await phone.open(), await exportText(d)); tick();
  const d2 = await desk.open(); d2.setContent(x.id, { face: 'NEW WORK', hat: 'NEW HAT' }, undefined, false); d2.rename(x.id, 'New name'); await d2.flush(); tick();
  const p2 = await phone.open(); const r = await imp(p2, await exportText(d2)); console.log('phone import', nz(r.p.counts)); tick();
  p2.undoImport(r.receipt!); await p2.flush(); console.log('phone after undo:', show(p2)); tick();
  const d3 = await desk.open(); const text = await exportText(p2);
  console.log('desk preview:', nz(plan(d3, text).counts), 'before:', show(d3));
  await imp(d3, text); console.log('desk after:', show(await desk.open()));
}
