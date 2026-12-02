// Texturer cross-check finding 2 and the review of #152 (1 Dec 2026): 55 body and head paint layers sit on the compiled
// tattoo branch (scripts/shader-probe/annotate-paint-branches.py), which BodyDecals blends before the body paint. The
// catalogue schema must keep the field (zod drops what it does not declare), and so must every writer of items.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './helpers/load-catalog';
import { getAllItems, getItemById } from '../src/lib/catalog';

type Layered = { id: string; decal?: { layers: { target: string; branch?: string }[] } | null };
const tattooLayers = (items: readonly Layered[]) =>
  items.flatMap((item) => (item.decal?.layers ?? []).filter((l) => l.branch === 'tattoo').map((l) => `${item.id}/${l.target}`));

test('55 paint layers carry the tattoo branch, in the shipped catalogue and through its schema', () => {
  const shipped = tattooLayers(JSON.parse(readFileSync(new URL('../src/data/items.json', import.meta.url), 'utf8')));
  assert.equal(shipped.length, 55);
  assert.deepEqual(tattooLayers(getAllItems() as readonly Layered[]).sort(), [...shipped].sort(), 'the schema keeps every one');
  assert.ok(shipped.every((key) => key.endsWith('/body') || key.endsWith('/head')), 'only skin and face layers have a branch');
  assert.equal(getItemById('bodycosmetics-bodypaint-techwearsymbols-01')?.decal?.layers[0]?.branch, 'tattoo');
});
