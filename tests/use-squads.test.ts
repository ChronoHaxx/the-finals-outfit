// The squad page's actions (src/store/useSquads.ts, 22 Nov 2026): opening the page writes nothing, the first Add makes
// a squad, and deleting the last squad then pressing Undo brings it back whole without leaving a stray empty squad (the
// production checklist run found a replacement "Squad 1" beside the restored one).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryBackend } from '../src/lib/outfit-storage';
import {
  addContestant, builderOutfitSource, deleteSquad, flushSquads, newSquad, startSquads, stopSquads, useSquads,
} from '../src/store/useSquads';
import { archetypesFor, classToBuild } from '../src/lib/archetype';

const source = (face: string) => ({ slots: { face }, name: `Outfit ${face}` });
const snap = () => useSquads.getState().snapshot!;

test('opening the page writes nothing; the first Add makes Squad 1', async () => {
  stopSquads();
  const backend = new MemoryBackend(true);
  await startSquads({ backend });
  assert.equal(snap().current, null);
  assert.equal(snap().squads.length, 0);
  assert.equal((await backend.readAll()).length, 0, 'no record for a visit');
  assert.ok(addContestant(source('a')));
  assert.deepEqual(snap().squads.map(s => s.name), ['Squad 1']);
  assert.equal(snap().contestants[snap().current!].length, 1);
  stopSquads();
});

test('deleting the last squad leaves none; Undo brings it back with its contestants and no stray squad', async () => {
  stopSquads();
  await startSquads({ backend: new MemoryBackend(true) });
  addContestant(source('a'));
  addContestant(source('b'));
  const id = snap().current!;
  const undo = deleteSquad(id);
  assert.equal(snap().current, null);
  assert.equal(snap().squads.length, 0, 'no replacement squad is made');
  assert.ok(undo());
  assert.deepEqual(snap().squads.map(s => s.id), [id]);
  assert.equal(snap().current, id);
  assert.deepEqual(snap().contestants[id].map(c => c.slots.face), ['a', 'b']);
  stopSquads();
});

test('deleting one of two squads selects the other; an Add after deleting the last makes a new one', async () => {
  stopSquads();
  await startSquads({ backend: new MemoryBackend(true) });
  addContestant(source('a'));
  const first = snap().current!;
  assert.ok(newSquad());
  const second = snap().current!;
  assert.notEqual(second, first);
  deleteSquad(second);
  assert.equal(snap().current, first);
  deleteSquad(first);
  assert.equal(snap().current, null);
  assert.ok(addContestant(source('c')));
  assert.equal(snap().squads.length, 1);
  assert.notEqual(snap().current, first);
  assert.deepEqual(snap().contestants[snap().current!].map(c => c.slots.face), ['c']);
  stopSquads();
});

// (2 Dec 2026) Squads ignored the class: "Add the builder's outfit" dropped the archetype of an unsaved outfit, and the
// squad viewer built every contestant as Medium. The class is an outfit field the contestant copies; the viewer builds
// it by the builder's rule (lib/archetype.ts classToBuild).
test("the builder's outfit comes in with its class, and a reload builds that class", async () => {
  stopSquads();
  const backend = new MemoryBackend(true);
  await startSquads({ backend });
  const onScreen = { build: { face: 'a', headwear: null }, bodyType: 'masculine', playerNumber: null, archetype: 'heavy' };
  assert.ok(addContestant(builderOutfitSource(onScreen, { draft: { name: 'Unsaved' } })), 'an unsaved Heavy outfit');
  const record = { id: 'o1', name: 'Saved', slots: { face: 'old' }, archetype: 'medium', dyes: { feet: '#f00' } };
  assert.ok(addContestant(builderOutfitSource({ ...onScreen, build: { face: 'b' }, archetype: 'light' }, { record })),
    'a saved outfit whose class was changed on screen');
  const [heavy, light] = snap().contestants[snap().current!];
  assert.deepEqual(heavy.slots, { face: 'a' }, 'empty slots are left out');
  assert.equal(heavy.archetype, 'heavy');
  assert.equal(light.archetype, 'light', 'what is on screen wins over the record');
  assert.deepEqual(light.slots, { face: 'b' });
  assert.deepEqual(light.dyes, { feet: '#f00' }, 'the record’s other fields still come along');
  assert.deepEqual(light.from, { outfitId: 'o1', name: 'Saved' });
  assert.equal('outfitId' in light, false, 'the source’s own handle is not outfit content');
  await flushSquads();
  stopSquads();

  await startSquads({ backend }); // a reload
  const reloaded = snap().contestants[snap().current!];
  assert.deepEqual(reloaded.map(c => c.archetype), ['heavy', 'light']);
  const everyone = archetypesFor('public');
  assert.deepEqual(reloaded.map(c => classToBuild(c.archetype, everyone)), ['heavy', 'light'], 'built as their class');
  assert.deepEqual(reloaded.map(c => classToBuild(c.archetype, archetypesFor('off'))), ['medium', 'medium'],
    'with ?archetypes=off, Medium as in the builder');
  stopSquads();
});

test('the class to build: the stored one when the visitor may see it, else Medium', () => {
  const everyone = archetypesFor('public');
  assert.equal(classToBuild('heavy', everyone), 'heavy');
  assert.equal(classToBuild('light', everyone), 'light');
  assert.equal(classToBuild(undefined, everyone), 'medium', 'a contestant from before classes');
  assert.equal(classToBuild('ultra', everyone), 'medium', 'a class from a newer site');
  assert.equal(classToBuild('heavy', ['medium', 'light']), 'medium', 'a class this visitor is not offered');
});
