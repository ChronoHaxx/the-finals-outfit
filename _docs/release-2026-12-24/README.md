# Reconstruction release v22: 97 more items, Season 12 refit, saved-outfit files, phone full screen

**Status, 24 Dec 2026: staged on this PC, nothing uploaded, nothing live.** The upload and the merge wait for the user's own typed go.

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
| [#158](https://github.com/ChronoHaxx/the-finals-outfit/pull/158) Phone full screen and AR | yes | The user asked for it. Android AR has never run on a real phone, so only `?arview=1` shows its button, and the patch note doesn't announce it. iPhone AR stays switched off. |
| [#154](https://github.com/ChronoHaxx/the-finals-outfit/pull/154), [#156](https://github.com/ChronoHaxx/the-finals-outfit/pull/156), [#157](https://github.com/ChronoHaxx/the-finals-outfit/pull/157) | yes | Records only. Merged on their own, each would redeploy the site for no change. |
| Chest-pin fix, `claude/pins-v22-2026-12-24` | yes | Flat pins sank into tops, on items already live too. |
| Hologram fix, `claude/additive-glow-2026-12-24` | yes | 41 live items have panels that turned white past the character's edge. |

- One conflict, in `CharacterViewer.tsx`: #155 and #158 edited neighbouring lines, and both edits are kept.
- With #158 and #159 together, the iPhone home-screen tip now says how to take saved outfits along.
- Credits: nothing new to add. The sweep and the refit use the tools and data already credited; #155 corrects UEFormat's
  licence and #158 credits three.js's AR examples.

## The chest pins and the holograms

Two fixes by session 602, both code only: no 3D file and no index changes, so the staging of 24 Dec stays valid.

- **Chest pins** sank into tops. The game moves their bone with the chest, a step our viewer didn't have; it is ported now. An
  item that a thick top would still hide moves outwards until it shows, which is our own rule, not the game's
  (`_docs/chest-pins-2026-12-24/README.md`). Known limits: with the shoulder raised about 40 degrees, a flat pin on a hoodie or a
  puffer is still about a third hidden, and the maple leaf's stem dips into the coat's lapel. Calculated, not
  photographed, standing still, on 23 popular tops that were not in the picture check: the average share of a flat pin
  hidden is 72% live and 16% in v22 on the masculine body, 65% and 17% on the feminine. In 644 comparisons v22 is never more
  than 1 point worse than live. Chest guns, Light and Heavy are not in that set. Worst are the football jersey, the
  bomb-suit vest, the casual sweater and the puffer vest; the fix is on `claude/pins-lay-flat-2026-12-24`, for after v22.
- **Holograms** turned solid white where they reach past the character on a pale background. Their light is now added as light.
  Transparent pictures and videos are unchanged.
- Two conflicts, both kept whole: the rest-pose export (`OutfitExport.ts`) and the preview line in `CharacterViewer.tsx`, which
  stays off in AR.

## Runbook

**Frozen hosts.** v21's three hosts keep serving every unchanged file. v22 publishes two folders, **about 750 MB** before
compression: a new control (the indexes and the files they need beside them) and one leaf of new files. Unchanged files keep their exact live address, so visitors'
browsers don't fetch them again.

All commands are **Git Bash**, from `C:\work\the-finals-outfit\release-v22-2026-12-24`, this branch's checkout on the fast
disk. `STAGING_ROOT` defaults to `C:\work\the-finals-outfit\release-staging\`; if you set it, use the same for both scripts.

1. **Slot.** Ask the helm to book it with the steward. Figures in "Size and time".
2. **Stage** (local only), in two runs, so the hard disk is read in one burst:
   - `COPY_ONLY=1 bash _docs/release-2026-12-24/stage-local.sh` checks the index, gates the prediction, lists v21's files on
     E: (below) and copies what v22 publishes to C:. After it, E: isn't needed.
   - `bash _docs/release-2026-12-24/stage-local.sh` plans from the copy, gates the real plan, stages the leaf and checks it.

   A rerun continues where it stopped. If the plan needs a file that wasn't copied, it stops rather than reading E: again.
   `DRY_RUN=1` stops before the copy. Two other modes:
   - `UNCHANGED=read` makes the same release, but reads and hashes all 19 GB on E: instead of trusting sizes and dates.
   - `UNCHANGED=upload` makes a full release on hosts of its own (see "Which hosts must stay" for when).
3. **Upload**, after the user's typed go and **not while the user is playing online**:
   `RELEASE_GO='<their words, where and when>' bash _docs/release-2026-12-24/run-upload.sh`.
   It uploads the leaf, stages and uploads the control, then checks the new hosts and every file left on v21's hosts. Any
   failed check stops it before "done". Rerun it to go on.
4. **Bump commit** on this branch: `node scripts/release-hosts.mjs bump <plan> <hosts file>`; "done" prints the exact command.
   It keeps two copies of v22's plan, then writes `RECONSTRUCTION_BASE` in `deploy.yml`, the routes file and
   `scripts/release-hosts.json`. Add the records (hosts,
   gate, checks) here. If the day has changed, move the two patch notes' ids and dates and the two "reviewed" lines in
   `ROADMAP.md`. **Keep the bump in a commit of its own files only, apart from the records:** the rollback reverts it.
5. **Merge** this one PR when it shows CLEAN with green CI on that commit: `gh pr merge --merge --match-head-commit <full sha>`.
   GitHub then marks the six included PRs merged. One merge, one deploy.
6. **Live checks:** `functional-review.md`, "After the release". Then clear the staging folder.

**Rollback:** revert the bump commit. That puts v21's settings back byte for byte, and v21's hosts still have every file it
needs. If v22's code is at fault too, revert the merge. Rehearsed on made-up releases in `tests/release-rollback.test.mjs`.

### Unchanged files aren't read, so their dates must vouch for them

`scripts/check-in-place.py` lists the folders of v21's plan and compares each file's size and three dates (created, written,
changed) with the plan and the moment v21's hashing started (12:46:07Z on 1 Dec). It is a hard stop: the planner refuses to
run without a full report about exactly that plan, and refuses any file v22 needs that was edited or is missing. The gate
also holds the report to `release.json`: v21's plan, the folder on E:, and v21's hashing time. A file with
newer dates but the same bytes is fine; it is read and hashed to find out.

- Tested: it catches a rewrite, a rewrite with the old date put back, and a same-size replacement carrying an older date,
  whether copied, moved or hard-linked into place.
- **It can't catch** an edit made through a second hard-linked name of the same file, because the listing of our folder keeps
  the old size and dates. Nor a change made while the PC's clock was set back, or by a tool that rewrites the "changed" date.
- `UNCHANGED=read` has no such gap.
- Such an edit can't reach visitors, who get v21's published copy. The risk is that the copy on this PC, which was reviewed,
  differs from the one they get.

## Size and time

Done on 24 Dec, 14:51 to 14:55Z (`stage-local.txt`, `gate-v1.txt`):

| Step | Reads or writes | Took |
|---|---|---|
| Listing | names, sizes and dates in 1,864 folders on E:; 62 files with newer dates were read (51 MB) and are unchanged | 6 s |
| Copy from E: | **5,096 files, 754 MB**: 1,526 new (643 MB) and 3,570 for the control (111 MB) | 44 s |
| All reading of E:, in one burst | the two above, the indexes and the new files' links | 67 s |
| Plan, gate, stage the leaf, check it | C: only, apart from v21's three manifests (18.6 MB) on E: | 1 min 44 s |

- **The new files pull in no old ones:** the leaf holds exactly the 1,526 new files. The plan is `shard-plan-v1.json`, sha256
  901afa4f…; its 848 routes replace v21's 827.
- On C: 1.3 GB in `release-staging\v22-release-20261224\`.

Still to come:

| Step | Reads or writes | Estimate | Basis |
|---|---|---|---|
| Upload | **about 231 MB travels** (822 files). 704 of the new files have the same bytes as files v21 published, mostly textures, and the host keeps those once | under 2 min | v21 sent 332 MB in 44 s |
| Checks on the new hosts | about 1 GB downloaded, mostly the new files | 2 to 5 min | 20 to 30 MB/s, measured on 400 files |
| Every file left on v21's hosts | **50,375 header-only requests**, then 200 or more files downloaded | about 18 min at 12 at once | 900 requests, measured |
| `UNCHANGED=read`, not used | 51,967 files, 19 GB from E: | 8 to 20 min | v21's planner read 17.1 GiB in under 7 min |

## Which hosts must stay

`scripts/release-hosts.json` is the list, for the live release and its rollback. The hourly health check asks every host in it.

- **Before removing any deployment:** `node scripts/release-hosts.mjs in-use <host>`. Remove it only if that says "free".
  Any clean-up script must call it too.
- **v22 will need ten hosts:** its two new ones, v21's three (8dfa5134, 01b0e1a4, fd6c80d7), 2cbead71 (icons), a029b249
  (models), fd946744 (animations), 1d367244 (scenes) and 7c9add72 (Chinals).
- **v20's three** (ec3f22af, 41925c06, 141bb377): keep them until v22 has settled. Reverting v22 makes v20 the rollback again.
- **On this PC, keep the plan and hosts file of every release whose hosts we keep.** Its hosts can't be reused or checked
  without them, and at 33 MB each they are too big for a public repository. Two copies: `C:\work\the-finals-outfit\release-plans\`
  and `E:\Coding\the-finals-outfit\scripts\generated\release-plans\`. `scripts/release-hosts.json` has their sha256. The bump
  makes both copies, and both scripts here check the hash first and bring a missing file back. **With no good copy left, the
  way out is `UNCHANGED=upload`.**
- Keep v21's three staged folders on E: too: staging the gated Worker needs a local copy of every mesh host.

**When to do a full release again** (`UNCHANGED=upload`): when a release would need more than eight reconstruction hosts. v22
needs five, and each release like it adds one leaf, so that is about four releases away. Every host is one more connection
for visitors and one more thing that must not be deleted.

**For the next release:** give `--previous` once per earlier release, newest first; start its listing from the "at" time in
v22's; and put new files in new folders, because each new file in an existing folder needs a route of its own.

## What the user's go covers

**Before the go**, staging needs a time from the user or the steward. It downloads nothing.

**Covers:** uploading v22's files (about 750 MB before compression) to the asset host; the bump commit; merging this one PR into main, which deploys the
site; the live checks; closing the six included PRs as merged.

**Doesn't cover, each needs its own yes:**
- removing any old deployment;
- redeploying the gated Worker (asset lockdown), or any other Worker;
- any Supabase migration (this release has none);
- showing Android's View in AR to everyone. The go puts it live only at `?arview=1`, for the user's phone check. After that
  passes, it is one line: `WEBXR_FLAG` in `src/lib/ar-flag.ts`;
- turning on iPhone AR (`VITE_AR_QUICK_LOOK`), which lets visitors save the 3D file;
- the items held out of the sweep: the sport medals that wait on a decision, and the three body cosmetics;
- the Season 12 waterproof boots, held for a defect.
