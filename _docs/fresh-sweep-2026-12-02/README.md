# Fresh-read sweep: the never-read red items (plan, 3 Dec 2026)

Build, check and review the red items that were added icon-only on 12 Nov and never read from the game files.
The sweep stays local: nothing is merged into the active index, nothing is uploaded, nothing goes to the live site. Anything that
goes into the active index later becomes a kit applied by 602, after the coordinator's check and a go of its own.

## Where the list comes from
- The census (draft PR #154, `_docs/red-census-2026-12-02/`) counted 302 red items, 150 of them never read.
- The fresh read on 2 Dec (CPU lane, root `scripts/generated/fresh-read-2026-12-02/manifest.json`) read those 150 and the
  4 source-gap rows from the current 17 Nov build (patched map v1, f36b7c4f). 153 of 154 have every needed package in the
  build; 0 tool failures, 0 tool hazards.
- The one absent row, the OSPUZE starter helmet, has no definition in the build or in the June dump. It stays red.

## The lists
- `sweep-128.tsv`: the rows the source stage's material gate admits, split into two waves.
  - **Wave A (80):** 77 chest pins and back items, and the 3 source-gap rows (Ape Squad banana, censer, Team Secret blade).
  - **Wave B (48):** 23 mannequin-kit items and props, 19 from Season 12, 3 from Season 11, 3 older.
- `walls-25.tsv`: the rows the material gate refuses, run last as their own list. Each needs its master first:
  `M_Character_Diamond` 17 (league pins), `M_CharacterGlass_02` 3, `M_CharacterGlass_01` 1, `M_Glass_Weapon_01` 1,
  `M_Character_PanningHologram` 2, `M_EyeOcclusion` 1.

## When it starts
- After 602's v22 applies (S12 C3 v2, then rc2) are applied and the coordinator has verified rc2. The source stage then
  pins that index, a7a08a38. A batch built on the older 3d495267 would need its preparers rerun after C3 (205 items, 36
  meshes, 189 materials) and could conflict on shared materials at merge.
- The GPU lane goes to Ned's January render first (from 14:50Z on 3 Dec), then the two applies.

## How each wave runs
- The w152 route: drift check, cohort (`prepare-cohort.mjs`, copied and renamed), then the w82 runner
  (`prepare-attached-batch.py` source, build, gpu, index). In w152 a batch of 68 took about 6-10 minutes through the
  four stages, so each wave fits the steward's 40-minute GPU slot with its review captures.
- Each wave writes `fresh-sweep-<wave>.started` naming the GPU lane, and always a `.done`. It claims the lane only when
  no other GPU-lane job is open, and does not hold it between waves.
- Hot data: `C:\work\the-finals-outfit\fresh-sweep-<wave>\` with a `.workdir.json` (regenerable). Durable outputs: new
  root `public/models/reconstructed-fresh-sweep-<wave>-v1` folders, created only after rc2 is verified. They never touch
  an existing folder, the active index, skin pairs, supported items or any kit or staging folder.
- Review: every built item is judged by reading its full-size render beside its in-game icon.
- After any later merge, the pair census runs, and a failing pair blocks.
- If the PC may be switched off, a wave is not started unless it can finish. A cut-off wave leaves only its own new
  folders, never a half-applied index.

## Result per item (filled in as waves finish)
Each row ends as one of: ready to merge (blue), needs the user (what to decide), or blocked (the reason).

### Wave A (run 3 Dec 23:06-23:36Z on a7a08a38; review 4 Dec): `results-a.tsv`
- **Route:** the w152 route, copied to `_docs/goal-100-2026-10-11/fresh-sweep-a/` (untracked evidence area): drift, cohort, then
  `prepare-attached-batch.py` source, build, gpu, index, per stage (`run-stage.sh`). The index pin a7a08a38 was checked before every stage.
- **Counts:** 80 rows. Drift left out 3 (real definition changes) and the cohort 1 (cloth-sim wrap), so 76 were built.
  - Build: 72 materials, 4 refused (layered emission). GPU: 72 materials, 1,116 cases, max error 1.14e-05, 0 failed.
  - Index: 70 implemented, 6 deferred. Preview `public/models/reconstructed-fresh-sweep-a-preview-v1` (local only, not merged).
- **Review:** each item's icon beside a close chest view, front and back (`review/sheets/`), read in full; close-ups where a sheet
  was not enough. Lower-back items sit on the same hip as the accepted broccoli and melon (`review/control-lowerback.jpg`).
- **Pair census on the preview, before any merge:** 196,874 pairs, 0 failing (`pair-context-preview.json`). Run it again after a merge.
- **Verdicts so far:** 61 ready, 2 need the user (the censer's smoke part, the name badge's colour), 9 blocked, 8 pending close-up
  and base-colour views (queued in the GPU lane after wave B).

