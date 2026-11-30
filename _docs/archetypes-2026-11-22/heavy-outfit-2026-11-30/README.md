# Heavy outfits: what blocks them, and the routes (30 Nov 2026)

**Asked by:** the PC steward, for the user. The user asked why the Finals sessions were idle. The answer: Heavy can't go
public with a shirtless, barefoot starting outfit, and 32 of 352 presets whole (Light has 63). This is the CPU part:
ranking, dry runs and a builder fix. **Local only:** nothing is applied, merged, released or deployed.

## Status (30 Nov, 23:10 UTC)

- **The builder bug that blocked every new Heavy row is fixed in PR #145.** It's unmerged, for the coordinator's review.
- **Asks with the coordinator:**
  - a rule for the tall sneakers;
  - listing the T-shirt on the reshaped route.
- **Next:** a GPU slot `heavy-outfit` (the T-shirt's Heavy mask, then the captures). After that, a page for the user to
  list the rows that need their yes.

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
change: a twin in everything but TANGENT, at most 2 such vertices, listed rows only. That's the coordinator's call.

## Next: the GPU slot `heavy-outfit`

It starts after the build session's second pass, on the index active after `g2-apply`:
1. A preview build with the S1–S4 rows and the T-shirt's reshaped preview.
2. The mask generator: the Medium check, then `--archetype heavy`.
3. Captures, Heavy against Medium: the starter and up to 2 items per mesh; idle front and back, and the kick.
4. A short app check.

**How it runs:** detached from the session, writing `slot\heavy-outfit.started` and always `.done`.

**Then:**
- a page for the user to list S3 and S4;
- kits to 602 after #145 merges, so they're built with main's builder.

Going live stays separate: #144, and the user's typed yes.
