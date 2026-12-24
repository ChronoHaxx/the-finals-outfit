# Reconstruction release v22: 97 more items, Season 12 refit, saved-outfit files, phone full screen

**Status, 24 Dec 2026: prepared, not staged, nothing live.** One blocker: chest pins sink into tops (below).
Staging waits for a slot; the upload and the merge wait for the user's own typed go.

## What ships

**3D files.** The local index moves from v21's `assets.json` 3d495267 to **f67cc873**, and `supported-items.json` from
54e8789c to **8de1f46b**. `release.json` pins all four index files; staging refuses any other.

| Apply | Record | List in `lists/` | Files |
|---|---|---|---|
| Season 12 refit, C3 v2 (31 garments) | `s12-refresh-tier2-2026-11-22/c3v2-apply-2026-12-02/` | `merge-patch-c3v2.publish.txt` 34b5d9af | 855 |
| Season 12 re-convert, rc2 (14 garments) | `…/rc2-apply-2026-12-02/` | `merge-patch-rc2.publish.txt` 72bf4782 | 14 |
| Reweight v2 (7 garments) | `…/rw-apply-2026-12-04/` | `merge-patch-rw-v2.publish.txt` 9d212180 | 8 |
| Fresh sweep v2 (97 new items) | `goal-100-2026-10-11/fresh-sweep-v2-apply-2026-12-24/` | `fresh-sweep-v2.publish.txt` ad8f97d3 | 649 |

- Predicted against v21's plan (index files read in full, everything else by name and size): **1,526 added = exactly
  the four lists**, 2 changed (the two index files), 1 removed.
- The removal is `s12-bodytype-refresh-v1/meshes/SK_Pirate_SeaBandolier_M.glb`: the reweight points the bandolier at a
  new file. v21's hosts keep serving the old one.
- The sweep folder holds 651 files. Two are build reports nothing refers to (`materials/build-report.json`,
  `meshes/meshes.json`), so 649 ship.
- 3,482 items in the catalogue; 3,052 have 3D (v21: 2,955).

**Code.** This branch merges, onto main 2068b14:

| PR | In | Why |
|---|---|---|
| [#155](https://github.com/ChronoHaxx/the-finals-outfit/pull/155) Heavy follow-ups | yes | Fixes v21's known issue: scene backdrops cut off Heavy's head. |
| [#159](https://github.com/ChronoHaxx/the-finals-outfit/pull/159) Export and import outfits | yes | The only way to carry saved outfits into #158's home-screen app; it never overwrites an outfit. |
| [#158](https://github.com/ChronoHaxx/the-finals-outfit/pull/158) Phone full screen and AR | yes | The user asked for it. Android AR has never run on a real phone, so the patch note doesn't announce it. iPhone AR stays switched off. |
| [#154](https://github.com/ChronoHaxx/the-finals-outfit/pull/154), [#156](https://github.com/ChronoHaxx/the-finals-outfit/pull/156), [#157](https://github.com/ChronoHaxx/the-finals-outfit/pull/157) | yes | Records only. Merged on their own, each would redeploy the site for no change. |
| Chest-pin fix (session 602) | **waiting** | Blocks the release. |

- One conflict, in `CharacterViewer.tsx`: #155 and #158 edited neighbouring lines, and both edits are kept.
- With #158 and #159 together, the iPhone home-screen tip now says how to take saved outfits along.
- Credits: nothing new to add. The sweep and the refit use the tools and data already credited; #155 corrects UEFormat's
  licence and #158 credits three.js's AR examples.

## The blocker: chest pins

Flat chest pins sink into tops, partly on a T-shirt and wholly under a puffer. It affects items already live as well as
new ones. Session 602 found the cause and proposes a **code fix with no index change**
(`goal-100-2026-10-11/fresh-sweep-v2-apply-2026-12-24/chest-pins/CAUSE.md`). When it lands:

1. Merge the fix PR into this branch, and add its row to the table above.
2. If it does change the index after all: put its publish list in `lists/`, add it to `lists` in `release.json`, update
   `controls`, and name any re-pointed files under `removals` or `superseded`. Then run
   `python -I gate.py PREDICTED` on a fresh prediction.
3. Run step 3 of `functional-review.md`, then empty `blockedBy` in `release.json`. `run-upload.sh` refuses until then.

## Runbook

All commands are **Git Bash**, from this worktree. `STAGING_ROOT` defaults to
`C:\work\the-finals-outfit\release-staging\`; set it to stage elsewhere, the same for both scripts.

1. **Slot.** Ask the helm to book it with the steward. Figures in "Size and time".
2. **Stage** (local only): `bash _docs/release-2026-12-24/stage-local.sh`. It
   - checks the index and the free space, and gates the prediction before any heavy read;
   - copies the 51,967 files the release needs from E: to the NVMe, once;
   - plans from the copy (every file hashed), diffs against v21 and runs the gate;
   - stages both leaves, checks 200 files of each, and confirms unchanged files encode exactly as v21's did.
3. **Upload**, after the user's typed go: `RELEASE_GO='<their words, where and when>' bash _docs/release-2026-12-24/run-upload.sh`.
   It uploads the leaves, stages and uploads the control, then checks every host. Any failed check stops it before "done".
4. **Bump commit** on this branch: `RECONSTRUCTION_BASE` in `.github/workflows/deploy.yml`, and `build.VITE_RECONSTRUCTION_ROUTES`
   from `settings-v1.json` plus a final newline into `src/data/reconstruction-routes.json`. Add the records (hosts, gate,
   checks) here. If the day has changed, move the two patch notes' ids and dates and the two "reviewed" lines in `ROADMAP.md`.
5. **Merge** this one PR when it shows CLEAN with green CI on that commit: `gh pr merge --merge --match-head-commit <full sha>`.
   GitHub then marks the six included PRs merged. One merge, one deploy.
6. **Live checks:** `functional-review.md`, "After the release". Then clear the staging folder.

**Rollback:** v21's hosts, control 8dfa5134 with leaves 01b0e1a4 and fd6c80d7. Revert the merge; the old hosts still serve
everything v21 needs.

### What changed from v21's scripts

- E: is read **once**. v21 read it twice: the planner hashed 17 GiB there, then the uploader read the staged folders there.
- Staging works from a frozen copy, so a later change to the local index can't leak into a release half way.
- Release facts live in `release.json`, read by the gate and both scripts.
- The prediction runs the gate in seconds, before anything heavy.

## Size and time

| Step | Reads or writes | Estimate | Basis |
|---|---|---|---|
| Copy from E: | 51,967 files, 19.2 GB read once | 8 to 20 min | v21's planner read 17.1 GiB from E: in under 7 min; its uploader was slower |
| Plan, stage, check | C: only, about 37 GB kept | 5 to 10 min, one CPU core | 65 MB/s mesh compression, measured on the body mesh |
| Upload | about 610 MB new, the rest already hosted | 10 to 15 min | v21 sent 332 MB in 44 s; most of its 30 min was reading E: |

E: is busy only for the copy. C: has 984 GB free and the script keeps at least 200 GB.

## What the user's go covers

**Covers:** uploading v22's files to the asset host; the bump commit; merging this one PR into main, which deploys the
site; the live checks; closing the six included PRs as merged.

**Doesn't cover, each needs its own yes:**
- redeploying the gated Worker (asset lockdown), or any other Worker;
- any Supabase migration (this release has none);
- turning on iPhone AR (`VITE_AR_QUICK_LOOK`), which lets visitors save the 3D file;
- the items held out of the sweep: the sport medals that wait on a decision, and the three body cosmetics;
- the Season 12 waterproof boots, held for a defect.
