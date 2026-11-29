# Reconstruction release 29 Nov 2026 (v20): Light +16, S12 cascade + admits (60)

**Authorization:** the user typed "A, release" in coordinator session 213d4e at 14:26:15 UTC on 29 Nov; the PC steward
verified it. It covers the uploads, this PR, merging it on pass and the live check. It does not cover the gated-Worker
redeploy. The heavy slot was granted by the steward. The 29 Nov deferral (`RESUME.md`) was lifted once the usage reset.

**What ships:** the active index `assets.json` **b5327514** (skin pairs f15a73a2 and supported-items 54e8789c, both
unchanged). `archetypes` holds `light` only: no Heavy file is in the plan. The live index was d84f89ae (#129).

| Apply | Index | Publish list | Files |
|---|---|---|---|
| Light after C1/C2 (`archetypes-2026-11-22/light-after-c1c2-apply-2026-11-28/`) | d84f89ae → 4043b71f | `publish-list.tsv` eed8b43e | 13 |
| S12 cascade (`s12-refresh-tier2-2026-11-22/casc-apply/`) | 4043b71f → … | tier-2 worktree `casc-patch/cascade-patch.publish.txt` f6ea62a4 | 5 |
| S12 admits (same record) | … → 1eb45412 | `casc-patch/admits-patch.publish.txt` e90c2470 | 55 |
| Light after cascade (`light-after-cascade-apply-2026-11-29/`) | 1eb45412 → 0f0456c9 | `publish-list.tsv` f4d26ebd | 1 |
| Light A (`light-a-patch-apply-2026-11-29/`) | 0f0456c9 → b5327514 | `publish-list.tsv` 6fa6ec4b | 2 |

## Gate
- Plan v20 (d23d45b8…, 49,692 files: 20,000 / 20,000 / 9,702) against v19 (de1e8c31).
- **76 added = exactly the 5 lists**; 1 changed (`assets.json`); 0 listed files missing.
- **9 removed**: S12 Medium paths that the cascade and admits re-pointed to `s12-refresh-tier2-v1/ru-reads/`. The
  coordinator confirmed these, with 0 references in the index or src. The old hosts keep serving them.

## Hosts
| Setting | Before | After |
|---|---|---|
| RECONSTRUCTION_BASE (control) | 4a0f9a72 | **ec3f22af** |
| Route leaves | e1f6dd73 / c18435c2 | **41925c06** (170) / **141bb377** (654) |

- Staging hard-linked everything except the new files from the v19 folders: 60 + 0 + 20 fresh files, 4 of them controls.
- Cloudflare took 37 + 1 + 20 new files.
- The upload folders are in the root's `scripts/generated/release-2026-11-29/_assets-upload/`.
- Rollback: the "Before" hosts.

## Checks (agent, under the user's standing waiver)
- The repo verifier passes. All 77 added and changed files pass on their routed hosts (200, CORS, immutable, gunzip
  sha256). All 3 deployments pass.
- tsc is clean. Tests: 1174 pass and 8 fail (the known fixture ENOENT).
- The build carries ec3f22af, 41925c06, 141bb377 and the note, and no 4a0f9a72.
- **Routed scenarios 25/25**, all hosts used. In the first run, `s12-c0-tee-c0b-tallsneakers` asserted the old C0b path,
  one of the 9 intended removals. With the expectation moved to `ru-reads/`, the re-run passes (`report-rerun-c0.json`).
- **Light** (`light-two-step.log`): LIGHT and MEDIUM are offered, with no HEAVY. Picking LIGHT loads `SK_Body_L` and the
  Light meshes from ec3f22af with no errors; I looked at the capture full size.
- The coordinator looked at the A captures (idle, kick, flex) and they PASS.
