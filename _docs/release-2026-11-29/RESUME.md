# Release 29 Nov (v20): deferred, resume after the Tue 1 Dec 21:00 UTC usage reset

**Status (29 Nov):** DEFERRED. Nothing was read, staged or uploaded, and live is unchanged (#129, 47362ea: d84f89ae on
4a0f9a72 / e1f6dd73 / c18435c2). The PC steward granted the heavy slot on condition that the whole job runs unattended
with a single atomic live step. That cannot hold now, for two reasons:
- the post-A index sha is not known yet;
- the merge needs a Claude turn that looks at the captures.

Authorization: the user typed "A, release" in coordinator session 213d4e at 14:26:15 UTC. It covers the uploads, the
release PR, merging on pass and the live check. It does not cover the gated-Worker redeploy.

## Preconditions (check each before step 1)
1. The coordinator has sent the post-A `assets.json` sha and the A apply record with its publish list.
2. The steward has granted the heavy E: slot. Write `E:\Coding\_ops\pc-steward\slot\finals-release.started`.
3. The active index in the root equals the post-A sha, and `archetypes` holds only `light` (Heavy must not ship).
4. The branch `claude/release-2026-11-29` (from main fe3f202) is current with main: merge main in if it moved.

## Gate lists (the plan diff against v19 must equal their union plus the index files)
- Light after C1/C2: `_docs/archetypes-2026-11-22/light-after-c1c2-apply-2026-11-28/publish-list.tsv` (eed8b43e, 13 rows).
- S12 cascade + admits: `_docs/s12-refresh-tier2-2026-11-22/casc-apply/publish-list.tsv` (60 Medium re-points).
- Light after cascade: `_docs/archetypes-2026-11-22/light-after-cascade-apply-2026-11-29/publish-list.tsv` (f4d26ebd).
- The A patch: the coordinator sends this record.

Light lists use tsv column 2, relative to `models/`. Check each S12 list's format with `head -1` first: the 27 Nov lists
were `public/`-relative. Anything extra or missing stops the run; report it to the coordinator.

## Steps (Git Bash, from this worktree; each step is resumable)
1. **Plan** (reads ~16 GB; it took 58 min under load and ~20 min when E: was quiet):
   `ASSET_SOURCE_DIR='E:\Coding\the-finals-outfit\public' ASSET_PLAN_OUT='<WT>\scripts\generated\release-2026-11-29\shard-plan-v1.json' node scripts/stage-assets.mjs v20-release-20261129 --reconstruction-only --auto-shard`
   (run with `MSYS_NO_PATHCONV=1`). If a plan already exists, delete it, or use a new `-v2` name.
2. **Diff and gate:** `node _docs/release-2026-11-23/tools/diff-plans.mjs <root>/scripts/generated/release-2026-11-27/shard-plan-v1.json <G>/shard-plan-v1.json <G>/plan-diff-v1.json`.
   Then compare added + changed with the union of the lists, as in `_docs/release-2026-11-27/README.md` (Gate).
3. **Stage, upload and verify** (unattended; live is untouched): `bash _docs/release-2026-11-29/run-release.sh`.
   - It hard-links the unchanged files from the v19 folders and uploads 3 new immutable deployments (`rel-1129-shard-00N`).
   - Then it runs the repo verifier, the per-file hosted check of every added and changed file, the deployment checks and
     `asset-shard-config` → `settings-v1.json`.
   - Resume: a stage step refuses an existing folder, so check `run-release.log`. For a shard that is already uploaded, reuse its host
     from its `wrangler-v1-shard-00N.log`.
4. **Repo edits:** write `settings-v1.json` `build.VITE_RECONSTRUCTION_ROUTES` + newline into
   `src/data/reconstruction-routes.json`, and change `RECONSTRUCTION_BASE` in deploy.yml (only that line). Add a patch
   note (CRLF file) and move the ROADMAP stamp to it.
5. **Checks:**
   - Run `_docs/release-2026-11-27/tools` (`run-checks.ps1` pattern, with the new hosts): tsc, tests (the 8 fixture
     ENOENT are known), build, and `check-production-routed.mjs`.
   - Then `light-two-step.mjs`. Light is public now (PR #131), so confirm LIGHT is offered without the flag and that
     Heavy is not.
   - Look at the captures at full size.
6. **PR, merge and live check:**
   - Open the PR with a body like #129's. Merge with `--match-head-commit` once CI is green and the PR is CLEAN. This is
     the **only live step**.
   - Then run `live-flag-check.mjs` (with the hosts updated) and the routed checker against the live site.
   - Write `finals-release.done` with the status, and send the coordinator one line at each step.

Upload folders go to the root's `scripts/generated/release-2026-11-29/_assets-upload/`; the record goes to `_docs/release-2026-11-29/`.
