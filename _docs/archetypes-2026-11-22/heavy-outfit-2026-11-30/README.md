# Heavy outfits: what blocks them, and the routes (30 Nov 2026)

**Asked by:** the PC steward, for the user. The user asked why the Finals sessions were idle. The answer: Heavy can't go
public with a shirtless, barefoot starting outfit, and 32 of 352 presets whole (Light has 63). This is the CPU part:
ranking, dry runs and a builder fix. **Local only:** nothing is applied, merged, released or deployed.

## Status (1 Dec, 04:45 UTC)

- **The user chose A on the Steward Board** (`d-finals-heavy-more`, tapped 04:37:37 UTC, relayed by the steward):
  "A: all 15 (54 presets)". So S3 and S4 join S1 and S2, and the kit carries all 19 rows (54 whole Heavy presets).
- **That tap is not** a go for the builder PRs (#145, #147, with #142), for the credits page (#150), or for Heavy on the
  public site (#144). Each still needs the user's typed yes in chat.
- **The builder PRs merged** on the user's typed yes ("also yes merge them"): #145 → `5833996`, #147 (retargeted to main)
  → `8fe5e25`, #142 → `9f80feb`.
- **The kit** `$M/heavy-kit-on-0382` (built from `9f80feb`'s builder, `a8ce7513…`, the same bytes the slot ran; active
  `03822381…`; the slot's flags and T-shirt masks):
  - assets `3d495267…` and publish list `efa92b05…`, both equal to the reviewed final build;
  - every other file is the same except report.json, whose only change is `/` instead of `\` in 3 mask paths;
  - compare-apply-delta ok: +136/0/0, 19 meshes;
  - leaf diff against the active index ([kit/leaf-diff-03822381.tsv](kit/leaf-diff-03822381.tsv)): 112 leaves under the
    19 meshes, and 24 under itemBodyMasks for 11 skin DAs (12 DA-and-mesh pairs: the RedPanda sneakers DA carries both
    `Sneakers_H` and `Socks_Quarter_H`). The coordinator's own diff matches path for path and value for value;
  - publish list: 20 files (19 GLBs and the T-shirt's Heavy mask), 10.83 MB, every sha checked, none already live.
  - Sent to 602 with the coordinator on copy. The apply takes a GPU place from the steward. The coordinator checked the
    kit itself and OK'd it for 602.
- **Not yet seen on Heavy:** 5 of the 19 meshes had no pick in the slot run, because no preset wearing them was whole on
  Heavy: `VampireCapelet_H`, `DemonFishnet_H`, `KnightCape_H`, `SwatVestSamurai_H` and `SpacePilotHipRadioUltimate_H`.
  They passed the proofs, and the user's listing marked them "No shot yet".
  - **602 checked (1 Dec):** none can be seen on Heavy after this apply. Every item wearing them has another part with no
    `_H` row, and on Heavy the app leaves such an item off (`rig/OutfitPass.ts` `classUnavailableItems`). The missing parts:

    | Mesh | Item | Missing `_H` part |
    |---|---|---|
    | VampireCapelet_H | halloween-vampiredress-cotton (and -white) | SK_Halloween_VampireFur_H |
    | DemonFishnet_H | medieval-demoncorset-leather (-brown also lacks SK_Samurai_WornCape_H) | SK_Medieval_DemonCorset_H |
    | KnightCape_H | medieval-knighttop-steel-ultimate | SK_Medieval_KnightArmsPlain_H |
    | KnightCape_H | space-bountyhuntertop-nylon | SK_Medieval_TacticalKnightBracers_H (still refused) |
    | SwatVestSamurai_H | samurai-swatvestsamurai-polyester-cnsglitch | SK_Military_SWATVest_H, SK_Samurai_SwatVestSamuraiGlitch_H |
    | SpacePilotHipRadioUltimate_H | space-spacepilotpants-denim-black | SK_Space_SpacePilotPants_H, SK_Space_SpacePilotPantsBelt_H |

  - 602's app check covers the other 14 meshes (one pick each, Heavy idle front, back and kick), plus the Bounty Hunter
    Top on Heavy as a check that the app leaves it off with the class notice and loads no KnightCape_H. Its record lists
    the 5 as unseen, with these reasons. Each becomes visible once its missing rows are added.
- **The 3 fresh rows** (ski pants, chain necklace, tech console) are not in this choice: they get shots in the next slot.

## Status (1 Dec, 03:30 UTC)

- **The GPU slot ran** 1 Dec 02:34–02:59 UTC, on the steward's go, with status ok, on active `03822381`.
  - Final build `3d495267…` (publish list `efa92b05…`) adds 19 Heavy rows: S1, S2, S3 and S4.
  - The T-shirt is on its own Heavy mask.
  - 162 shots, 0 console errors; every shot wore only class meshes.
- **Review, by looking at full-size crops, Heavy against Medium:**
  - the starter (reshaped T-shirt, tangent-split tall sneakers, jeans) has no skin through, and no gap at the hem, waist,
    sleeves or neck, in idle or kick;
  - the other 25 picks match their Medium shots.
  - Sheets: `$M/captures-heavy-outfit-03822381/review-sheets/`. Shots sent to the coordinator.
- **The pouch pick** now wears the boiler-suit top, and the waist pouches show on both classes.
- **Season 12 staleness (the user, 30 Nov: "why are we having this issue again? can u please fix this"):**
  - The tier-2 session had gone idle on 29 Nov, and its C3 was never queued. It's resumed.
  - 18 Mediums whose live file is an old-converter build are listed in [old-build-mediums.tsv](old-build-mediums.tsv).
    The coordinator gave them to tier-2 as a C0b-style re-conversion batch (route A).
  - 7 Heavy rows had only an 18 Oct read. They were re-read fresh in `$M/heavy-fresh-v1` (control 24/24 identical;
    21 packages, the 17 Nov build).
  - Dry run on `03822381` (`$M/heavy-fresh-check-0382`): `SK_Winter_SkiPants_H`, `SK_Streetwear_ChainNecklace_H` and
    `SK_Space_PioneerTechConsole_H` pass. The hoodie (UVs), short dress (joints), starter pants (indices, UVs, 2.6 mm)
    and knight bracers (joints) are still refused.

## Status (30 Nov, 23:20 UTC)

- **Builder PRs, both passed by the coordinator's review.** It holds both merges, with #142, until the user says go in
  its chat: #145 first, then #147 retargeted to main.
  - **PR #145:** the fix for the bug that blocked every new Heavy row.
  - **PR #147** (stacked on #145): the tangent-split rule the coordinator approved for the tall sneakers.
- **The T-shirt on the reshaped route:** the coordinator agreed. It wants the shots before any apply.
- **The GPU slot `heavy-outfit` is armed** ([slot/](slot/)). It waits for the steward's `slot\heavy-outfit.go`, then:
  - the Heavy preview;
  - the T-shirt's Heavy mask;
  - the final preview;
  - about 160 captures, Heavy against Medium.
- **Next:** a page for the user to list the rows that need their yes (S3, S4), then kits to 602 once the PRs merge.

## The blockers (active `d429acb3`, `light_wave_rank.py --class heavy`)

**The starting outfit:** the jeans are in; the T-shirt and the shoes are not.

| Mesh | Why it's out | Route |
| --- | --- | --- |
| `SK_Casual_BasicTshirt_H` | positions are not 1.15x the Medium's (max 4.19 mm, 48 of 1662 vertices over 1 mm) | reshaped: the coordinator approved the route 26 Nov for listed rows. Probe: "pass, mask pending" |
| `SK_Casual_TallSneakers_H` | vertex count 2229 against 2227 | needs a rule (below) |

**The presets:** [blockers-now.tsv](blockers-now.tsv). Top: `SK_Socks_Quarter_H` 21, `SK_Sneakers_H` 19,
`SK_Socks_ThighHigh_H` 8, `SK_Winter_SkiPants_H` 9, `SK_Streetwear_Hoodie_H` 9.

## The probes ([heavy_probes.sh](heavy_probes.sh), dry runs on `d429acb3`, each in a new folder)

All 156 Heavy rows refused in the Heavy kit's build were listed for each route, with `--classes heavy`. 147 of them
reached the route; the rest fail earlier.

| Route | Folder (`$M/`) | Pass |
| --- | --- | ---: |
| own weights | `heavy-probe-ow-d429` | 13: the Heavy twins of the 11 G2 rows, plus `SK_Sneakers_H` and `SK_StarterSet_TShirt_H` |
| class UV sets | `heavy-probe-cuv-d429` | 4: `SK_Socks_Quarter_H`, `SK_Ballerina_TutuSkirt_H`, `SK_Medieval_DemonFishnet_H`, `SK_Samurai_SwatVestSamurai_H` (the G1 twins) |
| reshaped | `heavy-probe-reshaped-d429` | `SK_Casual_BasicTshirt_H`: "pass, mask pending" |

**But all of them added 0 rows: "class body not proven".** That's the builder bug below.

## The builder bug (fixed in PR #145)

- **How Heavy was proven (29 Nov):** through the fresh pair. The index serves the b12 read of `SK_Body_H` (`c9f66733`).
- **What a later run did:** the applied body was re-proved only from the byte-matched Medium's folder
  (`season11-staging-20261018`). That folder holds the stale 18 Oct `SK_Body_H` (`925792de`).
- **So:** every new Heavy row dropped. Light never hit this, because its served body is the S11 read.
- **The fix:** re-prove the applied body through the fresh pair, requiring the served bytes.
- **Checks:**
  - 4 new tests; 3 of them fail on main.
  - The builder and delta suites pass: 95 tests.
  - On `d429acb3`, the body re-proves with its first numbers (scale 1.1499997, residual 5.3e-7 m).
    `SK_Sneakers_H` and `SK_StarterSet_TShirt_H` join (`$M/heavy-reproof-check-d429`).
  - The G2 Light kit rebuilds byte-identical (`03822381` / `48669146`, `$M/g2-rebuild-fixed-check`).

## What each set unlocks (whole Heavy presets, of 352; `rank-*.summary.json`)

| Set | Rows | Presets | The user's yes |
| --- | --- | ---: | --- |
| now | | 32 | |
| S1 | `SK_Sneakers_H`, `SK_StarterSet_TShirt_H` | 37 | already given, 28 Nov (own weights; applied for Light only) |
| S2 | + `SK_Casual_BasicTshirt_H`, `SK_Casual_TallSneakers_H` | 38, starter whole | the T-shirt: the coordinator's route approval; the sneakers: a new rule |
| S3 | + the 11 G2 twins | 44 | needs listing |
| S4 | + the 4 G1 twins | 54 | needs listing |

**After S4,** the top blockers wait on the Season 12 refresh of the Medium:
- thigh-high socks, the hoodie and short dress ("medium changed in the game");
- the ski pants ("live Medium reweighted").

The rest are refused rows that need rules of their own. The full list is in [blockers-after-S4.tsv](blockers-after-S4.tsv).

## The tall sneakers ([tallsneakers_dup.py](tallsneakers_dup.py), [output](tallsneakers_dup.txt))

**It's the Medium mesh at 1.15x:**
- the same UV keys and the same triangle sets;
- max |H − 1.15 M| is 4.5e-8 m;
- the same joints in the same order, and a weight difference of 0.

**The 2 extra vertices:** 2227 of the 2229 Heavy vertices have a Medium twin equal in every attribute (position at 1.15x).
The 2 extras (H 1958, 2023) copy Medium vertex 2150, and differ only in TANGENT. It's a tangent split where 4 triangle
corners meet.

**Proof 3′ refuses an extra vertex on purpose** (`test_an_extra_duplicate_vertex_fails`). So admitting it is a rule
change.

**The rule, approved by the coordinator 30 Nov and implemented in PR #147** (`--tangent-split`):
- listed rows only;
- a class vertex without a full Medium twin passes only if it equals a twinned class vertex bit for bit in everything
  but TANGENT;
- at most 2 such vertices per row;
- after the merge, proof 3′ unchanged with 0 flipped triangles;
- each copy recorded;
- the merge happens in the comparison only. The game's file is served.

**The trap it avoids:** merging every tangent-only pair in the class mesh finds 7 on this sneaker, because the Medium
carries 5 of those tangent seams too. So only vertices with no full Medium twin can be copies.

**The result on `d429acb3`:**
- 1958 and 2023 merge into 2021 (Medium 2150; 162.6° and 15.6°);
- proof 3′: 3.6e-8 m, 0 of 3570 flipped;
- the row joins.

## The GPU slot `heavy-outfit` ([slot/](slot/), armed 30 Nov 23:15 UTC)

**[run-heavy-slot.mjs](slot/run-heavy-slot.mjs)** runs from the worktree's ignored `scripts/generated/heavy-outfit-slot/`,
with the builder pinned at #147's head (`a8ce7513…`).

**Its turn:** the steward's `slot\heavy-outfit.go`, or `slot\feb-second-pass.done` strictly newer than its `.started`
(re-armed 30 Nov 23:18 UTC on the steward's marker name). It gives up at 1 Dec 18:00 UTC. Then the quiet guard.

**Before anything runs,** it checks that the worktree's app files are `1e80195`'s with no edits. Other branches may be
checked out.

**Then, on the index active at that moment, each in a new folder:**
1. The preview build, with every S1–S4 row and `--reshaped SK_Casual_BasicTshirt_H`.
2. The overlay on its `reshaped-preview` (5199) and vite (5181).
3. The mask generator for `casual-basictshirt-cotton-alfaacta`: the Medium check, then `--archetype heavy`.
4. The final build with `--reshaped-masks` and `--reshaped-mask-check`. If the active index moved meanwhile, it stops.
5. The overlay on the final build, and [capture_heavy.mjs](slot/capture_heavy.mjs) with [picks.json](slot/picks.json)
   (26 picks over 14 meshes, plus the starter). Heavy against Medium; idle front and back, and the kick: about 162 shots.

**How it runs:**
- launched through WMI (`Win32_Process.Create`), so a usage-limit hit or the end of a session can't take it down;
- it always writes `.done`, including on failure and at its 120-minute hard stop;
- it stops what it started;
- it doesn't start while another job's `.started` is open (no newer `.done`), as 602's `g2-pouch-check` does; a
  `.started` older than 6 hours with no `.done` counts as a crashed job's and is ignored. If another job writes its
  `.started` in the same moment, this one removes its own marker and queues behind it (re-armed 30 Nov 23:37 UTC).

**Tested with fake children:** ok, a failure, the hard stop and the give-up; no port left open.
[test_open_markers.mjs](slot/test_open_markers.mjs): held by an open job, a stale marker ignored, a same-moment
rival yielded to.

**Then:**
- a page for the user to list S3 and S4;
- kits to 602 after #145 merges, so they're built with main's builder.

Going live stays separate: #144, and the user's typed yes.
