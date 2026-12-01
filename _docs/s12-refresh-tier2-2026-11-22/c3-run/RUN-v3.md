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
| index | exit 0. It stages 179 materials. `public/models/reconstructed-s12-c3-preview-v3/preview.json` lists 179 `reboundMaterials`, 190 implemented, `addedMeshes` 0. |

- If the active index has moved since 3d495267, send `v3/prepare-cohort.out` before going on.
- If anything else differs, stop and send the tier-2 session the step's `.out` file.

## Follow-up
Held for their own routes:
- **VaiiyaVestHologram and PufferVest:** the builder qualification lane (see RUN-v2.md).
- **LongCurly:** the hair route. It needs a hair-batch rebuild of the 6 variants and the base on the Season 12 mesh,
  with its face overlays.
