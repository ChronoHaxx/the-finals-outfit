# Fresh-sweep v2 merge kit (5 Dec 2026, S12 tier-2 session)

**Routed by:** the coordinator, because L/H was near its usage cap. **Source:** L/H's fresh-sweep v2 activation
candidate, `scripts/generated/shader-probe/fresh-sweep-v2/activation-candidate/` (97 implemented, 651 runtime files,
preview `public/models/reconstructed-fresh-sweep-v2-preview`; draft PR #157 at `e464224`, `results-v2.tsv`).
**Kit folder** (gitignored): `scripts/generated/fresh-sweep-v2-kit/`. `kit.json` (`64599cea`) has every sha below.
**Status: ACTIVATED in the local index by 602 on 24 Dec 2026, 09:24Z**, on the user's board go (last section). Not live:
a release (v22) needs the user's own typed yes.

## Gate
Active `assets.json` `f8e882ec`, `skin-pairs.json` `f15a73a2`, `supported-items.json` `54e8789c`, `face-cosmetics.json`
`df8dbfc6`: checked before every step and byte-unchanged after 602's stage. If any moves before the apply, the kit is
rebuilt.

## Route (coordinator's option B: the real code, stage only)
`merge.py` always activates straight after staging. So the stage step is its own `additive-merge.py` call without
`--activate`:
- **Plan:** `makeplan.py` → `fresh-sweep-v2-20261205-plan.json` `46a6742a`, built exactly as `merge.py` builds one.
  602 copied it to `_docs/goal-100-2026-10-11/`.
- **602 ran the stage, 02:52Z:** exit 0, not activated. Its record is
  `_docs/goal-100-2026-10-11/fresh-sweep-v2-20261205-stage-602/STAGE.md`. It added 97 ids, 46 meshes and 100
  materials; readiness went from 2,944 to 3,041. Staging is in `public/models/reconstructed-merge-staging-fresh-sweep-v2-20261205`.
- Option A (my own wrapper staging in this worktree, `dryrun.py`) was declined and never ran.

## The staged files are not the activation bytes
Stage serialises `merged_documents(plan, STAGING)`; `--activate` serialises `merged_documents(plan, ACTIVE)`.
`rebase_strings` makes each file reference relative to its target folder.

A material whose JSON sits inside `reconstructed-assemblies-v1` therefore differs by target:
- from the active folder it is `x.json`;
- from the sibling staging folder it is `../reconstructed-assemblies-v1/x.json`.

The activation guard compares only the resolved shape, and that is equal.

The difference (`staged-vs-expected.json`) is that prefix and nothing else:
- 7 existing material URLs in `assets.json`;
- 9 URLs in 4 existing ready rows: the long coat in leather black, leather camo and satin, and the medieval tactical
  knight top in cotton.

So `verify-stage.py`'s "staged = activation" verdict (`stage.json`) was wrong. It checked that each reference resolved
to the same file, not that the string was the same. `expected.py` replaces it:
- it calls `merged_documents(plan, ACTIVE)` read-only from the root, through the root's `additive-merge.py`, unchanged;
- it writes the result the way `--activate` does, only into the kit;
- the activation guard passes; the root's active files and its `public/models` listing are unchanged.

| File the merge writes | Staged (602) | Expected post-merge (activation) |
|---|---|---|
| `assets.json` | `158d077a` | **`f67cc873`** |
| `skin-pairs.json` | `f15a73a2` | **`f15a73a2`** (unchanged) |
| `supported-items.json` | `60d25f15` | **`8de1f46b`** |

**602's independent check, 5 Dec:** the staged copy has 7 such refs in `assets.json` and 9 in `supported-items.json`.
Stripping the prefix from the staged bytes in memory gives exactly `f67cc873` and `8de1f46b`. 602 gates any activation
on those values, with the same plan and evidence folder (`STAGE.md`).

`additive-merge` writes nothing else: no catalog and no `src/data` file. Activation also rewrites `assets.json` from
602's compact form into its indented form, as every earlier wave did.

## Checks
- **Leaf diff, activation bytes against `f8e882ec`** (`leafdiff.json`): **additions only.**
  - `assets.json`: 46 meshes and 100 materials added.
  - `supported-items.json`: `items` and `ready` each gain 97, appended with the old order kept.
  - 0 changed or removed leaves; `skin-pairs.json` unchanged.
  - Against the staged copy (`leafdiff-vs-staged.json`) the only changes are the prefix strings above.
- **Ids** (`checks.json`): the 97 equal `results-v2.tsv`'s ready rows and the preview's additions.
- **Held and user-question rows out:** the censer, the name badge, the gold and silver sport medals, the strawberry
  plushie and the 3 body-material cosmetics. The bronze medal is a separate row, accepted against its icon.
- **No blocked row** is in the kit.
- **Runtime files:** all 651 in `reconstructed-fresh-sweep-v2/` are present, one link each, sha as the candidate.
- **Reweight:** no added or changed path names the 7 reweighted meshes, SeaBandolier, `meshes-reweight`, `coverage-rw`
  or the fitmaskf1 mask.
- **No collisions:** none of the 46 meshes and 100 materials is already active.
- **Pair census on the staged result** (`census-staged.json`): 271,527 pairs, **0 failing**. The staged copy has the same
  mesh keys, advertised list and ready ids as the activation bytes.

## Staging folders and the release upload
They are never uploaded. `scripts/stage-assets.mjs --reconstruction-only` stages only what
`collectReconstructionAssetRefs` reaches by walking references from the catalog and the active index
(`RECONSTRUCTION_ROOTS`), and nothing references a staging folder. 168 `reconstructed-merge-staging-*` folders already
sit in the root's `public/models`, and none has appeared in a release plan.

## Coordinator, 5 Dec: VERIFIED (`kit.json` `64599cea`)
Its own checks:
- Active `f8e882ec` / `f15a73a2` / `54e8789c`; plan `46a6742a`.
- Its leaf walker, from the active index to `expected/`:
  - `assets.json` `f67cc873`: 51,675 → 52,013 leaves, 0 changed and 0 removed (+46 meshes, +100 materials);
  - `supported-items.json` `8de1f46b`: items and ready 2,955 → 3,052, with the old order kept as an exact prefix;
    exceptions and the review blocks unchanged.
- Staged, with the prefix stripped, is JSON-equal to `expected/` for both files.
- The 97 added items equal the added ready rows and the candidate's implemented ids.
- The bronze medal has its own ready verdict; the held rows are out.
- All 651 runtime files and all 146 added URLs resolve under `reconstructed-fresh-sweep-v2/`.
- No reweight or SeaBandolier entry is touched.
- `expected.py` was read: read-only on the root.

On 5 Dec the apply was held for the user's board go (asked of the steward). The coordinator's terms for 602:
- the same plan and evidence folder;
- the three expected shas;
- the census rerun on the active index (0 failing);
- a 12-item app check.

If the index moved past `f8e882ec` first, the kit was to be rebuilt. It did not move.

## Applied, 24 Dec 2026 (602; LOCAL index only)
602's record: `_docs/goal-100-2026-10-11/fresh-sweep-v2-apply-2026-12-24/APPLY.md` (root checkout). It cites the user's
go from the steward chat that day (card `d-f-sweep-merge`) and the coordinator's release.

**Reported by 602:**
- `additive-merge.py --activate`, same plan and evidence folder, 09:24:44Z, exit 0: 97 added, advertised 2,955 → 3,052.
- Census on the active index: 271,527 pairs, 0 failing.
- App check PASS: 12 new items and one control, 26 shots, plus 2 front views for the chest pins; 0 errors, 0 bad
  responses. The control (the leather long coat) loads its material from inside the active folder, the path the
  staged-versus-activation prefix concerns.
- The job's first `.done` said `census-failing`. That was a CRLF string compare (`0\r` against `0`), not a census
  failure; 602 corrected it with a note.

**Checked by this session, read-only, after the apply:**
- Active `assets.json` `f67cc873`, `skin-pairs.json` `f15a73a2`, `supported-items.json` `8de1f46b`: each byte-identical
  (`cmp`) to the kit's `expected/`. `face-cosmetics.json` is still `df8dbfc6`.
- The backup `public/models/s12-refresh-tier2-v1/backup-active-f8e882ec-2026-12-24/` holds the four earlier files:
  `f8e882ec` / `f15a73a2` / `54e8789c` / `df8dbfc6`.
- Not repeated here: the census and the app shots.

**From now on**, a kit gates on `f67cc873` / `f15a73a2` / `8de1f46b` / `df8dbfc6`. This kit is spent: its gate
(`f8e882ec`) no longer matches. The coordinator's check of the apply is still to come.
