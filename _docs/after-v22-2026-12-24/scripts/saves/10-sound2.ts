import { browser, clock, exportText, imp, nz, plan, show } from './common';
for (const skew of [-3e10, 3e10]) { const a = browser('a'), b = browser('b'); clock.t = 5e10; const l = await a.open(); const x = l.create({ name: 'L', slots: { face: '1' } })!; await l.flush();
  const old = await exportText(l); await imp(await b.open(), old); clock.t += skew; const e = await b.open(); e.setContent(x.id, { face: '2' }, undefined, false); await e.flush();
  console.log('skew', skew, 'older file onto newer work:', nz(plan(e, old).counts), 'changes', plan(e, old).changes); }
{ // disk full during an import: kept in the page, said so, lands later
  const a = browser('a'), o = browser('o'); const s = await o.open(); for (let i = 0; i < 5; i++) s.create({ name: 'n' + i, slots: {} }); await s.flush(); const l = await a.open(); const real = a.backend.update.bind(a.backend);
  a.backend.update = async () => { throw Object.assign(new Error('full'), { name: 'QuotaExceededError' }); }; console.warn = () => {};
  await imp(l, await exportText(s)); console.log('full disk', l.snapshot().status, l.live().length, 'stored', a.backend.records.size); a.backend.update = real; await l.flush(); console.log('space again', l.snapshot().status, 'stored', a.backend.records.size); }
{ // two v22 tabs importing the same file at once
  const a = browser('a'), o = browser('o'); const s = await o.open(); s.create({ name: 'n', slots: {} }); await s.flush(); const t = await exportText(s); const [p, q] = [await a.open(), await a.open()];
  await Promise.all([imp(p, t), imp(q, t)]); console.log('two tabs, same file', show(await a.open())); }
