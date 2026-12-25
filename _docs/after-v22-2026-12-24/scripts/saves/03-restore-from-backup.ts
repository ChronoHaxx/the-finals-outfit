// A backup cannot restore an outfit deleted by mistake; and after undoing a newer file, an older one brings nothing.
import { browser, exportText, imp, nz, plan, show, tick } from './common';
{
  const b = browser('b'); const l = await b.open(); const x = l.create({ name: 'Favourite', slots: { face: 'f' } })!; l.create({ name: 'Other', slots: {} }); await l.flush(); tick();
  const backup = await exportText(l); l.remove(x.id); await l.flush(); tick();
  const later = await b.open(); const p = plan(later, backup);
  console.log('deleted by mistake, backup imported:', nz(p.counts), 'changes', p.changes, 'bringBack offered', p.names.bringBack, 'here:', show(later));
}
{
  const a = browser('a'), b = browser('b'); const l = await a.open(); const x = l.create({ name: 'Look', slots: { face: 'monday' } })!; await l.flush(); tick();
  const monday = await exportText(l); l.setContent(x.id, { face: 'tuesday' }, undefined, false); await l.flush(); tick(); const tuesday = await exportText(l);
  const n = await b.open(); const r = await imp(n, tuesday); n.undoImport(r.receipt!); await n.flush(); tick();
  const p = plan(n, monday); console.log('undo tuesday, import monday:', nz(p.counts), 'changes', p.changes, 'here:', show(n), 'bringBack', p.names.bringBack);
}
