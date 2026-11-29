# Archetype kits, 29 Nov 2026: Iseult, the A patch, Heavy

**The coordinator's order** (29 Nov):
1. The Iseult kit.
2. The A patch, built on the index active after the Iseult apply.
3. Heavy, separately, after its captures.

Every kit passes `--classes`, since #137 merged as b20a3fb.

**The shared flags** (main's builder; `M=scripts/generated/archetypes`):
`--staging $M/light-bulk-v3 --staging $M/light-bulk-v2 --live-equal-medium --same-surface-permuted --proven
$M/light-bulk-v2/inputs/nov17-proof-v1.json --publish-dir reconstructed-archetypes-v1`.

## 1. Iseult: applied

- **The row:** `SK_Hologram_IseultPantsHologram_L`, with `--classes light`. The reason for the flag is in
  [builder-classes-2026-11-29](../builder-classes-2026-11-29/README.md).
- **Reviewed:** on active `1eb45412`, giving `0f0456c9…` / `f4d26ebd…`.
- **Applied:** by the main-folder session. The active index read `0f0456c9…` when the A patch was built, and again at 14:28 UTC.

## 2. The A patch: kit sent, not yet applied

**The user's answer:** "A: use Medium's mask", tapped on the steward's board at 13:03 UTC. It covers a local apply
only; going live needs the user's typed "A, release".

**The build:** `$M/light-a-patch-build` on active `0f0456c9`.
- Flags: the shared ones plus `--own-weights SK_Sneakers_L,SK_StarterSet_TShirt_L --classes light`.
- Pins: `assets.json` `b5327514…`, `publish-list.tsv` `6fa6ec4b…`.

| Row | Own-weights proof | Body mask |
| --- | --- | --- |
| `SK_Sneakers_L` | pass | the Medium's, `reconstructed-starter-sneakers-v1/coverage/SK_Sneakers_M.bodymask.png` |
| `SK_StarterSet_TShirt_L` | pass | the Medium's, `reconstructed-starter-tshirts-v1/coverage/SK_StarterSet_TShirt_M.bodymask.png` |

- **The delta against the active index:** +2 meshes and +1 `itemBodyMasks` key (`SK_Sneakers_L`). No active entry and no
  other top-level field changes. `compare-apply-delta`: ok.
- **The source GLBs** (`light-bulk-v2/source-glb`) match the list: `e2d5bc29…` and `b63c771c…`.
- **The app check in the kit:** Light, the starter outfit with the T-shirt and the sneakers, idle and an emote, front and
  back. No skin through, and no gaps at the neck, wrists or ankles.

## 3. Heavy: reviewed, waits for the A apply and a steward I/O slot

**The build:** `$M/heavy-kit-dryrun` on active `1eb45412`, Heavy only (`--classes heavy`).
- Result: +709 meshes, including `SK_Body_H`.
- The record: `archetypes.heavy = {body SK_Body_H, skeletonScale 1.15, boundsOrigin [0, -1.052422, 96.371369]}`.
- +237 `itemBodyMasks` keys.
- Pins: `assets.json` `f5490e2d…`, `publish-list.tsv` `ae33ccc3…` (709 rows, 598 MB of copies).
- `reviewed-active.json` is the `1eb45412` index.

**It equals the reviewed Heavy dry run** ([heavy-body-2026-11-29](../heavy-body-2026-11-29/README.md)) less the one Light
row, Iseult, which is now applied.

**A moved index doesn't change it.** The same build on `0f0456c9` (`$M/heavy-kit-on-0f04`) makes the reviewed change:
`compare-apply-delta` ok.

**The captures:** reviewed by looking. The head, sockets, hair, back items and body masks are right. The one defect, the
class bodies floating or sinking at idle, is the app's, fixed in #138
([first-clip-scale-2026-11-29](../first-clip-scale-2026-11-29/README.md) once merged).

**Held** (the coordinator, 29 Nov) until release v20 has finished staging. That is after the Tue 1 Dec 21:00 UTC reset,
and until then the active index must carry only `light`. The coordinator says when it's clear. **Then the kit goes to
the main-folder session.** It's built on the then-active index and checked with
`compare-apply-delta` against `$M/heavy-kit-dryrun`. Heavy stays preview-only (`PUBLIC_ARCHETYPES` is Light and Medium).

## The G1 page

- **Published to the user, private:** <https://claude.ai/artifact/WUFsQDQh76HWimgkqmkVph>. One A/B choice for the four
  class-UV-sets rows, with Light-next-to-Medium shots from the fixed build.
- **What it says:** the 44 → 55 presets count and the unproven wool-sock UV1 note.
- **How to answer:** "G1: A" or "G1: B", to the coordinator or on the board.

## G2 probe: which own-weights rows pass the existing rule (dry run only)

**What ran:** the 35 G2 rows from the [wave 2 plan](../light-wave2-plan-2026-11-28/README.md), all listed for
`--own-weights` with `--classes light`, on active `0f0456c9` (`$M/g2-ownweights-probe`). Nothing is kitted. Listing a
row stays the user's yes for it.

| Verdict | Rows |
| --- | ---: |
| **pass** (same vertex order; weights recorded; Medium masks) | **11** |
| indices differ (vertex order: needs the own-weights rule under the 3′ mapping, a new rule) | 14 |
| joints listed on one side only are not body-skeleton bones | 5 |
| weighted class joints the Medium skin does not list | 3 |
| a weighted joint is not at the ×0.85 skeleton (`SK_SciFi_FoxTail_L`, 0.40 mm) | 1 |
| UV set count differs (`SK_SciFi_UrbanTechSleeves_L`: a G1-type row) | 1 |

**The 11 that pass:**
- `SK_Casual_Sweater_L`, `SK_Casual_Tshirt_L`;
- `SK_Halloween_VampireCapelet_L`, `SK_Medieval_KnightCape_L`;
- `SK_Military_WaistPouches_L`, `SK_SciFi_PantswithStraps_L`;
- `SK_Space_SpacePilotHipRadioUltimate_L`, `SK_Space_SpaceSoldierBandolier_L`;
- `SK_Streetwear_BoilerSuitTorso_L`, `SK_Streetwear_TechBoots_L`, `SK_Streetwear_TechPants_L`.

**Coverage** (`light_wave_rank.py`, on the A patch's result `b5327514`): whole Light presets go from 51 to **55** with
the 11 assumed in.

**Next, the same way as G1:** captures of the 11 on a heavy slot, then one page for the user grouped by family. The
14 vertex-order rows wait for the new rule.
