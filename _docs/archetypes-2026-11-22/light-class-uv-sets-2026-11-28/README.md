# Class-UV-sets route: Light wave 2 G1 (28 Nov 2026)

**Asked by:** the coordinator, 28 Nov (wave 2 step 2): write the G1 rule as a PR behind a listed-rows flag, as
`--own-weights` is, with a dry run. Captures follow on a heavy slot. Then one phone-friendly A/B page for the 4 rows
goes to the user, who picks once for the page.

**Status:**
- This PR has the code, the tests and the dry run. Nothing is applied, and nothing writes `public/models`.
- **Listing a row is the user's yes for it.** Until the user answers, the flag is only used in dry runs.

## The four rows

The [wave 2 plan](../light-wave2-plan-2026-11-28/README.md) found these by vertex-by-vertex comparison. Each is its
Medium's mesh, in the same vertex order and with the same indices:
- positions match the ×0.85 Medium within 2.4e-7 m;
- normals and skin weights are identical;
- only the UV sets differ.

| Light row | UV sets (Medium → Light) | UV0 | Items | Presets held off by it alone (after A) |
| --- | --- | --- | ---: | ---: |
| `SK_Socks_Quarter_L` | 2 → 1: the Light has no UV1 | All 504 vertices move by whole tiles. The Medium's two islands sit in tiles −1 and +1; the Light's both sit in tile 0. | 21 | 9 |
| `SK_Ballerina_TutuSkirt_L` | 1 → 2: an extra UV1 | the same | 3 | 3 |
| `SK_Medieval_DemonFishnet_L` | 1 → 2: an extra UV1 | the same | 2 | 0 |
| `SK_Samurai_SwatVestSamurai_L` | 2 → 4: an extra UV2 and UV3 | the same; UV1 the same | 1 | 0 |

**It is the game's data, not a converter artefact.**
- An old converter wrapped U into 0–1 and dropped UV1. That is the sock's pattern, so I checked the probe's raw export
  (`light-bulk-v2/read-b01/SK_Socks_Quarter_L.mesh.json`).
- **The engine records one UV channel for the Light sock.** `UVChannelData.LocalUVDensities` is `[30.6, 0, 0, 0]`; the
  Medium's is `[36.0, 50.8, 0, 0]`.
- Its UV0 sits in tile 0 in the export itself (0.3469 against the Medium's 1.3467).
- Both meshes were read in the same run with the same converter.

## The rule: `build-archetype-index.py --class-uv-sets NAME[,NAME]`

Only listed rows. For them proof 3 becomes `class_uv_sets_surface`. That is the own-weights proof generalised (a shared
core, `_tile_shift_surface`; own-weights is unchanged):
- **The same mesh:** the same primitives, indices and material slots, in order. Positions within 1e-5 m of the
  class-scaled Medium; normals within 1e-4.
- **The same skin:** weights exact by joint name after u16 quantization. A reweight is the own-weights route's (G2).
  Joints are checked as in own-weights.
- **UV sets may differ in number.**
  - The sets both meshes carry are compared as in own-weights: UV0 a whole-tile shift within one stored half-float step
    with no triangle across two shifts, UV1 within 1/1024, others within 1e-6.
  - The class's extra sets and the Medium's missing ones are recorded.
- **New tiles are allowed and recorded** (`tilesOnlyClass`). Own-weights requires the class tiles to be within the
  Medium's; here the class UVs are served raw, as the game wrote them.
- **Dropped-set readers are recorded, not gated.** Where the class lacks a set, the builder lists every slot material
  (the Medium entry's default and every item override) whose manifest's `requiredUvSets` reads that set.

**The rest is as the other listed routes:**
- the row keeps the Medium's body masks and item masks;
- a side registry naming either mesh refuses it;
- listing a row for two routes stops the build.

**Records:** `report.json` `classUvSets` / `classUvSetsRules`, and `class-uv-sets.tsv`.

**Tests:** 78 OK, 8 new (`ClassUvSetsRule`, `ClassUvSetsInTheBuilder`).
- **Pass:** dropping UV1 with an island moved to a new tile; adding UV1 or UV2.
- **Fail:** a reweight; a sub-tile UV0 error; a triangle across two shifts; a moved vertex; another vertex order; a
  shared UV1 that differs; a renamed slot.
- **Own-weights still refuses a UV set difference.**
- **Builder level:** a listed row joins with the Medium's masks and the dropped-set readers. Unlisted, registry-named and
  reweighted rows stay refused, and a row listed for two routes stops the build.
- **Six guard mutations each fail a test:** the exact weights, listed-only, the registry refusal, the shared-set
  comparison, own-weights' set-count check and the reader record.

## Dry run on the active index `4043b71f…`

Worktree builder, read-only against the main checkout's `public/models`. It used the flags of every Light patch since
26 Nov, plus `--class-uv-sets` with the 4 rows and their `_H` siblings. Out: `$M/class-uv-sets-dryrun`.

- **All 8 pass.** The 4 `_H` rows are then skipped: the Heavy body is not proven.
- **The result:** `assets.json` `5c948c94…`; `publish-list.tsv` `dfff77a9…` (4 rows, from `light-bulk-v2/source-glb`).
- **Against the active index:** +4 meshes, and `itemBodyMasks` gains 6 keys for `SK_Socks_Quarter_L`, each pointing at
  the Medium's mask. Nothing is removed or changed.
- **Presets whole on Light:** 44 → 55 with G1 alone, and 63 with A as well (`light_wave_rank.py`).

**What the materials read** (from the dry run's `droppedSetReaders` and the programs):
- **Quarter socks, cotton (6 materials):** read UV0 only. The program tests the sign of `uv0.x` (`abs`, `0 < u`,
  `u < 0`): on Medium the two socks sit either side of zero, on the Light both on the positive side. That is the game's
  own program on the game's own Light UVs. The captures show what it changes.
- **Quarter socks, wool (2 materials):** `MI_Socks_Quarter_Wool_Gray` and `_White` read UV1, which the Light sock lacks.
  The runtime aliases a missing UV1 to UV0 (`ReconstructedMaterial.ts`).
  - The four items wearing them: `starterset-sneakers-leather-blackpurple`, `-darkgraywhite`, `-skillissue` and
    `mexico-mariachishoes-leather-lawyerblack`.
  - **Whether Unreal feeds UV0 to a material's UV1 on a mesh with one UV set is my belief, not checked.** I recall its
    vertex factories binding the last UV stream for any missing channel, but the engine source wasn't available.
- **The default slot material `MI_Quarter_Quarter` has no manifest in the index.** Every item overrides it.
- **The Tutu, Fishnet and SwatVest materials** read only UV sets the Light carries. The extra sets are unused by them.

## Next

1. **Captures, on a heavy slot.** Each row on Light against Medium, in idle and an emote. The socks: cotton and wool,
   bare-ankle, front and side.
2. **One A/B page for the 4 rows,** for the user: A, list them (with the wool-sock note); B, keep them off.
3. **On A:** the kit goes to the main-folder session, as before.

## 29 Nov: the user's A, and the kit

- **The captures and the page:** captures on the fixed build (#138), and the user's A/B page
  (<https://claude.ai/artifact/WUFsQDQh76HWimgkqmkVph>).
  - The socks under cotton and wool, and the tutu, look as on Medium.
  - The wool sock's UV1 → UV0 alias shows the same ribbing.
- **The user typed "G1: A"** in the archetypes chat: a local apply of the four `_L` rows. Going live is a separate yes.
- **The kit:** `$M/light-g1-build` on active `b5327514`, the index after the A patch. Flags: the Light patch flags plus
  `--class-uv-sets SK_Socks_Quarter_L,SK_Ballerina_TutuSkirt_L,SK_Medieval_DemonFishnet_L,SK_Samurai_SwatVestSamurai_L
  --classes light`.
  - All four pass.
  - Pins: `assets.json` `197731c2…`, `publish-list.tsv` `dfff77a9…`. The list is the same as the 28 Nov dry run's: the
    same four GLBs.
  - +4 meshes and +6 `itemBodyMasks` keys (the socks' Medium masks). No active entry changes. `compare-apply-delta`: ok.
- **On hold:** sent to the main-folder session to wait for the coordinator's go, so it doesn't land in release v20's
  staging without the user's live yes.
- **The `_H` siblings** come with Heavy, later.
