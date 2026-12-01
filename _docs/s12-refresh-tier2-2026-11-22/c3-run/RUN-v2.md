# C3 v2: the C3 material run again, with two meshes held (for the main-folder session)

Prepared 1 Dec 2026 by the S12 tier-2 session. **No apply here.** Like v1, it writes only new folders.

> **v2 ran 13:04–13:16Z and failed at the index stage:** MI_LongCurly_Black was rebound but never staged. The re-run is
> v3: see `RUN-v3.md`. This file stays as v2's record.

## What v1 did (1 Dec, 10:29:55–10:42:45Z, base 3d495267)
- **Cohort, source, build and gpu passed.**
  - The cohort matched RUN.md exactly: 205 rows, 189 rebind.
  - GPU: 263 materials, 0 failed.
- **The index stage refused** 4 of the 189 rebound materials, because their builds did not pass. The 17 Nov build
  recompiled their programs, and the builder does not yet qualify those recompiles:

  | Material | Refusal | On |
  |---|---|---|
  | MI_FloatingHologram_SponsorTrackSeason5 | unqualified hologram program (source) | VaiiyaVestHologram, its only material |
  | MI_Streetwear_PufferVest_Nylon_ApeSquad | unrecognised layered emission program (build) | PufferVest |
  | MI_CharacterEmpty, M_CharacterEmpty | not the pinned M_CharacterEmpty program (source) | JesterHat's bells slot |

- The build also listed two errors outside the rebind list, which RUN.md missed:
  - `mi-characterattachment-redglow`: the TacticalHelmet redglow attachment. It is not rebound, so it keeps its live
    binding.
  - `mi-streetwear-hood-cotton-apesquad`: the ApeSquad item's hood.

## Why a fresh run, not `run-v1.sh index`
The index stage re-checks the batch file's hash from the source stage (`ready_source()`: "Source input changed since the
source stage"). So editing v1's `batch-attached.json` cannot restart at index. v1's files and folders stay as its record.

## What v2 changes: `held-v2.json`, nothing else
- **Held meshes** keep their parts entirely live. An item with no other wave part is skipped as held.
  - **VaiiyaVestHologram:** its only material cannot be rebuilt. Its UVs changed and the live material reads UV0.
  - **PufferVest:** ApeSquad cannot be rebuilt. Its UVs changed and the live material reads UV0 and UV1, so moving
    the mesh would break ApeSquad.
  - 8 items stay exactly as live: military-combatvest-windbreaker, municipal-torso-cotton-vaiiyas7sp and the 6
    streetwear-puffervest items. Neither mesh nor any of their 7 materials go into the C3 patch.
- **Keep-live materials:** MI_CharacterEmpty and M_CharacterEmpty are never drawn (the live manifest discards every
  fragment and has no UV sets). They stay out of `rebindKeptMaterials`. JesterHat still moves, with its 2 layered
  materials rebound.
- **The rest is unchanged:**
  - `prepare-cohort-v2.mjs` is `prepare-cohort.mjs` plus the held-v2 handling. It has must-use checks: every held
    mesh and every keep-live material must be met, or it stops.
  - `run-v2.sh` is `run-v1.sh` with v2 folders. Every other batch key is equal to v1's.
- v2's rebind list is a subset of v1's without the 4 refused materials. So no material that was unresolved in v1 or
  failed its build is in it.

## Commands (Git Bash, from `E:\Coding\the-finals-outfit`)

```bash
cd /e/Coding/the-finals-outfit
C=_docs/s12-refresh-tier2-2026-11-22/c3-run
# 1. Bring in the five v2 files only (all new; nothing existing is overwritten; PR #148's merge is still held).
for f in prepare-cohort-v2.mjs held-v2.json run-v2.sh slot-a-v2.sh RUN-v2.md; do test ! -e $C/$f || echo "exists: $f"; done
git fetch origin claude/s12-batchC-c3-2026-11-30 && git archive FETCH_HEAD $C/prepare-cohort-v2.mjs $C/held-v2.json \
  $C/run-v2.sh $C/slot-a-v2.sh $C/RUN-v2.md | tar -x && ls $C/*-v2.* $C/RUN-v2.md
# drift/v1/extract from v1's step 2 is reused as it is.
```

2. Launch the waiter detached (PowerShell). The first argument is the slot marker C3 v2 goes after; the second is the
   give-up time (UTC YYYYmmddHHMM). Example:

   ```powershell
   $cmd = '"C:\Program Files\Git\bin\bash.exe" -lc "bash /e/Coding/the-finals-outfit/_docs/s12-refresh-tier2-2026-11-22/c3-run/slot-a-v2.sh wuwa-measure 202612021800"'
   (Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$cmd; CurrentDirectory='E:\Coding\the-finals-outfit'}).ProcessId
   ```

   - Turn: `<after>.done` newer than `<after>.started`, and no other open `.started` (one older than 6 h counts as
     crashed).
   - It writes `slot/s12-c3-v2.started` and `.done`, with the 10 s rival check, `portsStillOpen` and the cleanup, all as
     in v1.
   - It refuses to start if `v2/cohort-v2.json` already exists.
   - Logs: `v2/slot-a.log`, `v2/prepare-cohort.out`, `v2/run-v2.out`, `v2/batch-attached-*.out`.

## What success looks like

| Step | Expect |
|---|---|
| cohort | exit 0. `"rows": 197`. `"driftAdmission": {"neutral-keys": 10, "identical": 173, "season12-import": 6, "merge-modifier-only": 8}`. `"proxyWrapKeptSupported": 7`, `"rebindKeptMaterials": 180`, `"heldSkipped": 8`, `"keptLive": ["MI_CharacterEmpty", "M_CharacterEmpty"]`, `"itemsWithOtherParts": 65`. 18 skipped: 9 drift, 1 TraditionalPoncho, 8 held. `activeAssetsSha256` 3d495267…. These are the dry run's numbers on 3d495267 at 11:0xZ. |
| source | exit 0. Its unresolved list may still name materials outside the rebind list, as in v1. |
| build | exit 0. `cpuPassed` equals `built`. `buildErrors` and `auditBlockers` name at most `mi-characterattachment-redglow` (kept live). |
| gpu | exit 0; 0 failed |
| index | exit 0. `public/models/reconstructed-s12-c3-preview-v2/preview.json` lists 180 `reboundMaterials`, 197 implemented, `addedMeshes` 0 |

- If the active index has moved since 3d495267, the cohort numbers can differ. Send `v2/prepare-cohort.out` before
  going on.
- If anything else differs, stop and send the tier-2 session the step's `.out` file.

## What it writes
- `scripts/generated/shader-probe/s12-c3-v2`;
- `public/models/reconstructed-s12-c3-v2/` and `public/models/reconstructed-s12-c3-preview-v2/`;
- `_docs/.../c3-run/v2/`.

## Follow-up (not in C3)
The held meshes wait for the builder to qualify two Season 12 recompiles:
- M_FloatingHologram, for VaiiyaVestHologram;
- the layered emission program, for PufferVest ApeSquad.

The same kind of refusal also hit the glass instance program (MI_Goggles_Glass ×3), M_CNS_Glitch and the TacticalHelmet
redglow attachment. None of these are rebound in C3.
