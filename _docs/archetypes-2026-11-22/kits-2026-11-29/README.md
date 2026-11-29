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

**The kit goes to the main-folder session after the A apply.** It's built on the then-active index and checked with
`compare-apply-delta` against `$M/heavy-kit-dryrun`. Heavy stays preview-only (`PUBLIC_ARCHETYPES` is Light and Medium).

## The G1 page

- **Published to the user, private:** <https://claude.ai/artifact/WUFsQDQh76HWimgkqmkVph>. One A/B choice for the four
  class-UV-sets rows, with Light-next-to-Medium shots from the fixed build.
- **What it says:** the 44 → 55 presets count and the unproven wool-sock UV1 note.
- **How to answer:** "G1: A" or "G1: B", to the coordinator or on the board.
