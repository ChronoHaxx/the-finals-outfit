# Light coverage, wave 2: the plan (28 Nov 2026)

**Asked by:** the coordinator, 28 Nov:
- plan the next Light wave aimed at the bar presets (Medieval bot, Alliance fencer, Cupid, Arena Ready);
- then rank the rest by preset impact;
- say which rows existing reads cover and which need a fresh read.

This is planning only. Nothing here writes an index or `public/models`, and nothing new is read.

## Where it stands

- **The builder on the active index `4043b71f…` returns the same index** (main's builder d226544, the flags of every
  Light patch since 26 Nov, out `$M/light-wave2-build`). Under the current rules there are 0 new rows.
- **The bulk planner** (`plan-light-bulk.py`) finds only 2 rows to read: the Medium siblings not staged.
- **So wave 2 is new rules and the reads still owed.** The remaining reads are not the bottleneck.

**Presets whole on Light**, local index, 352 presets:

| | Presets whole |
| --- | ---: |
| Now (`4043b71f`) | 44 |
| After A, the 2-row own-weights patch | 51 |

How they are counted: [light_wave_rank.py](light_wave_rank.py) over [worn.ts](worn.ts).
- `worn.ts` takes the pieces each preset actually puts on, through the app's own `presetSlots`, so two pieces in one
  slot count once.
- The ranker applies the app's Light gate (`classUnavailableItems`, `src/rig/OutfitPass.ts`). A piece shows when:
  - it is on the source route and every Light part is indexed;
  - or it is a decal or a face cosmetic.
- Faces are left out (35 pieces): their check is the head skin pair.
- **It matches the app on all six outfits of the 28 Nov unflag bar.** The bar's lists are the only check: this is a
  model, not a capture.

## The bar presets

| Preset | Off on Light (live bar) | Why | What lands it |
| --- | --- | --- | --- |
| Cupid (Arena Amorator) | LOVESTRIKER TIGHTS | `winter-skipants-nylon-valentines` needs `SK_Streetwear_UtilityBelt_L` | **Done locally.** It came in the 13-row "Light after C1/C2" apply (`4043b71f`) and goes public with the next release. |
| Alliance fencer | ALLIANCE CARGOS | `SK_Streetwear_TightTechPants_L` | **Done locally**, by the same apply. |
| Alliance fencer | ALLIANCE Helmet | `sport-fencermask-led-alliance` is not on the source route, so Medium shows it through the older catalog path | Medium first: the item has to join the source route (the red-pool waves). It is not a Light read. |
| Arena Ready | LOW SNEAKERS | `starterset-sneakers-leather-blackyellow` wears only `SK_Sneakers_M`, so it needs `SK_Sneakers_L` | **The user's A.** It needs no socks. The own-weights record said otherwise and is corrected. |
| Medieval bot (Bull's Eye Barrel) | CENTER OF ATTENTION, OAKBOUND STRIDE, SPLINTER SPRINTERS, MISSED THE MARK | `meta-bottorso/botlegs/botshoes-wood` and `attachments-arrowmedieval-01` are not on the source route (their Medium meshes are not in the index either) | Medium first, like the helmet. The whole Meta bot family (plain, blackivada, whitevaiiya, wood) is off the route. |

**After A, 3 of the 5 bar presets are whole on Light.** The other 2 wait on Medium work outside the Light lane.

## Wave 2, ranked by preset impact

The table is cumulative: each group assumes the ones above it landed. Rows are listed in
[groups.json](groups.json) and ranked in [wave2-rank.tsv](wave2-rank.tsv).

| Step | Rows | Reads | Presets whole |
| --- | ---: | --- | ---: |
| **A**: own weights, same order (`SK_Sneakers_L`, `SK_StarterSet_TShirt_L`) | 2 | existing | 51 |
| **G1**: class UV sets (a new rule) | 4 | existing | 63 |
| **G2**: own weights under the proof 3′ mapping (a new rule, plus captures) | 35 | existing | 73 |
| **G3**: follows the S12 refreshes of the Mediums (waves C3, C4, R, U) | 65 | existing Light reads | 110 (upper bound) |
| **G4**: fresh reads | 9 | **fresh** | 116 |

### G1: class UV sets (4 rows, existing reads)

Each of these is its Medium's mesh, with the same vertex order and indices. Positions match the ×0.85 Medium within
2.4e-7 m, and normals are identical. Only the UV sets differ ([glb_compare.py](glb_compare.py), on the light-bulk-v2
reads).

| Row | Difference | Presets it alone holds off (after A) | Presets touched |
| --- | --- | ---: | ---: |
| `SK_Socks_Quarter_L` | No UV1, which the Medium has. UV0 islands move by whole tiles (Medium tiles −1 and 1, Light tile 0) within one fp16 step. Weights identical. | 9 | 21 |
| `SK_Ballerina_TutuSkirt_L` | An extra UV1 (tile 0,1); UV0 and weights identical | 3 | 3 |
| `SK_Medieval_DemonFishnet_L` | An extra UV1; UV0 and weights identical | 0 | 2 |
| `SK_Samurai_SwatVestSamurai_L` | Extra UV2 and UV3; UV0, UV1 and weights identical | 0 | 1 |

- **`SK_Socks_Quarter_L` is the top Light blocker.** Its 18 items include the four quarter-sock sneaker colourways.
- **Why the 26 Nov UV-tile census missed it:** that census starts from "no vertex bijection on UV0". These rows fail
  earlier, on "UV sets differ in number". A rerun of the census on `4043b71f` gives the same 23 attempts as 26 Nov, and
  only the two A meshes have the tile pattern.
- **The rule this needs:** the same mesh, positions and skin, with the class adding or dropping UV sets, and whole-tile
  UV0 shifts as in own-weights. Its material gate checks which slot materials read UV1 or the tile index, because the
  class then renders those reads as the game does.
  - On a class with no UV1, the app aliases UV1 to UV0 (`ReconstructedMaterial.ts`).
  - Whether the engine does the same on a mesh with fewer UV sets is **my guess, not checked**.
- **That is a decision for the user**, like own-weights: listed rows only.

### G2: own weights under the proof 3′ mapping (35 rows, existing reads)

The 34 Light rows refused with "weights differ by joint name under the mapping", plus `SK_SciFi_UrbanTechSleeves_L`
(an extra UV1 and a reweight):
- positions, UVs and triangles pair under proof 3′'s bijection;
- only the skin differs: the game's Light reweight, as on the sneakers and the T-shirt.

Today's own-weights route needs the same vertex order, so it cannot take them. Extending it to the 3′ mapping means:
- a builder change, with tests;
- a dry run;
- captures per row, in idle and in emotes that bend the reweighted joints;
- the user's yes per row.

Top rows by preset impact: `SK_Streetwear_VarsityJacket_L` (3 alone), `SK_Casual_Sweater_L` (2) and
`SK_Streetwear_BoilerSuitTorso_L` (1).

### G3: Light follows the Medium refresh (65 rows, existing Light reads)

These are "medium changed in the game" rows whose Medium is in a remaining S12 batch C wave: C3, C4, R or U
(`_docs/s12-refresh-tier2-2026-11-22/batchC-plan/rows.tsv`).
- **Their Light reads exist** (the 17 Nov bulk).
- **They need no Light work.** Once the S12 lane refreshes each Medium, the next Light build proves them by proof 3,
  as the 13 "Light after C1/C2" rows did.
- **110 is an upper bound:** it assumes every Light row then passes.

Top rows:
- `SK_Socks_ThighHigh_L` (C3; 6 alone);
- `SK_Steampunk_VestWithHood_L` (C3; 3 alone);
- `SK_Military_TacticalTrousers_L` (U; 2 alone);
- `SK_Military_TacticalBoots_L` and `SK_Military_TacticalGloves_L` (U; 22 and 17 presets touched).

### G4: fresh reads (9 rows)

- **7 Light reads are not current with the 17 Nov containers** (the package bytes differ): `SK_Streetwear_SkiMask_L`,
  `SK_HighPonytail_Tail_L`, `SK_Casual_ShortSkirt_L`, `SK_Medieval_TechJacketHarness_L`,
  `SK_Space_SpaceCombatTorso_L`, `SK_Streetwear_MessengerBag_L` and `SK_Casual_HeadPhonesAntennaPart_L` (no proof row).
- **2 Medium siblings were never staged:** `SK_Sport_Glasses_L` and `SK_Streetwear_SportsJacketHologramStrip_L`. The
  planner's request list is 6 packages (`$M/light-wave2-plan/requests/b01.json`).
- **The light-fixwave b10 read is done.** It is in `light-bulk-v2/run.json`: 135 packages, nothing missing. Its rows
  still wait on the fix-wave plan's rules (proof 1″, per-wave weight processing), not on a read.
- **The reads run on the root runner,** the main-folder session's E: jobs, in a slot agreed with that session and the PC
  steward.

## Not in wave 2

From [wave2-rank.tsv](wave2-rank.tsv), counted by the presets each group alone holds off (after A):

| Group | Blockers | Presets held off alone | What it needs |
| --- | ---: | ---: | --- |
| Not on the source route on Medium either | 166 | 18 | Medium work: the item joins the source route first (the Meta bots, the LED helmet, `attachments-coin-01`, …) |
| Later routes | 93 | 27 | Reshaped or otherwise different class meshes. Across all 150 refused Light rows, the vertex count differs on 30, the class has extra non-body joints on 13, positions or normals differ on 23, there is no UV0 bijection on 12, and the material slots differ on about 10. They need the reshaped route and new rules, row by row. |
| Fix-wave Mediums | 39 | 11 | The light-fixwave plan: proof 1″ and per-wave weight processing (its b10 read is done) |

## Reproduce

Git Bash, from the worktree root. `$M` is the main checkout's `scripts/generated/archetypes`.
```
python -I <main builder> --models <root>/public/models --staging $M/light-bulk-v3 --staging $M/light-bulk-v2 \
    --live-equal-medium --same-surface-permuted --proven $M/light-bulk-v2/inputs/nov17-proof-v1.json \
    --publish-dir reconstructed-archetypes-v1 --out $M/light-wave2-build
python -I scripts/archetypes/plan-light-bulk.py --report $M/light-wave2-build/report.json --models <root>/public/models \
    --out $M/light-wave2-plan
node --import tsx _docs/archetypes-2026-11-22/light-wave2-plan-2026-11-28/worn.ts > <tmp>/worn.json
MSYS_NO_PATHCONV=1 python -I _docs/archetypes-2026-11-22/light-wave2-plan-2026-11-28/light_wave_rank.py \
    <root>/public/models $M/light-wave2-build/report.json <tmp>/worn.json src/data/items.json <out> \
    [--assume <Light mesh object paths, comma-separated>]
python -I _docs/archetypes-2026-11-22/light-uv-tile-census-2026-11-26/uv-tile-census.py $M/uv-census-2026-11-28 <builder flags>
```
- `MSYS_NO_PATHCONV=1` stops Git Bash from rewriting `/Game/...` paths into Windows paths.
- The census and the build each take about 6 minutes on one core.
- The files saved here:
  - [summary-now.json](summary-now.json) and [summary-after-A.json](summary-after-A.json);
  - [blockers-after-A.tsv](blockers-after-A.tsv) and [presets-after-A.tsv](presets-after-A.tsv).
