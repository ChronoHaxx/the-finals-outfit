# Light wave 2 G2: the own-weights rows that pass the existing rule (29 Nov 2026)

**Asked by:** the coordinator. G2 is the 35 own-weights rows of the [wave 2 plan](../light-wave2-plan-2026-11-28/README.md).
Captures of the passing rows go on a steward slot after release v20's staging and the tiger captures. Then one page for
the user, grouped by family. The 14 vertex-order rows wait for a new rule; that rule isn't started.

**Status (30 Nov, 01:30 UTC):**
- Captured and reviewed: all 15 picks are clean on Light (below).
- **The user answered `G2: A`** ("A: add all eleven"). The tap was on the PC steward's Steward Board at 00:46:48 UTC on
  30 Nov (decision `d-finals-g2`), read on the board itself. A tap is local only; going live is a separate typed yes in
  the coordinator's chat.
- The kit is built and checked (below). It is with the main-folder session (602) for a steward slot.
- **Listing a row stays the user's yes for it.**

## The probe (on active `0f0456c9`, `$M/g2-ownweights-probe`)

All 35 rows listed for `--own-weights`, with `--classes light`. **11 pass the existing rule:** same vertex order,
weights recorded, the Medium's masks. The rest, and the coverage (51 → 55 whole presets after the A patch), are in the
[kits record](../kits-2026-11-29/README.md).

## The preview build for the captures (`$M/g2-preview`)

- **Built on active `b5327514`,** the index after the A patch, with main's builder.
- **Flags:** the Light patch flags plus `--own-weights` for the 11 and `--classes light`.
- **Result:** +11 Light rows. Pins: `assets.json` `626e6b23…`, `publish-list.tsv` `48669146…`.
- It's served read-only by `overlay_server.py g2-preview` on 5199.

## The picks ([g2_picks.py](g2_picks.py), [picks.json](picks.json))

Up to two items per mesh that are whole on Light once the 11 are in, judged as `light_wave_rank.py` judges an item.

| Light mesh | Whole wearers | Picked |
| --- | ---: | --- |
| `SK_Casual_Sweater_L` | 5 | `casual-sweater-wool-blackfinals`, `casual-sweater-wool-festive` |
| `SK_Casual_Tshirt_L` | 20 | `casual-tshirt-cotton`, `casual-tshirt-cotton-black` |
| `SK_Medieval_KnightCape_L` | 1 | `space-bountyhuntertop-nylon` |
| `SK_Military_WaistPouches_L` | 1 | `military-pantswithholsterpouch-nylon` |
| `SK_SciFi_PantswithStraps_L` | 2 | `scifi-pantswithstraps-nylon`, `-black` |
| `SK_Space_SpaceSoldierBandolier_L` | 1 | `space-spacesoldierbandolier-leather` |
| `SK_Streetwear_BoilerSuitTorso_L` | 4 | `streetwear-boilersuittorso-cotton-green`, `streetwear-tracksuittorso-nylon-greencometa` |
| `SK_Streetwear_TechBoots_L` | 2 | `streetwear-techboots-leather`, `-cnss7sp` |
| `SK_Streetwear_TechPants_L` | 3 | `streetwear-techpants-nylon-ivada`, `-phantom` |
| `SK_Halloween_VampireCapelet_L` | 0 | none: its items need other Light meshes first |
| `SK_Space_SpacePilotHipRadioUltimate_L` | 0 | none: the same |

## The captures ([capture.mjs](capture.mjs))

- **The shots:** 15 picks over the starting outfit, Light against Medium. Idle front and back, and the Tornado Warning
  kick front: 90 shots, about 12 minutes.
- **The runner:** [run-slot.mjs](run-slot.mjs), `MODE=g2`. It has the steward's quiet guard and the markers
  `archetypes-g2.started` / `.done`. It stops vite, the overlay and Edge itself.
- **Resuming:** a rerun with the same out dir resumes.
- **What to look at:** skin through; gaps at the neck, wrists, waist and ankles; the reweighted areas in the kick.

## The slot order that ran (29 Nov)

The steward's order: the tiger captures, then the G1 apply (main-folder session), then G2, then the Heavy apply.
[chain_g2_v2.sh](chain_g2_v2.sh) waited for `s12-tiger.done`, then for the G1 apply to end, then ran
[run-slot.mjs](run-slot.mjs) `MODE=g2`.

| UTC | Event |
| --- | --- |
| 16:10:14 | `s12-tiger.done` |
| 16:11:32 | active `197731c2`, untouched for 3 minutes: the chain took the G1 apply as ended |
| 16:13:25 | `g1-apply.done` (written by the main-folder session) |
| 16:13:35 | `archetypes-g2.started`, after the runner's 2-minute quiet guard |
| 16:26:39 | `archetypes-g2.done`: `ok`, 90 shots, no ports left open |
| 19:52:09 | the Heavy apply's index swap (after `archetypes-g2.done`, as ordered) |

**Isolation, for the record:**
- The overlay serves only `g2-preview/assets.json` and the 11 new meshes. Every other file comes live from `public/`.
- The G1 apply added 4 new GLBs and overwrote nothing. Its 6 sock-mask keys are index-only, and they're for shoes no
  G2 outfit wears. So the shots don't depend on when G1 landed.
- The chain also took the 3-quiet-minutes path two minutes before `g1-apply.done`, and the runner's own guard covered
  the gap. Even so, a chain should wait for the job's own `.done` when that job writes one.

## The review (by looking)

- **Sheets:** [g2_sheets.py](g2_sheets.py). One row per pick: idle front, idle back and the kick, each Light then Medium.
- **Zoom:** the neck, waist and ankles of six Light shots at full resolution: the T-shirt, the track suit top, the
  bounty hunter top, the festive sweater in the kick, the tech boots in the kick and the tech pants in the kick.
- **Result: all 15 picks are clean.** No skin through, no gaps at the neck, wrists, waist or ankles, and nothing tears
  in the kick. Each piece sits on Light as it sits on Medium, at the 85% scale.
- **[capture-report.json](capture-report.json):** 90 rows, no "not on this body type yet" notice, no console errors.

## Coverage on the index active now (`d429acb3`)

The index after G1, Heavy and the tiger materials patch:

| Count | Without G2 | With the 11 |
| --- | ---: | ---: |
| Whole Light presets (`light_wave_rank.py`) | 63 | **67** |
| Items newly wearable on Light ([g2_newly_whole.py](g2_newly_whole.py)) | | **39** |

- **The new whole presets:** Vacuum Grunt (bandolier); Jingle Static and Winter Channel (sweater); Captain Saucerian
  (boiler suit top).
- **Items per mesh:** listed in [newly-whole-d429acb3.txt](newly-whole-d429acb3.txt). The T-shirt brings 20 of them.
- **No wearers yet:** the vampire capelet and the space pilot hip radio. Their items need other Light meshes.
- **Git Bash trap:** pass `MSYS_NO_PATHCONV=1` when a mesh list starts with `/Game/…`. Without it, MSYS rewrote the
  first path as a file path, and the sweater counted 0.

## The kit (30 Nov, `$M/g2-kit-on-d429`)

- **Built on active `d429acb3`** (G1, Heavy and the tiger patch applied) with main's builder (`2ea503f9`, the same as
  `origin/main` 1e80195). It's a new run folder, and `reviewed-active.json` in it is the `d429acb3` index.
- **Flags:** the Light patch flags, `--own-weights` for the 11 and `--classes light`. Pass `MSYS_NO_PATHCONV=1` in Git Bash.
- **Result:** 11 Light rows added, 0 Heavy. Own-weights: 11 of 11 pass.

| Pin | sha256 |
| --- | --- |
| `assets.json` | `03822381431457ae7ade3c2ca6c5ddda35be5b8afb5f95481d3a530a302b5d2d` |
| `publish-list.tsv` | `4866914635c0af8a4c162064c3aa7f5dcf62d6f941273c259bfdb55ee293e0bf` |

- **The publish list is identical to the reviewed preview's** (`48669146…`): 11 GLBs, 4.36 MB. None of the 11 is in
  `public/` yet. The sources are in `light-bulk-v2/source-glb`.
- **`compare-apply-delta`** (reviewed `b5327514` → `g2-preview` `626e6b23`, against `d429acb3` → this kit): `"ok": true`.
  - 72 index keys added, 0 altered, 0 removed, 11 meshes. The moved index doesn't change the reviewed delta.
- **The apply:** sent to 602 at 00:58 UTC with the coordinator and the steward on copy. It writes `slot\g2-apply.started`
  / `.done`, and checks that the index still reads `d429acb3` before the swap. The coordinator then checks the apply
  record: the leaf diff against the backup, the sha with a link count of 1, and the shots.
