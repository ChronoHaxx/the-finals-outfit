# Reconstruction release 2 Dec 2026 (v21): Heavy public, Light G1/G2, tiger

**Authorization:** the user's typed "go" (2 Dec ~00:01Z) to the combined ask: merge the seven PRs, upload v21, then
bump and merge #144 (Heavy public) once CLEAN with green CI, and run the live checks. It does not cover the gated-Worker
redeploy. The upload ran as an E:-lane job with the PC steward's slot (claimed 21:26:08Z, `.done` 21:55:56Z).

**What ships:** the active index `assets.json` **3d495267** (the local index v21 was planned from; `run-upload.sh`
refuses any other). The live index before this release is b5327514 (v20).

| Apply | Publish list | Rows |
|---|---|---|
| Light G1 (`archetypes-2026-11-22/light-g1-apply-2026-11-29/`) | `publish-list.tsv` dfff77a9 | 4 |
| Heavy body (`archetypes-2026-11-22/heavy-apply-2026-11-29/`) | `publish-list.tsv` ae33ccc3 | 709 |
| Tiger (`s12-refresh-tier2-2026-11-22/tiger-apply-2026-11-29/`) | `tiger-patch-on-d99554ca.publish.txt` 5e9ca842 | 10 |
| Light G2 (`archetypes-2026-11-22/light-g2-apply-2026-11-30/`) | `publish-list.lf.tsv` 881a48e8 | 11 |
| Heavy kit (`archetypes-2026-11-22/heavy-kit-apply-2026-12-01/`) | `publish-list.kit.tsv` efa92b05 | 20 |

## Gate (`gate-v1.txt`, `expected-lists.tsv`)
- Plan v21 (7fba4827…, 50,442 files: 20,000 / 20,000 / 10,452) against v20 (49,692).
- **754 added = exactly the union of the 5 lists**, 1 changed (`assets.json`), and 4 named removals: the two tiger
  materials (`.json` and `.glsl`) in `reconstructed-s12-c1-v1` and `reconstructed-s12-c2-v1`, which the tiger patch
  re-points. The old hosts keep serving them.
- The first gate run (1 Dec 12:53Z) failed on exactly those 4 removals, before they were named; nothing was staged then.

## Hosts (`hosts-v1.json`)
| Setting | Before | After |
|---|---|---|
| RECONSTRUCTION_BASE (control) | ec3f22af | **8dfa5134** |
| Route leaves | 41925c06 (170) / 141bb377 (654) | **01b0e1a4** (149) / **fd6c80d7** (678) |

- Staging hard-linked everything except new files from the v20 folders (leaf 1: 0 fresh; leaf 2: 10 fresh; control: 748
  fresh). Cloudflare took 1 + 5 + 748 new files (`run-upload.txt`).
- The upload folders are in the root's `scripts/generated/release-2026-12-01/_assets-upload/`.
- Rollback: the "Before" hosts.

## Checks (agent, under the user's standing waiver)
- The repo verifier passes. All 755 added and changed files pass on their routed hosts (`hosted-files-v1.json`: 200,
  CORS, immutable, gunzip sha256; 743 gzipped meshes). All 3 deployments pass (`check-deployment-v1-00*.json`).
- The app checks for this build are in `functional-review.md` (runs 6, 8 and 9 of #151, on this same local index).
- Live checks 7-8 run after #144 merges; their results go in `functional-review.md`.

## Known issue
- In a scene backdrop the scene's fixed camera is framed for Medium, so Heavy's head is cut off there. The fix is draft
  PR #155 (Heavy follow-ups), which waits on its own browser check.
