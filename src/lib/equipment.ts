import { derivedFromCatalog, getCatalogData, getItemById } from './catalog';
import { SLOTS, type Slot } from './slots';

type Selection = Readonly<Partial<Record<Slot, string | null>>>;
// Spanning items: source-declared full-body garments, garments outside Feet whose source Slots take EBodySlot::Shoes
// (the sporty robot legs carry their own feet; policy v2), and body cosmetics whose game paint slots reach beyond
// their site slot (full body paints that take FacePaint too, a body paint in the Tattoos slot; policy v3).
const sourceSlots = derivedFromCatalog(() => {
  const source = getCatalogData().equipmentSlots;
  return { fullBody: new Set([...source.fullBody, ...source.spansShoes, ...source.spansPaint]), occupancy: source.slotsByItem };
});

// Deliberately limited to source-declared spanning garments. Applying every
// source slot as an equipment ban would change existing hair/hat and coat rules.
export function equipmentConflicts(aSlot: Slot, aId: string, bSlot: Slot, bId: string): boolean {
  const { fullBody, occupancy } = sourceSlots();
  if (aSlot === bSlot || (!fullBody.has(aId) && !fullBody.has(bId))) return false;
  // Invalid/unknown link entries must not evict valid selections before filtering.
  if (getItemById(aId)?.slot !== aSlot || getItemById(bId)?.slot !== bSlot) return false;
  return (occupancy[aId] ?? []).some(s => (occupancy[bId] ?? []).includes(s));
}

/** New explicit equip wins. With no history, full-body garments win in stable slot
 * order. A randomiser can protect locked slots before considering new picks. */
export function resolveEquipmentSlots(
  selection: Selection, preferred?: Slot, protectedSlots: ReadonlySet<Slot> = new Set(),
): { slots: Partial<Record<Slot, string>>; removed: Slot[] } {
  const { fullBody } = sourceSlots();
  const rank = (slot: Slot) => slot === preferred ? 0 : protectedSlots.has(slot) ? 1
    : fullBody.has(selection[slot] ?? '') ? 2 : 3;
  const order = [...SLOTS].sort((a, b) => rank(a) - rank(b));
  const accepted: Slot[] = [], removed: Slot[] = [];
  for (const slot of order) {
    const id = selection[slot];
    if (!id) continue;
    if (accepted.some(other => equipmentConflicts(slot, id, other, selection[other]!))) removed.push(slot);
    else accepted.push(slot);
  }
  // Keep stable serialization order regardless of the priority used above.
  const slots: Partial<Record<Slot, string>> = {};
  for (const slot of SLOTS) if (selection[slot] && !removed.includes(slot)) slots[slot] = selection[slot]!;
  return { slots, removed };
}
