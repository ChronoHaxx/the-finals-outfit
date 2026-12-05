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
- **Diagnostic views** (GPU lane, 4 Dec 23:34:20-23:36:49Z): lit and base colour at temporal=0 for the pins (`review/diag-base-1.jpg`,
  `review/diag-base-2.jpg`), a side view of the discs (`review/diag-side-hands.jpg`) and both hands for the rings (`review/diag-rings-zoom.jpg`).
- **Final verdicts (5 Dec): 64 ready, 5 need the user, 11 blocked.**
  - Need the user: the censer (may its base smoke part be dropped?), the name badge (orange render, yellow icon), the gold and silver
    sport medals (metal reading pale with a faithful base colour, so purple under decision #3: merge as purple or hold?), the strawberry
    plushie (crimson material, hot-pink icon).
  - Blocked: the coin and the sports medal (a wedge of the disc is hidden: centred pivot, face only 2.4 mm in front of the socket, so the
    default T-shirt pokes through), 4 layered-emission programs (two bananas, two flashlights) plus the Team Secret katana, 3 drifted
    definitions (binoculars, Anubis collar, sci-fi knight helmet) and 1 cloth wrap (elegant knight legs).

### Wave B (gpu, index and captures 4 Dec 23:27:34-23:34:15Z on a7a08a38; review 5 Dec): `results-b.tsv`
- **Route:** the same, copied to `_docs/goal-100-2026-10-11/fresh-sweep-b/`. Drift: 47 identical; meta-bot-alfaacta differs in Slots only and
  was admitted as neutral. The cohort left out the vampire dress (proxy wrap without evidence), so 47 were built.
  - Build: 46 materials pass, 9 sections refused (5 layered emission, 4 masked-discard reads). GPU: 46 materials, 978 cases, max error
    1.14e-05, 0 failed. Index: 37 implemented, 10 deferred. Preview `public/models/reconstructed-fresh-sweep-b-preview-v1` (local only).
- **Review:** icon beside front and back captures (`review/sheets/`), read in full; a wrist close-up for the tech gloves.
- **Pair census on the preview:** 98,803 pairs, 8 failing, all on the OSPUZE sponsor baseball cap: under it, the straight buzzcut (7 colours)
  and the black high ponytail 02 switch to under-hat meshes that are not in the index (`pair-context-preview.json`).
- **Final verdicts: 33 ready, 3 need the user, 12 blocked.**
  - Need the user: 3 body cosmetics (wraith body paint 02, emissive blue eyes 03, casual make-up 01) have no mesh of their own and only
    override the body or face material (decision #8 class): route them through the body/face override path, or leave them out?
  - Blocked: meta-bot and meta-bot-alfaacta (the app throws "Unsupported source skin pair placement or replacement" and shows the bare
    body), the sponsor tech gloves (wrist label missing), the OSPUZE cap (census), the bot head and its wood skin (masked-discard read),
    5 layered-emission programs (the BlackIVADA bot legs and torso, the WhiteVAIIYA torso, two space pilot radios) and the vampire dress (wrap).

### Walls (not run): `results-walls.tsv`
- All 25 are blocked by their master: `M_Character_Diamond` 17, `M_CharacterGlass_02` 3, `M_CharacterGlass_01` 1, `M_Glass_Weapon_01` 1,
  `M_Character_PanningHologram` 2, `M_EyeOcclusion` 1.

### Before any merge
- **Both waves were built on a7a08a38.** The active index is now f8e882ec (602's reweight kit v2). A merge kit must rebuild these rows
  on the index active at merge time (f8e882ec or later) and rerun the pair census there. It must never merge the a7a08a38 outputs.
- **SK_Pirate_SeaBandolier_M:** no sweep row uses it or its body mask (both cohorts, the skipped rows' stored definitions and all 153
  fresh-read definitions were checked). The OSPUZE toddler bandolier uses SK_OSPUZE_ToddlerBandolier_M.
- Evidence stays in `_docs/goal-100-2026-10-11/fresh-sweep-{a,b}/` (untracked); the `C:\work` hot sets were regenerable and are deleted.

## v2: the READY rows rebuilt on f8e882ec (5 Dec): `results-v2.tsv`
- **Scope:** the 97 READY rows (A 64, B 33) on the active index f8e882ec25b58f94 (602's reweight kit v2, verified final
  02:14Z), pinned before every stage. Same route; batch `_docs/goal-100-2026-10-11/fresh-sweep-v2/`, outputs
  `public/models/reconstructed-fresh-sweep-v2` and `-v2-preview` (local only). No apply, no merge.
- **Progress** (a stop at the usage cap resumes from the last line here):
  - drift (02:17Z): 97 identical. Cohort (02:18Z): 97 rows, 0 skipped.
  - source (02:20Z): 100 materials, 46 meshes, 419 textures, nothing unresolved. Build (02:24Z): 100 materials pass, 0 refused.
  - gpu (GPU lane, claim 02:25:13-02:29:27Z): 100 materials, 1,800 cases, max error 1.14e-05, 0 failed. Index (02:29Z):
    97 of 97 implemented, 46 meshes, 100 materials; activation candidate in
    `scripts/generated/shader-probe/fresh-sweep-v2/activation-candidate/` (not applied).
  - Compare with v1 (`compare-v1.py`, `compare-v1.json`): 69 rows byte-identical. In the other 28, the materials, shaders
    and textures are identical too. Their 12 meshes (13 glb copies) keep a byte-identical binary chunk; only three
    colourDefault provenance hashes in the glb JSON differ (sourceRunSha256, sourceAssetsSha256, policySha256). The preview
    globals every attached row reads (attachment body and frames, archetypes, flags) match v1. So no row renders
    differently, none needed new captures, and every v1 READY verdict carries over.
  - Pair census on the v2 preview (f8e882ec base): 271,527 pairs, 0 failing (`pair-context-preview.json`).
- **Merge-kit candidates: all 97 rows** in `results-v2.tsv`. Any apply is a 602 kit after coordinator verification plus its
  own go; rerun the census if the active index moves past f8e882ec first.
- **Still out of the kit:** the sport medals (decision #3, held), the strawberry plushie (tint check below), the censer and the
  name badge (user questions), every blocked row, the 25 walls, and the 3 body cosmetics.
- **Strawberry plushie tint check (held row, not rebuilt):** MI_StrawberryPlushie_Cotton_Red sets ColorA `D8004D` (raspberry)
  and ColorA2 `EC0026` (red), blended by the red channel of T_StrawberryPlushie_BaseColor. The built shader carries exactly
  those values (`0.682292 + 0.151041 * t`, the red term from ColorA to ColorA2). No tint parameter is missing or dropped, so
  the crimson render follows the game material. The icon's hot pink is not in the material values (icon lighting or an
  older material). Still held: accept as faithful, or keep holding? (needs the user)
- **The 3 material-only body cosmetics: left out, so they join open decision #8.** None fits the existing paths cleanly:
  - wraith body paint 02: the M_Skin body-paint route fits in principle (wraith 01 is live through it), but its BodyPaintColor
    and BodyPaintData textures (T_BodyCosmetics_Makeup_Wraith_02_BodyHands_C/_M) were never read. The 2 Dec fresh read holds
    only its definition and two MIs.
  - casual make-up 01: its head MI was never read (only the definition), so the M_Face make-up route has no input.
  - emissive blue eyes 03: ReplaceMaterial with its own MI (parent MI_HeadMaster_Eyes) and the IrisColor texture
    T_EyeIrisBaseColor_LensMask_03_C, which was never read. The live emissive blue 01 and 02 use a static eye decal.
  - Each needs a new read of those packages first; that is beyond this run.
