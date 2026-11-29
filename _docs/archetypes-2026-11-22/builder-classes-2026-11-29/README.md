# Builder `--classes`: a kit reviewed for one class stays that class (29 Nov 2026)

**Asked by:** the coordinator, 29 Nov, after the main-folder session (602) stopped the Light Iseult kit.

## What happened

- **The kit:** the Light "after the cascade" kit, one row (`SK_Hologram_IseultPantsHologram_L`). It was reviewed on
  active `1eb45412` at 01:10 UTC on 29 Nov: `assets.json` `0f0456c9…`, `publish-list.tsv` `f4d26ebd…`.
- **The read:** at 01:15 I ran the b12 read (fresh `SK_Body_M` and `SK_Body_H`) into `light-bulk-v2`. That is a
  staging folder the kit names.
- **The effect:** the fresh Medium body is live-equal, and it proves the Heavy body through the fresh-pair rule
  ([heavy-body-2026-11-29](../heavy-body-2026-11-29/README.md)). So the same command then also added the 709 Heavy rows.
- **602's rebuild** came out as `af01d969…` / `5ba6c7fd…`, byte-identical to my reviewed Heavy dry run. 602 stopped on
  the hash mismatch, and nothing was applied.
- **Until Heavy is applied,** every Light kit with these flags would do the same.

## The fix: `build-archetype-index.py --classes NAME[,NAME]`

- **What it does:** builds only the listed classes. Default: every class, unchanged.
- **A class left out** reports `"not in --classes"`, and its meshes are skipped with the reason
  `"class not in --classes"`, as for a class whose body is not proven. The class's applied `archetypes` record is kept.
- **Records:** `report.json` gains `classesBuilt` when the flag is given.
- **An unknown or empty name stops the build.**

**Tests:** 83 OK, 5 new (`OnlyTheListedClassesBuild`).
- Without the flag, a later read that proves Heavy widens the kit (the 29 Nov case).
- With `--classes light`, the rebuild is the reviewed `assets.json` and `publish-list.tsv` byte for byte. Every named
  class mesh is still accounted for.
- `--classes heavy,light` equals the default.
- An applied class that is left out keeps its record and adds nothing.
- Unknown or empty names stop the build.

**Four guard mutations each fail a test:** the body gate, the skip reason, the name check, and the default.

## The check on the real data (active `1eb45412`, today's staging)

The kit's flags: `--staging light-bulk-v3 --staging light-bulk-v2 --live-equal-medium --same-surface-permuted
--proven light-bulk-v2/inputs/nov17-proof-v1.json --publish-dir reconstructed-archetypes-v1`.

| Run | `assets.json` | `publish-list.tsv` |
| --- | --- | --- |
| `--classes light` (`$M/iseult-classes-light-check`) | `0f0456c9…` = the review | `f4d26ebd…` = the review |
| no flag (`$M/iseult-classes-default-check`) | `af01d969…` = main's builder (602's run) | `5ba6c7fd…` = main's builder |

## The rule from now on

- **New fresh reads go into a new run folder,** never into a staging folder that a pending kit names.
- **Each kit passes `--classes`** for the classes it was reviewed for, and states its expected hashes.
