# C3 run: the materials on the C3 meshes, on map v1 (for the main-folder session)

Prepared 30 Nov 2026 by the S12 tier-2 session. It follows the same route as C2 (`../c2-run/RUN.md`).

**No apply here.** Every step writes only new folders, and the tool itself refuses the active folder.

> **1 Dec 2026: v1 ran and failed at the index stage.** Its index refused 4 rebound materials whose Season 12 recompiles
> the builder does not qualify. The re-run is v2: see `RUN-v2.md`. This file stays as v1's record.

## What it builds

The wave is batch C's C3 (`../BATCH-C-REPLAN-2026-11-28.md`: the planner's 25 "C2" rows) plus the 14 R/U meshes the
coordinator moved to a material run on 28 Nov (`ru-reads-v1/sort.tsv`). That is 39 meshes, listed in `wave-meshes.json`.
- Their Season 12 meshes changed UVs or UV sets, or moved.
- The material instances bound to their slots are therefore rebuilt from the 17 Nov build on map v1, and rebound in a
  private preview (`rebindKeptMaterials`).
- Parts on other meshes keep their active bindings.
- The meshes and masks move later, with the materials, in one refresh patch.

## Inputs checked here

**Ids.** `ids.json` holds 215 items: every supported item whose parts show one of the 39 meshes (active `03822381…`).

**Drift** (`drift/v1`, 18 s; probe properties mode, pak DAs only). 188 items are identical and 27 differ:

| Items | What differs | Verdict |
|---|---|---|
| 8 BikerJacketHoodie | `VisualParts`: one appended `MeshMergeModifiers` override | admitted by the #109 rule (as for C2's starter pants) |
| 9 TacticalHelmet / ElfPrincessMask / AsianMask | `Slots` only (`EBodySlot::Eyewear` added) | neutral: listed in `neutral-drift.json` |
| 1 MarinePants Vaiiya | `AudioTags` only | neutral: listed in `neutral-drift.json` |
| 7 CombatPants | a new `CombatPants_Cloth` material slot, and the part is now wrapped by `SK_Military_CombatPants_M_ClothSim` | **held**: needs its own route (definition refresh and a cloth-sim proxy) |
| 2 TacticalGlasses | the slot moved from Facewear to Eyewear; YellowOspuze became a static mesh on `eyewear_attachment` | **held**: a definition and catalog change |

**Coordinator's decisions (1 Dec 2026).**
1. **Proxy-wrap rule:** yes for C3, with C2's conditions. The proxy-wrapped part must be off the wave's meshes and
   already supported live; the wave never touches it; it is recorded per item. One capture per item for the 7 must
   show the wrapped part unchanged from live.
2. **Neutral drift:** the 10 ids are admitted as neutral and recorded per id, because rendering is unchanged.
3. **Holds:** all three are agreed.

The BikerJacketHoodie items go through the #109 rule.

**Catalog slot follow-up (not shipped in C3).** Season 12 adds `EBodySlot::Eyewear` to TacticalHelmet ×6
(base greencamo, junglecamo, redglow, rescue, snowcamo, swat), ElfPrincessMask ×2 (metal, metal-blue) and
`attachment-asianmask-withheadphones`. That is a slot-conflict change for the catalog's owner. The stored
definitions keep their slots in C3.

**Proxy wraps.** C2's rule is kept: a proxy-wrapped part on a non-wave mesh of an already supported item stays as
admitted. 7 items use it (TigerWarriorArmour ×3, CaptainCape, PirateCape, WorkUniforms_Tie ×2).
- TraditionalPoncho's wave mesh itself is proxy-wrapped without evidence, so its 1 item is refused (**held**).

**Dry run** against the root's inputs on active `03822381…`:
- 205 rows and 36 wave meshes with items;
- 189 rebind materials;
- 7 LongCurly hair items carry material parameters;
- 10 skipped: the 7 CombatPants, the 2 TacticalGlasses and the Poncho.

## Commands (Git Bash, from `E:\Coding\the-finals-outfit`)

Requirements:
- the root app on 5174 (serve-5174) for the gpu stage;
- run step 4 in the background;
- run it as the PC's only heavy job, on the PC steward's slot.

```bash
cd /e/Coding/the-finals-outfit
C=_docs/s12-refresh-tier2-2026-11-22/c3-run

# 1. Bring this folder in as untracked files. PR #148's merge is held, so take it from its branch.
test ! -e $C && git fetch origin claude/s12-batchC-c3-2026-11-30 && git archive FETCH_HEAD $C | tar -x && ls $C

# 2. Copy in the 17 Nov definitions the drift gate read (new files only).
test ! -e $C/drift/v1/extract && cp -r .claude/worktrees/angry-darwin-c51aab/$C/drift/v1/extract $C/drift/v1/extract && ls $C/drift/v1/extract | wc -l
#    expect 217 (215 definitions plus assets.json and source-run.json)

# Steps 3-4 run on the PC steward's slot, through the detached waiter `slot-a.sh` (see "Slot A" below). The lines here
# are what it runs.
# 3. Freeze the cohort and write batch-attached.json.
node --import tsx $C/prepare-cohort.mjs > $C/prepare-cohort.out 2>&1; echo "cohort exit $?"; head -30 $C/prepare-cohort.out

# 4. Source, build, gpu, index.
bash $C/run-v1.sh > $C/run-v1.out 2>&1; echo "c3 v1 exit $?"; cat $C/run-v1.out
```

## Slot A: the detached waiter (PC steward's chain rule)

After steps 1–2, launch `slot-a.sh` detached, with an absolute script path (`bash -lc` can start in `$HOME`), so a session stop cannot kill it (PowerShell):

```powershell
$cmd = '"C:\Program Files\Git\bin\bash.exe" -lc "bash /e/Coding/the-finals-outfit/_docs/s12-refresh-tier2-2026-11-22/c3-run/slot-a.sh"'
(Invoke-CimMethod -ClassName Win32_Process -MethodName Create -Arguments @{CommandLine=$cmd; CurrentDirectory='E:\Coding\the-finals-outfit'}).ProcessId
```

What the waiter does:
- **Turn:** it waits until `slot/heavy-outfit.done` is newer than `slot/heavy-outfit.started` and no other `.started`
  is open.
  - Fallback: after 1 Dec 18:30Z with no `heavy-outfit.started`, it goes once nothing is open.
  - It gives up at 2 Dec 06:00Z, writing no marker.
- **Markers:** it writes `slot/s12-c3-run.started` and re-checks for a rival after 10 s. It always writes
  `slot/s12-c3-run.done` (result, exits, `portsStillOpen`).
- **Run:** steps 3–4. serve-5174 starts only after the build stage passes.
- **Cleanup:** at the end it stops serve-5174 and any headless browser it started.
- **Log:** `slot-a.log`.

Give the PC steward the PID it prints and the give-up time.

## What success looks like

| Step | Expect |
|---|---|
| 3 | exit 0; `"rows": 205`, `"driftAdmission": {"neutral-keys": 10, "identical": 181, "season12-import": 6, "merge-modifier-only": 8}`, `"proxyWrapKeptSupported": 7`, `"rebindKeptMaterials": 189`, `"itemsWithOtherParts": 73`, 10 skipped (7 CombatPants, 2 TacticalGlasses, 1 TraditionalPoncho) |
| source | exit 0. Record the choice and default-material counts, any extracted mesh and anything unresolved. |
| build | exit 0; `buildErrors` {}, `auditBlockers` {}, `cpuPassed` equal to `built`. `built` can exceed 189: the build covers every cohort choice material. |
| gpu | exit 0; 0 failed |
| index | exit 0; `public/models/reconstructed-s12-c3-preview-v1/preview.json` lists 189 `reboundMaterials`, 205 implemented, `addedMeshes` 0 |

- If the active index has moved since `03822381`, step 3 can differ. Send the `.out` file before going on.
- **View gate.** The source stage's View gate decides four non-plain roots:
  - LongCurly (`M_Hair_Metahuman_01`, reads View fields);
  - VaiiyaVestHologram (`M_FloatingHologram`);
  - PufferVest (one hologram variant);
  - JesterHat (`M_CharacterEmpty` part).

  A refusal there is a result: send the `.out` file.
- If any other number differs, stop and send the tier-2 session the step's `.out` file.

## What it writes
- `scripts/generated/shader-probe/s12-c3-v1`;
- `public/models/reconstructed-s12-c3-v1/` and `public/models/reconstructed-s12-c3-preview-v1/`;
- the logs in this folder.
