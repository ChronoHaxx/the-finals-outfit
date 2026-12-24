# Red and purple items by blocker (2 Dec 2026 census)

Read-only census for the roadmap item "Rebuild the remaining red items" ("done when every item is blue or green, or
this roadmap names what still blocks it"). No GPU, browser, build or game-file read was used.

**Totals:** 3,482 items: 302 red, 27 purple, 3,153 blue. This matches the 2 Dec footer (8.7% / 0.8% / 90.6%).

Per-item rows are in `items.tsv`: id, display name, slot, status, category, whether a source was missing from the old
extractions, whether a fresh read alone would unblock it, and the evidence.

## How the list was built (and its limits)

- **The status rule:** `src/lib/reconstruction-status.ts`.
  - A review record in `src/data/reconstruction-reviews.json` wins: `issue` means purple.
  - Next, the legacy tight-singlet model means purple.
  - Next, any item in the live assembly index (supported items, skin pairs, face cosmetics) means blue.
  - Anything else is red.
- **The index:** it is served from the asset host, not stored in git, so this census rebuilds the red set from records:
  - start from `_docs/goal-100-2026-10-11/w176-next/red-list-w136.json` (11 Nov: 154 red, 27 purple);
  - take off the 2 PanningHologram items merged in wave 137 (26 Nov);
  - add the 150 icon-only items from commit `0c6a3d8` (12 Nov).
  - That gives 302 red, the same as `progress-after-wave137-w177-panning.json`.
  - The active `supported-items` hash (`54e8789c`) is unchanged through the 1 Dec Heavy kit apply
    (`_docs/archetypes-2026-11-22/heavy-kit-apply-2026-12-01/APPLY.md`), so membership has not moved since.
  - It was not re-run against the live index.
- **Where the evidence lives:** most of it is in `_docs/goal-100-2026-10-11/`, `_docs/preset-outfits-2026-11-11/`
  and `_docs/archetypes-2026-11-22/`. These are untracked folders in the main checkout, not on `main`. The TSV cites
  them by path.
- **One category per item:** each item gets its first blocking cause. Several items have more than one recorded
  blocker. Where records disagreed or were old, the category is a judgement, and the table below marks it as a guess.

## Red items (302)

GPU slot: "yes" means the lever needs a build, the CPU/GPU parity check and full-size review captures. A read from the
game files alone needs no GPU.

| Category | Count | Examples | Lever | GPU slot | Owner decision |
|---|---:|---|---|---|---|
| Added 12 Nov, icon-only, never read | 150 | GEOFENCE, CRITICAL HIT MASK, Darkslide Board | Fresh read of the current build, then a w152-style sweep (build, check, review) | read: no; build: yes | none |
| - of which: chest pins and back items (backfill held on 6 Nov only for wiki names) | 96 | | | | |
| - Meta and Props folders (the mannequin "Bull's Eye Barry" kit, skateboards, plushies) | 23 | | Barry's face also needs the blank-face program (see faces) | | |
| - Season 12 / Season 11 / older | 20 / 3 / 8 | | | | |
| Material type not built: screens and LED | 20 | FIVE FEARS MASK, TSM HELMET, BASS UNIT 86 | One contract per screen master; study the non-finite constants (headphones, hacker helmet) | yes | none (LED icon time: decision 4, 11 Nov) |
| Material type not built: holograms | 8 | AMPSPLICE SPECS, LUX CYCLE, SAFESTRIDE HOODIE | Extend the wave-137 PanningHologram contract; FloatingHologram for the CNS bomber | yes | none (decision 6, 11 Nov) |
| Material type not built: glitch | 2 | CRASHJAW, TEMPUS ERRATUM | M_CNS_Glitch overlay study, or decision 5's drop route where another part remains | yes | none |
| Material type not built: sun, planets, space | 11 | SINGULARITY BLUE, POCKET UNIVERSE, CROWN OF WORLDS | Sun pin (object bounds of a skinned part), planet, space and tiara masters | yes | maybe, see D6 (guess) |
| Material type not built: sketch and cel | 6 | BRONCO STRIDERS, GAUCHO BOLERO, Updo Stylized | BW_01 sketch master (`w130-bw-master`), cel hair | yes | maybe: the hatch-dither clip (guess) |
| Material type not built: one-off masters | 27 | SUCKER PUNCH, ICECAPADE FLURRY, FLOW FACTOR MASK | One contract each: lava, snow, jade, diamond, heat glow, gel, bubbles, glass visors and others | yes | none |
| Nail polishes (Season 12 recompiles, chip unfinished) | 11 | HOLO HALO, HEARTCORE FINISH, ECTOSHINE | Finish `w177-nails-s12` v2 (fresh source stage, GPU, review). Still red after it: Vaiiya, FallingNumbers, Lavalamp, Ghosts, Skulls, TGM25 | yes | none |
| Eye lenses not on the eye route | 9 | TRIAD FOCUS, SCORCH LENSES, SPELLBOUND OCULARS | Extend the face-cosmetics eye route (never attempted) | yes | none (guess: per-item causes unrecorded) |
| Faces and heads needing a new route | 8 | ARIAD, SYNTHETIC CITIZEN, Face of Éternel™ | Face skin-pair route, head-replacement route, skeletal head-socket parts, blank-face program | yes | none |
| Cut-outs not qualified | 6 | HEDGE HUNTER ANORAK, SCUBA-DOOM SUIT, TERMIFRAME CHASSIS | Qualify masked discards with loop or indexed reads (DetailAlpha world-space study) | yes | none |
| Texture-sampler budget (over 16 samplers) | 3 | GLITCHPATH HOODIE, WYRMWIND JACKET, CANYON CARVER PONCHO | A runtime change to the sampler budget | yes | none |
| Built, held at review: item defect | 16 | ASCENDANT SOLES, THE ATLAS SIGNATURE, ISEUL-T LIFESTYLE COAT | Per-item fixes: sandal straps, team-colour region, hair colour stream, Statue face variants, metallic hair, hologram ribbons, hem | yes | none |
| Built, held at review: lighting or colour | 5 | NEIGH SAYER, Slickshock Bucket, GUN-RUNNER PANTS | Re-judge under Studio v2, or D5 | yes | D5 for some (guess) |
| Waiting on D1: items that recolour another item | 8 | Mummy Bandages, SAFEHOUSE SIGHTLINE, DISSUN MAGNETIC FIELD | Apply overrides on another item's material | yes | D1 |
| Waiting on D2: screen and visor noise | 6 | CRUSH CASING, BOSS FACE, MAJOR ANOMALY HEAD | A verification variant for UE's sin hash | yes | D2 |
| Waiting on D3: Face 11 lighting | 1 | ARCH RIVAL | Face 11 v4 | yes | D3 |
| Waiting on D4: in-game charm check | 1 | CLASSIFIED COMFORT | Depends on the answer | no | D4 |
| Source gap or unknown | 4 | APE SQUAD BACK-NANAS, CENSER OF VIGIL, TEAM SECRET BLADES | Re-read from the current build to separate a source gap from layered emission. The OSPUZE starter helmet's definition was never exported | read: no | none |

**Guesses:** eyes (no per-item cause is recorded); lighting or colour holds (mixed hue, glass-tint and transform
causes); the sun and sketch decision flags; and the split between a material and a source for the 4 source-gap rows.

## Purple items (27)

| Category | Count | Examples | Lever | GPU slot | Owner decision |
|---|---:|---|---|---|---|
| CNS Glitch drawn without the effect (decision 5, 11 Nov) | 15 | CNS SCRIPT-SHIRT, BREACH RUNNERS, The Uncroaked | Build the M_CNS_Glitch overlay (translucent grid with RGB split): a design study | yes | none (already decided) |
| Metal or fur pale against the icon (held decision #3, studio lighting) | 4 | KILLER RIFF, FIELD RATIONS, SHOWOFF SHOVEL | D5, or a lighting match | yes | D5 |
| Older colour notes (Sept, before Studio v2) | 6 | KABUTO, TOSEI GUSOKU, BASEBALL PANTS | Re-review under Studio v2; they may be lighting (guess) | yes | none |
| Glitter too dark | 1 | GALA GLIMMER | Material fix (same cause holds COSMIC CONFIDENCE red) | yes | none |
| Legacy singlet model | 1 | Tight Singlet Cotton Stars Stripes | Rebuild from the source assembly, like the 9 other singlets | yes | none |

The Season 12 tier-2 refresh C3 touches 2 of the CNS purples (CNS SCRIPT-SHIRT, EMULATOR PUFFER). It does not change
their colour, and it gates no red item.

## Why red items don't all come from the latest game build

- **The current build is readable.** That is the Season 12 build from the 17 Nov update, readable since 23 Nov with the
  patched map (`w177-panning-contract/usmap-patch-2026-11-23/`, map v1).
- **The June-dump study is out of date.** `w68-june-dump/README.md` (27 Oct) counted 289 reds whose sources were
  missing from the three pre-Season-12 extractions.
- **The old extractions:** 90 of the 152 already-attempted reds were recorded on 22 Oct (`w44-census/census-v6.json`)
  with a source missing from them:
  - 67 class c and 22 class b with `cache.missing`;
  - plus the OSPUZE starter helmet, whose definition was never exported.
  - Another 28 entered the catalog after that census, so no class is recorded for them.
- **Sourcing-only today:** a fresh read alone would unblock **0 confirmed and at most 4** of the 152:
  - Every other one was re-run from Season 12 since then (the w82, w125, w140, w152 and w170 sweeps). Each has a
    recorded second blocker: material type, a decision, cut-out, sampler budget or a review hold.
  - The 4 "maybe" rows are the source-gap rows above.
- **Second blockers among the 90:** 58 material types, 8 decisions, 12 review, sampler or cut-out holds, 6 face
  routes, 5 nails and 1 unknown (counts from `items.tsv`).
- **The 150 never-read items are the real sourcing pool.** A read is their next step. Whether it is their only step is
  unknown until a sweep runs. In the closest precedent, the w152 backfill implemented 55 of 76 in its first sweep.
- **What the records can't settle:**
  - The 6 Nov census (`red-census-v6.json`) still lists "Missing preserved source mesh" or "Missing recovered material"
    for 83 current reds, and 82 of them carry another blocker in the same record. The records don't say whether that
    is a failed read or a side effect of the refused material. When w140 re-ran 13 such rows, all 13 got non-source
    blockers.
  - No record checks the 302 reds against the 17 Nov package list.
- **May be absent from the current game:**
  - **The OSPUZE starter helmet:** no definition in the 12 Sep or 18 Oct catalog refreshes, and none in the 12 Nov
    equipment-slot build.
  - **The LED textures `T_LED_C` and `T_LED_Flicker_M`:** in June they sat under `CustomMaterials`, and the master
    moved to `CharacterWeaponShared`. Their current location is unverified. LED items were built from the current
    build on 11 Nov (w171), so the family itself reads.
- **Changed rather than removed:**
  - MACHINE VISION: Season 12 moved it to eyewear and gave it an FX mesh.
  - HEXCROWNED EIDOLON: its mesh was renamed.
  - The CNS rebreather's visor became its own eyewear item, VAPORWAVE SPECS, which is one of the 150.

## Owner decisions

- **D1, items that recolour another item:** when a mask, paint or hair recolours the head, hands or hair underneath and
  the game files leave a value unset, use that material's own compiled default?
  - Yes: 5 can be built (Mummy Bandages, SAFEHOUSE SIGHTLINE, Campsite Creeper, SUBDERMAL SHINE, DISSUN MAGNETIC
    FIELD), and 3 more after other fixes.
  - No: all 8 stay red.
  - A follow-up in-game look may be needed when two items override the same head slot.
- **D2, screen and visor noise:** check UE's random-noise (sin-hash) materials with a stable stand-in during
  verification only, while the preview keeps drawing the game's formula?
  - Yes: 3 can go to review (CRUSH CASING, BOSS FACE, SHADY BUSINESS), and 3 more after other fixes. 2 nail polishes
    may join if the hash failure recurs.
  - No: all 6 stay red.
- **D3, Face 11:** light cel-shaded faces with the menu light that matches the icon (A), or the in-game sun (B)?
  - A: ARCH RIVAL goes to review.
  - B: it stays red.
- **D4, in-game check:** in the game, does the bare-shoulder sweater's charm show in full at the chain's V?
  - Droplet or half: CLASSIFIED COMFORT can go blue.
  - Full: it needs a body-type study first.
- **D5, studio lighting (#3):** metal or fur that reads paler only because our studio is brighter than the icon's.
  Blue with a note (A), or keep it held (B)?
  - A: 4 purples go blue, and possibly 2 red holds (guess).
  - B: no change.
- **D6, sun pin (guess):** for the sun and planet helmets, take the skinned part's object bounds from the bind pose?
  - Yes: the 6 urban-operative sun helmets can be built. POCKET UNIVERSE also needs its planet master.
  - No: they stay red.
- **Cloth physics:** no items wait on it.
  - Decision 1 (11 Nov) approved own skin weights for cloth-simulated garments, and 33 merged (w170).
  - The 3 cloth-sim garments still red are held on other defects: sampler budget, shirt material and hem.
  - The roadmap's "waiting on a decision" entry is stale. A: close it. B: keep it for true cloth simulation later.
    Neither answer unblocks an item.

## Fresh-read lane (current build first, June dump only for packages gone from the game)

1. **Read the 150.** After the v21 upload's E: job finishes, read the 150 never-read items from the 17 Nov build
   (map v1) into a new staging folder.
   - Order: the 96 pins and back items, the 23 Meta/Props, then the 20 Season 12, 3 Season 11 and 8 older.
   - Re-read the 4 source-gap rows in the same pass.
2. **Record each package as found or absent.** Only packages absent from the current build go to the June dump. The
   `w68` conditions apply: absent from every index, byte-exact mips, a manifest field naming the June source, and a
   full-size review. The current candidates are the OSPUZE starter helmet's definition and the two LED textures.
3. **Build, check and review in the GPU slot,** one wave at a time, and merge only when idle.
