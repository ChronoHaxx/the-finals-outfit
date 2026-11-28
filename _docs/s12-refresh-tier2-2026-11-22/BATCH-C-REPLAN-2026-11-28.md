# Batch C replan on the post-C2 index (28 Nov 2026)

**Asked by:** the coordinator, 28 Nov. Plan the next batch with `plan-batch-c.py --fresh-reads` on the active index,
keeping the 5 holds, and cover the remaining groups: new UVs, geometry changes, reweight-only and unread.

C0/C0b, Sneakers_M, C1 and C2 are live (release #129). Light is public (#131). The active index is `4043b71f…`:
C2's `d84f89ae…` plus 13 Light rows from the main-folder session's "Light after C1/C2" apply. Medium is unchanged.

## Inputs

| | |
|---|---|
| active index | `4043b71fea35c82829e32501a5d005bba1bf9e4db63226d1544afba5ef8e2366` (2,239 meshes) |
| replan | `replan.sh v16`, fresh proofs on this index; `LISTS=v14base`, `SHIP=ship-masks-v14c.txt` (empty), mask proofs batch A, batch B and v11; `holds: 5`, none moved |
| builder run | `index-v16/assets.json` `50832917…`; morph-only proof `1a569557…` |
| planner | main's `plan-batch-c.py` (#128) with `--fresh-reads c1-reads-v1/meshes.sha256` (all 16 live), `--nov17-proof light-proof1-prime-5e8bc00.tsv`, `--followups light-followups-v2.tsv`, View layout C838D617, mask proof v11, the 5 holds and the cropped-tee exception |
| output | `batchC-plan-v12/` beside this file: `plan.json` `28bf7068…`, `rows.tsv` `15533785…`, `items.tsv` `c6b886c4…` |

The planner names its batch C waves C2, C3 by order. C2 is done, so this record calls them **C3** and **C4**.

## Where it stands

- 2,075 items show a body-type mesh.
- **1,754 are Season 12 throughout now:** 1,750 by the builder's rule, plus the 4 that C1's live 17 Nov reads release.
- **1,549 of those are current with the 17 Nov build.**
- After every planned wave: 2,022 items Season 12 and current. 53 stay mixed: they show a mesh refused on another
  route or a held mesh. The top blockers are TightSinglet (22 items), TechHoodie (10), the held SuitJacket (7) and
  ShirtRolledUpSleeves (5).

## The waves

| Wave | Meshes | What it needs | Items Season 12 | Items current |
|---|---:|---|---:|---:|
| C2 cascade | 5 | mesh-only patch (replan v16), masks proved first | (in "now") | (in "now") |
| C3 | 25 | material run: 99 MIs, 252 textures | +101 | +99 |
| C4 | 35 | material run: 45 MIs, 247 textures | +70 | +70 |
| R | 50 | mesh proofs; 46 reads exist, 4 to extract | +97 | +95 |
| U | 61 | mesh proofs; 50 reads exist, 11 to extract; 9 also need materials (78 MIs, 113 textures) | 0 | +209 |
| held | 5 | nothing: the holds stay | | |

### C2 cascade (from the builder, not a planner wave)

Replan v16 repoints 5 morph-only meshes that the item rule held while their items also showed a C2 mesh:
- `SK_Hologram_AlfaActaPantsRHologram_M` and `SK_Hologram_IseultPantsHologram_M` (no masks);
- `SK_Medieval_GunHolster_M` and `SK_Mexico_MariachiShoes_M` (a body mask and an item mask each);
- `SK_SciFi_KneepadsV2_M` (a body mask).

They need no materials. Before they ship:
- a mask proof for the 5 masks;
- a short capture set.

Replan v16's own patch (`merge-patch-v16.json`, `e2c71ede…`) is only the builder's view; the kit would be built like
the sneakers refresh.

### C3: 25 batch C meshes (new UVs and geometry changes)

- **Surface classes:**
  - UVs changed, geometry within 1 mm: 11;
  - UVs changed, geometry moved: 9;
  - UV sets differ: 3;
  - a new material slot: 1, CombatPants;
  - geometry moved too far to judge: 1, JesterHat.
- **Largest:** BikerJacketHoodie (9 items), LongHoodie (8), Socks_ThighHigh (8), LongCurly (7), CombatPants (7),
  Hoodie (6), DressShoes (6), PufferVest (6).
- **For the View gate:** LongCurly and VaiiyaVestHologram read View fields; PufferVest and JesterHat use a
  non-layered root. The other 21 are layered only.
- **Mesh read:** one stale package, CombatPants. It has a 17 Nov read.
- **Light siblings in the index:** LongCurly, PufferVest, MarinePants, HackerGloves. Light is public now, so the UV
  check must cover each `_L`'s UV sets.

### C4: 35 batch C meshes

- Mostly 1–2 items each: Space suit parts, Pirate pieces, bracelets, socks.
- **`SK_Samurai_GetaShoes_M` pins View lane 183,** which C838D617 does not requalify. It is refused until the lane is
  requalified, so leave it out of the wave.
- **For the View gate:** HoltowJacketHologram and SpaceBrain read View fields; LunarLegCover, CardboardCombatVest and
  ChromeJacket use a non-layered root.
- **Mesh read:** one stale package, MessengerBag. It has no 17 Nov read, so it needs one.
- **Light siblings:** 10.

### R: 50 mesh reads (unread)

- 40 meshes were never read for Season 12, and 10 are stale packages outside batch C. No materials are needed.
- **46 already have a 17 Nov Medium read** in the Light bulk (`scripts/generated/archetypes/light-bulk-v2/source-glb`,
  root). They need only the three proofs, like C1's 16 reads.
- **4 need extracting:** SkiMask, TechJacketHarness, Sport_Glasses, SportsJacketHologramStrip.
- 24 have a Light sibling in the index.

### U: 61 stale packages counted Season 12 (reweight-only and the rest)

These release no item: they are Season 12 already. They make 209 items current with the 17 Nov build.

By the 1′ proof verdict:

| Verdict | Meshes |
|---|---:|
| no 17 Nov read in the 1′ proof | 25 |
| our reweighting: the live Medium's joint indices (**reweight-only**) | 18 |
| UVs changed (these 9 need materials) | 9 |
| indices changed | 5 |
| skin joint names or order changed | 3 |
| positions changed | 1 |

- The 1′ proof predates the full Light bulk: **50 of the 61 now have a read** in `source-glb`, so a fresh proof pass
  shrinks the "no read" row.
- **11 have no read:** the beards and mustaches (head-wrap items), the mouth scarves, LuchadorFaceMask and ShortSkirt.

## Recommended order

1. **The C2 cascade** (5 meshes): kit, mask proof, short captures, apply. It is small and needs no materials.
2. **Proofs for R and U on the existing 17 Nov reads** (96 meshes; read-only CPU work over about 100 GLBs). This sorts
   them into morph-only (admit), reweight review, and UV-changed (material runs) before anything heavy is planned.
3. **C3's material run** (heavy: build and GPU on the PC steward's slot), then UV checks with the 4 Light siblings,
   mask proof, patch and captures, as in C2.
4. **C4** by the same route, without GetaShoes.
5. **One extraction job** for the 16 meshes with no 17 Nov read (4 R, 11 U, MessengerBag). It is heavy E: work.

## Notes

- **The planner's C0 row is a label artifact.** The planner always seeds C0 with the starting T-shirt. The T-shirt
  is already Season 12 (live S12 file, morph-only, morphs unchanged), but `group()` has no "already Season 12" label,
  so its row reads "refused, other route". It unlocks nothing; the same is true in plan v11.
- **Light's own follow-ups** (the 4 reweighted rows and the body-mask choice) are a separate route (`archetypes`
  docs), not part of these waves.
