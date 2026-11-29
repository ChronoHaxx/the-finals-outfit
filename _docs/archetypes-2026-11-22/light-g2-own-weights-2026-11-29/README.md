# Light wave 2 G2: the own-weights rows that pass the existing rule (29 Nov 2026)

**Asked by:** the coordinator. G2 is the 35 own-weights rows of the [wave 2 plan](../light-wave2-plan-2026-11-28/README.md).
Captures of the passing rows go on a steward slot after release v20's staging and the tiger captures. Then one page for
the user, grouped by family. The 14 vertex-order rows wait for a new rule; that rule isn't started.

**Status:**
- A dry run and the capture preparation only. Nothing is kitted or applied.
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
