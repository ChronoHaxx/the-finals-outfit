// The pieces each preset actually puts on (28 Nov 2026): presetSlots over the starting outfit, as the builder does,
// so two pieces in one slot count once. Input to light_wave_rank.py.
// Run: node --import tsx _docs/archetypes-2026-11-22/light-wave2-plan-2026-11-28/worn.ts > <out>/worn.json
import { readFileSync } from "node:fs";
import "../../../tests/helpers/load-catalog";
import { presetSlots, type PresetData } from "../../../src/lib/preset-outfits";
import { startingOutfit } from "../../../src/store/useBuildStore";

const data = JSON.parse(readFileSync(new URL("../../../src/data/preset-outfits.json", import.meta.url), "utf8")) as PresetData;
const start = startingOutfit();
const out = data.outfits.map(o => ({ id: o.id, name: o.name, season: o.season ?? null,
  worn: Object.entries(presetSlots(o, start)).filter(([slot, id]) => id && (start as Record<string, unknown>)[slot] !== id)
    .map(([slot, id]) => ({ slot, id })) }));
process.stdout.write(JSON.stringify(out, null, 1) + "\n");
