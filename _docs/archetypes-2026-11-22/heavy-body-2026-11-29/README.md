# Heavy unblocked in a dry run: the SK_Body_H fresh read (29 Nov 2026)

**Asked by:** the coordinator, 28 Nov:
- read batch b12 (`SK_Body_M` + `SK_Body_H`) on the PC steward's slot, then run the builder dry run;
- if the fresh Medium body is live-equal, send the Heavy row count and the review plan before any captures.

**Status:**
- The read and the dry run are done. Nothing is applied, and nothing writes `public/models`.
- Heavy stays preview-only (`PUBLIC_ARCHETYPES` is Light and Medium).

## Why a read of SK_Body_H alone could not have unblocked it

From `nov17-proof-v1`:
- **`SK_Body_H`:** the package bytes changed on 17 Nov, but the mesh export is identical (`meshJsonIdentical`).
- **`SK_Body_M`:** the mesh export changed. The live Medium body is the 18 Oct read (`62c9f3cb…`).

**What the builder then needs** (`fresh_pair`; the class-body block):
- `SK_Body_H` pairs through proof 1 with the byte-equal 18 Oct `SK_Body_M`.
- Because H is not proven current, a fresh `SK_Body_M` must be live-equal to the live body (proof 1′).
- Proof 1′ tolerates morph differences only.

## The read (batch b12, `light-bulk-v2`)

```
python -I scripts/archetypes/run-light-bulk.py batch --run $M/light-bulk-v2 --plan $M/heavy-body-plan-2026-11-28 --batch 12
```
- The run reused `light-bulk-v2`'s passed control and pins (map `f36b7c4f…`, guard 0).
- **2/2 packages read, 2 GLBs converted, 0 failed,** in 10 s, on 29 Nov at 01:15 UTC.
- **Fresh `SK_Body_M` (`920029d0…`) is live-equal to the live body.**
  - The 17 Nov change is morphs only: `medium_female` moves by up to 3.25 cm and `push_lower_torso` by 0.79 cm.
  - Positions, UVs, normals, indices, joints and weights are identical (`glb_compare.py`).
  - So the live Medium body's feminine morph is up to 3.25 cm behind the game. That is for the S12 lane.
- **Fresh `SK_Body_H` (`c9f66733…`) equals the 18 Oct read under proof 1′,** with no morph difference.

## The dry run on the active index `1eb45412…` (`$M/heavy-body-dryrun`)

**The flags:** the Light patch flags since 26 Nov:
`--staging light-bulk-v3 --staging light-bulk-v2 --live-equal-medium --same-surface-permuted --proven nov17-proof-v1.json --publish-dir reconstructed-archetypes-v1`.

**The Heavy body is proven** through the fresh pair:
- skeleton ×1.15 (measured 1.1499997);
- translation residual 5.3e-7 m;
- rotation difference 1.6e-6;
- the record is `{"body": SK_Body_H, "skeletonScale": 1.15, "boundsOrigin": [0, -1.052422, 96.371369]}`.

**709 Heavy rows join,** plus the 1 Light row `SK_Hologram_IseultPantsHologram_L`, already kitted to 602.

| | |
| --- | --- |
| GLBs | 710, 624 MB; the largest is `SK_Body_H` at 21.5 MB (under the 25 MB file cap) |
| Sources | light-bulk-v2 648, light-bulk-v3 3, season11-staging-20261018 59 |
| Proof 1 (Heavy) | 405 by bytes, 304 live-equal |
| Proof 3 (Heavy) | 602 in order, 107 permuted (3′) |
| Refused Heavy | 156: weights under the 3′ mapping 34, vertex count 32, normals 14, extra non-body joints 13, positions 12, no UV0 bijection 11, not current 7, UV set count 6, other 27 |
| Delta | +710 meshes, the `archetypes.heavy` record, +237 `itemBodyMasks` keys; 0 changed or removed, other top-level fields unchanged |
| Pins | `assets.json` `af01d969…`, `publish-list.tsv` `5ba6c7fd…` |

**Coverage on Heavy** (`light_wave_rank.py --class heavy --index $M/heavy-body-dryrun/assets.json`):
- **32 of 352 presets whole.** Light has 44 on the same index.
- **The starting outfit is not whole.**
  - `SK_Casual_LooseJeans_H` is in.
  - `SK_Casual_BasicTshirt_H` needs the reshaped route: its positions are 4.2 mm off ×1.15 under the 3′ mapping.
  - `SK_Casual_TallSneakers_H` is refused because its vertex count differs. The reshaped route does not take that, so it
    needs a look of its own.
- **The top Heavy blockers:** `SK_Socks_Quarter_H` and `SK_Sneakers_H` (both pass G1 and own-weights in dry runs),
  `SK_Socks_ThighHigh_H` (S12 C3) and `SK_Winter_SkiPants_H` (live Medium reweighted).
- **Body types:** Heavy is offered for Masculine and Feminine, not Androgynous (`BODY_TYPE_ARCHETYPES`).

## Review plan before any apply

1. **Delta and records.**
   - compare-apply-delta;
   - a per-row source census (the 59 rows from the 18 Oct staging carry the 17 Nov proof);
   - the refused list against the census reasons.
2. **Captures on a heavy slot,** Heavy preview against Medium:
   - the starting outfit (as far as it builds), the 5 bar presets, and about 20 items sampled across families;
   - idle and the Tornado Warning kick, front and back;
   - check the head scale and sockets, the hair and the body masks.
3. **The kit to the main-folder session,** one apply or in batches (the coordinator's call), pinned to the then-active
   index.
4. **Then `SK_Casual_BasicTshirt_H`** through the reshaped route (it needs the applied Heavy body), and a look at
   `SK_Casual_TallSneakers_H`.

## Step 1 done (29 Nov): delta, census, refusals

Approved by the coordinator, 29 Nov: step 1 as light work; then ONE steward slot for the G1 and Heavy review captures;
then one Heavy kit to 602 (bulk E: copies, on a steward slot); then T-shirt_H.

- **Delta** (`compare-apply-delta.py`, reviewed active `1eb45412` → `af01d969`): ok. meshesAdded 710, nothing altered
  or removed.
- **Source census of the 709 Heavy rows:** light-bulk-v2 647, light-bulk-v3 3, season11-staging-20261018 59. All 59 18 Oct
  rows carry a 17 Nov proof row with identical package bytes.
- **Accounting:** all 1,081 Heavy class meshes the definitions name are listed exactly once.
  - **709 added.**
  - **156 refused**, by reason as tabled above.
  - **216 skipped:** Medium not in the index 88, Medium changed in the game 88, live Medium reweighted 27, already
    indexed 9, swap conflict 2, sibling not staged 2.

## The capture build and scripts (for the one slot)

- **The combined preview** (`$M/g1-heavy-preview`, read-only, on `1eb45412`): the Light patch flags plus
  `--class-uv-sets` for the 4 G1 rows and their `_H` siblings.
  - The result: Heavy +713 (the 709 plus the 4 G1 `_H`), Light +5 (Iseult and the 4 G1 rows).
  - Pins: `assets.json` `0348a940…`, `publish-list.tsv` `280d5a26…`.
  - **One overlay serves both capture runs.**
- **The G1 run:** [capture.mjs](../light-class-uv-sets-2026-11-28/capture.mjs), 56 shots.
- **The Heavy run:** [capture.mjs](capture.mjs), 180 shots, Heavy against Medium.
  - [outfits.json](outfits.json), from the unflag-bar `outfits.ts`: the starting outfit and the 5 bar presets, idle and
    the kick, front and back.
  - [picks.json](picks.json): 22 items whole on Heavy, two per slot, body-masked ones first, over the starting outfit.
    Idle front and back, the kick front.
- **Together:** 236 shots, about 35–40 minutes, with vite, the overlay and one headless Edge at a time.
