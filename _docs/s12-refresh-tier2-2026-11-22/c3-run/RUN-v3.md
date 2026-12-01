# C3 v3: C3 v2 plus LongCurly held (for the main-folder session)

Prepared 1 Dec 2026 by the S12 tier-2 session. **No apply here.** It writes only new folders. Read `RUN-v2.md` first;
v3 changes one thing.

## What v2 did (13:04:01–13:16:17Z, base 3d495267)
- **Cohort, source, build and gpu matched RUN-v2.md.** The cohort had 197 rows and 180 rebind. buildErrors was only
  redglow. GPU: 249 materials, 0 failed.
- **The index staged 179 materials**, then refused: "rebindKeptMaterials names a material the batch did not stage:
  MI_LongCurly_Black" (prepare-accessory-defaults.py:1102).
  - v1 never reached this check; it failed earlier, at :1037.

**Cause: the attached route cannot rebuild the 7 LongCurly hair items at all.**
- **Every one is gated.** It activates scalp `OverrideParameters` on `shader_head_shader` (MI_Head_Scalp_LongCurly_Base
  plus a colour scalp). The attached route refuses this ("the viewer applies only hair overlays to the face").
  - Live admitted them through the hair face-overlay route instead.
  - So the index never implements them, and nothing needs the plain MI_LongCurly_Black.
- **Their hair binds parameter variants**, not the plain material: `[MI_LongCurly_Black, MI_Hair_01_<colour>]`, from
  `reconstructed-hair-neutral-batch-v1`. An effectiveMaterials batch keeps an existing variant; it has no rebind for
  variants.
  - v2 built the 6 variants (variant-resolution.json), and the index kept the live ones. That is why it reports
    "0 parameter variants".
- The LongCurly mesh's UVs changed. Moving it under the old variants would break the hair, so it is held like the other
  two.

## What v3 changes: `held-v3.json` = v2's holds plus `SK_LongCurly_M`
Nothing else changes:
- `prepare-cohort-v3.mjs`, `run-v3.sh` and `slot-a-v3.sh` are the v2 files with v3 names (folder `v3/`, marker
  `s12-c3-v3`, folders `s12-c3-v3`).
- Every other batch key is equal to v2's.
- The 7 LongCurly items stay exactly as live. The `_L` sibling question for LongCurly goes with the hair route.

**Checked before the run**, against v2's resolver output (`s12-c3-v2/resolver/candidate.json`, which resolves every
ready item):
- No part on a held mesh binds a v3 rebound material, so the patch cannot change a held item.
- Every v3 cohort id binds at least one rebound material plainly. This is the index's "re-advertised cohort id"
  check (:1150), which v2 never reached.
- No v3 item is parameter-gated, so `implemented` should equal the cohort.

## Index pre-flight: passed on the CPU before any slot (the PC steward's request)
`preflight-index.py` runs the real index stage before the GPU slot. The reports are in `preflight/`.

**Setup.**
- Inputs: copies of v2's work folder and runtime `staging/` (v3's 190 items are a subset of v2's 197).
- The sandbox is in the tier-2 worktree, never the root:
  - `scripts/generated/shader-probe/s12-c3-v3-preflight`;
  - `public/models/reconstructed-s12-c3-v3-preflight`;
  - `public/models/reconstructed-s12-c3-preview-v3-preflight`.

**A. Independent checks.** These list every failure at once:
- each rebound name was built by the batch, is bound by the active index, resolved at source, has no build error, and
  is CPU/GPU accepted and not audit-blocked;
- each rebound name is needed by an implemented item, so it gets staged;
- no item is parameter-gated or has face variants;
- no rebound material is bound through a parameter variant;
- every cohort id binds a rebound material plainly;
- every other binding is kept or validated;
- no held-mesh part binds a rebound material;
- the keep-live manifests exist and are not rebound.

**B. The real `prepare-attached-batch` index stage** (`stage_index`), on the sandbox.
- `ready_source()` is narrowed to v3's items. Each must equal v2's planned item exactly, apart from paths into the
  sandbox copy.
- v2's parameter variants are narrowed to v3's overlay slots. v3 has none.
- Only three location guards are widened, to the worktree's `public/`; every content check is unchanged:
  - stage-validated-materials' public/models check;
  - build-assembly-assets' public check;
  - the Rebaser's public check.

| Batch | A | B |
|---|---|---|
| v3 (190 / 179) | **0 failures** | **ok**: candidates 190, implemented 190, addedMeshes 0, addedMaterials 179, reboundMaterials 179, readvertised 190, deferred none; supportedItems 2955, equal to live |
| v2 (197 / 180), as a control | 20 failures: 7 LongCurly items gated; MI_LongCurly_Black variant-bound ×6 and never needed (:1102); 6 ids bind no rebound plainly (:1150, the next check v2 would have hit) | the same error v2 hit in its slot: "rebindKeptMaterials names a material the batch did not stage: MI_LongCurly_Black" |

A v1 control is not possible on v2's folders: v1's 8 held items are not in v2's source plan. v1's refusals (4 unbuilt
materials) are exactly A's "not built / unresolved / build error / not accepted" rows.

### Every index refusal from :1102 on (coordinator's list)
Classes:
- (a) checked: by A against v2's resolver output, or run by the real stage in B;
- (b) cannot fail for v3;
- (c) cannot be checked offline.

Line numbers refer to `prepare-accessory-defaults.py` (root copy) unless named. Nothing after `stage_index` in
`prepare-attached-batch.py index()` raises.

| Line | Refusal | Class | Evidence |
|---|---|---|---|
| :1102 | rebindKeptMaterials names a material the batch did not stage | (a) | A: 0 rebound names unneeded or variant-bound. B: 179 staged and 179 rebound. |
| :1109 | A rebound material URL does not resolve | (a) | B: all 179 resolve |
| :1114 | Conflicting meshes / materials | (a), (b) | B ran it. The only additions are the 179 rebound materials (0 meshes, 0 variants), and rebound conflicts are allowed. |
| :1118–1119 | the resolver subprocess (`check-assembly-coverage.mjs`, active and preview) | (a) | B ran both |
| :1132 | The batch changed readiness outside its declared cohort | (a) | B; supportedItems 2955, equal to live |
| :1147 | Existing source assembly changed | (a) | B: every changed ready row differs only by rebound material URLs |
| :1150 | A re-advertised cohort id does not bind a rebound material | (a) | A: 0 ids. B: readvertised 190. |
| :1151 | Preview differs from candidate readiness | (a) | A: no gated items, no face variants. B: implemented 190, equal to the cohort. |
| :1181 | Missing runtime dependency | (a), (b) | B, with the preview in the worktree. In the real run the preview is in the root's `public/models`, beside the active index, as in C0–C2, and every reference resolves the same way. |

Named as (c), not blocking:
1. **The real run's own outputs.** The pre-flight used v2's source, build and GPU outputs; v3 makes its own.
   - The build is deterministic: v1 and v2 staged byte-identical results. That covers all 249 shared material
     manifests and all 260 shaders, and every v2 texture exists in v1 under the same content hash.
   - The GPU stage is a fresh browser run, so it cannot be repeated offline. It passed with 0 failed and max error
     1.53e-05 in both v1 and v2. `run-v3.sh` retries only a page-load timeout, at most 3 times.
2. **`ready_source()` at index.** If the active index, the catalog or any recorded source input changes between
   v3's source stage and its index stage, the index stops with "Source input changed since the source stage". That
   depends on no apply landing during the run.
3. **The three widened location guards.** They are relaxed only in the sandbox. The real folders sit where the guards
   expect them (the root's `public/models`, as in C0–C2), so in practice this is (b).

## Commands (Git Bash, from `E:\Coding\the-finals-outfit`)

```bash
cd /e/Coding/the-finals-outfit
C=_docs/s12-refresh-tier2-2026-11-22/c3-run
for f in prepare-cohort-v3.mjs held-v3.json run-v3.sh slot-a-v3.sh RUN-v3.md; do test ! -e $C/$f || echo "exists: $f"; done
git fetch origin claude/s12-batchC-c3-2026-11-30 && git archive FETCH_HEAD $C/prepare-cohort-v3.mjs $C/held-v3.json \
  $C/run-v3.sh $C/slot-a-v3.sh $C/RUN-v3.md | tar -xk && ls $C/*-v3.* $C/RUN-v3.md
```

Launch it detached, as v2 (PowerShell): `slot-a-v3.sh <after-marker> <give-up UTC YYYYmmddHHMM>`.

```powershell
$cmd = '"C:\Program Files\Git\bin\bash.exe" -lc "bash /e/Coding/the-finals-outfit/_docs/s12-refresh-tier2-2026-11-22/c3-run/slot-a-v3.sh <after-marker> 202612021800"'
(Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$cmd; CurrentDirectory='E:\Coding\the-finals-outfit'}).ProcessId
```

## What success looks like

| Step | Expect |
|---|---|
| cohort | exit 0. `"rows": 190`. `"driftAdmission": {"neutral-keys": 10, "identical": 166, "season12-import": 6, "merge-modifier-only": 8}`. `"proxyWrapKeptSupported": 7`, `"withParameters": []`, `"rebindKeptMaterials": 179`, `"heldSkipped": 15`, `"keptLive": ["MI_CharacterEmpty", "M_CharacterEmpty"]`, `"itemsWithOtherParts": 65`. 25 skipped: 9 drift, 1 TraditionalPoncho, 15 held. `activeAssetsSha256` 3d495267…. These are the dry run's numbers on 3d495267. |
| source | exit 0 |
| build | exit 0. `cpuPassed` equals `built`. buildErrors and auditBlockers name at most `mi-characterattachment-redglow` (kept live). |
| gpu | exit 0; 0 failed |
| index | exit 0. It stages 179 materials. `public/models/reconstructed-s12-c3-preview-v3/preview.json` lists 179 `reboundMaterials`, 190 implemented, 190 readvertised, `addedMeshes` 0, nothing deferred, and `supportedItems` 2955. This is the pre-flight's result. |

- If the active index has moved since 3d495267, send `v3/prepare-cohort.out` before going on.
- If anything else differs, stop and send the tier-2 session the step's `.out` file.

## Follow-up
Held for their own routes:
- **VaiiyaVestHologram and PufferVest:** the builder qualification lane (see RUN-v2.md).
- **LongCurly:** the hair route. It needs a hair-batch rebuild of the 6 variants and the base on the Season 12 mesh,
  with its face overlays.
