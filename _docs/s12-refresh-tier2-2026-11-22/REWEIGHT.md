# Reweight review (3–4 Dec 2026, S12 tier-2 session)

**Asked by:** the coordinator, after C3 and the re-convert kit. 25 meshes whose 17 Nov read differs from live only in
skin weights: 23 R/U rows (`G/ru-reads-v1/sort.tsv`, route "reweight review") plus SkeletonWarriorHelmetChainmail and
EasternDemonMask (`G/oldbuild-reads-v1/`). `G` = `scripts/generated/s12-refresh-tier2-v1/` (gitignored); working files
are in `G/reweight-review/` (`PLAN.md` has the full trail).

## 1. 18 leave the review: the weights are our deliberate transfer

18 of the 25 are live from the proxy weight transfer (decision #15): `w121-transfer-t1` (14) and `w125-resweep-t2/t3`
(4). `dto-compare.py` → `dto-compare.json` `e56e17a5` compares the DTO each batch transferred FROM with the 17 Nov DTO:
17 are byte-equal, and TigerRobotBomberJacketStraps differs only in `LocalUVDensities` (a texture-streaming hint no build
step reads). The game did not change them, so live keeps the transfer. **Coordinator, 3 Dec: they leave; nothing ships.**

## 2. The 7 that stay

| Mesh | Live build | Why it differs |
|---|---|---|
| Traditional_LunarBoleroShortSleeve, _LunarDress, _LunarCape | reconstructed-meshes-batch-01 (own weights, 18a) | stale package |
| FancyDress_Gloves | w76-s12-wave-a-v3 | the game changed the joint list |
| Pirate_SeaBandolier | s12-bodytype-refresh-v1 | the game changed the joint list |
| Medieval_SkeletonWarriorHelmetChainmail | w58 (straight build) | not deliberate |
| Monsters_EasternDemonMask | g100 (raw, maxInfluences 1) | not deliberate |

Kit (`make-kit.py`, `build-candidate.sh`): spec `refresh-spec.json` `d8ed8d4d` (mesh-only); `merge-patch-rw.json`
`f6bc4818` on `a7a08a38` → `ba5d2a43`; staging `staging.tsv` `c090ce0e`; 7 GLBs, 3,659,532 bytes, in this worktree's
`public/models/s12-refresh-tier2-v1/meshes-reweight/`.

## 3. Captures (3 Dec 22:54–23:21Z, GPU lane, ok)

Live (`a7a08a38`) against the candidate, held animation frames with sway off, Masculine, front/side/back/full:
outfit-idle 6 s, tornado-kick 2.5 s, shoot-out 3.5 s. 168 shots, pair images with a ×30 diff in `G/reweight-review/diff/`.
At full size none of the 7 looks broken or visibly different: the Lunar tops, bandolier and gloves differ only in
shading; the chainmail curtain hangs slightly differently in the kick and emote; the demon mask barely changes.

**Coordinator, 3 Dec ~23:35Z: all 7 PASS** on fidelity (not looks): none of the live weights is deliberate, and the
fresh reads are the game's current weights, which matters most in poses not captured (wrist twist, a full-weight mask).

## 4. Kit re-verified on the root's active index (`index-diff.py` → `index-diff.json` `f9a6eb74`)

- `f6bc4818` applied in memory to the root's active `a7a08a38` gives `ba5d2a43`; skin-pairs unchanged.
- 14 leaves change: `url` and `sha256` of the 7 meshes, each url as the spec says. No material, mask, `_L`/`_H`, held,
  C3 or rc2 entry.
- 7 publish files: present, one link each, sha as `staging.tsv` and the index, absent from the root.
- Geometry, live GLB against the fresh read, all 7: the same primitives and materials, and identical positions, normals,
  UV0 and UV1. Only the skin attributes differ (the bandolier's fresh read has one joint/weight set; live has two).

## 5. Masks

Only SK_Pirate_SeaBandolier_M feeds a mask (its `bodyMaskUrl`; no item mask names any of the 7). The mask generator
projects the garment **skinned** into the A and idle poses, so new weights can move it even with identical geometry.
The proof (`G/reweight-review/masks/`) regenerates it with the generator the published record names (the root's
`scripts/shader-probe/build-unfitted-occlusion-masks.mjs`, `171587b9`) and the record's flags, from:
- orig: the batch's own preview index (mesh `00619781`): must reproduce the published file (`91a2485b`, 1,555 texels);
- live: `a7a08a38` (mesh `a6ecd955`);
- cand: `ba5d2a43` (mesh `5906630f`).

`setup.py` made the three indexes (copies, one link each; `masks/copied-paths.txt`). `slot.sh` runs `run.py` on the
GPU lane. Armed 4 Dec 15:52Z with the steward's yes (WMI pid 43432): after fresh-sweep-b's GPU stage, or after
janfeb-zfix if B has not started by 22:00Z; give-up 5 Dec 12:00Z.

**Ran 4 Dec 22:00:16–22:02:26Z** (L/H stopped wave B's hung run at 21:59Z, so B's `.done` released the waiter; slot
`.done` result ok, ports closed). `masks/compare.json`:
- orig reproduces `91a2485b` **byte for byte** (1,555 texels), so the regeneration is sound;
- live (`a6ecd955`) also gives exactly `91a2485b`: the live weights give the published mask;
- cand (`5906630f`) **differs**: 1,646 texels, the live 1,555 plus 91, none lost (166 body triangles covered in both
  poses, against 165). `masks/where.py` → `where.json`: all 91 sit on body triangles weighted to `chest_vpj_l`, at the
  edge of the existing patch on the left upper chest (bind pose x 0.12, y 1.55 m). In UV space they are a 1–3 texel band
  along the small patch's inner edge with a short tail, and 5 single texels along the long strip's edge
  (`masks/sheet-0.png`, `sheet-1.png`; full masks and `diff-live-vs-cand.png` beside them).

So, by the coordinator's rule, the kit carries the regenerated mask.

**Coordinator's rule (4 Dec):**
- The orig run must reproduce `91a2485b` byte for byte before live and cand count.
- If cand is byte-identical to live, the kit stays mesh-only.
- If it differs, the kit also carries the regenerated SeaBandolier body mask, with its own leaf in the index diff. The
  live, candidate and diff images go to the coordinator to judge at full size.
- Either way the final kit goes to the coordinator before 602.

## 6. Kit v2: the 7 meshes and the SeaBandolier mask (4 Dec)

`make-kit-v2.py` (v1 files unchanged) copies the cand mask to this worktree's
`public/models/s12-refresh-tier2-v1/coverage-rw/SK_Pirate_SeaBandolier_M.bodymask.png` (`990b3c92`, one link) and
writes `refresh-spec-v2.json` `865c2e23` (v1 plus the bandolier's `bodyMask`) and `staging-v2.tsv` `e4f840dc` (v1's 7
rows plus the mask row). `build-kit-v2.sh` → `merge-patch-rw-v2.json` `3e91d307` on `a7a08a38` → `f8e882ec`; 8 publish
files, 3,705,065 bytes. v1's `f6bc4818` is superseded.

`index-diff-v2.py` → `index-diff-v2.json` `82ad5bfc`, all checks pass:
- the patch applied in memory (to the worktree's copy of `a7a08a38`; `assets.json` and `skin-pairs.json` checked equal
  to the root's, because `apply()` requires a new mask to be in place beside the index) gives `f8e882ec`; skin-pairs
  unchanged;
- 15 leaves: url and sha256 of the 7 meshes, and the bandolier's `bodyMaskUrl` (no other mesh uses the old mask); no
  material, item mask, `_L`/`_H`, held, C3 or rc2 entry;
- 8 publish files present, one link each, sha as staging, the patch and the index, absent from the root;
- the mask is the cand run's output, projected from the staged mesh `5906630f`; geometry as in section 4.

**Coordinator, 4 Dec: kit v2 (`3e91d307`) VERIFIED; the mask PASSES.** Its own checks:
- The root's active index: `a7a08a38`, skin-pairs `f15a73a2`, supported-items `54e8789c`.
- Dry-applied with `apply-merge-patch.py --garments-only` to a scratch copy of the root's index, with the mask placed
  beside it: 7 meshes and 1 mask repointed, assets `f8e882ec` (as expected), skin-pairs unchanged.
- Its own leaf walker: 51,675 leaves, exactly 15 changed (url ×7, sha256 ×7, bodyMaskUrl ×1), only in the 7 mesh
  entries; nothing added or removed.
- The old fitmaskf1 mask URL is used once in the active index.
- Publish set: 8 files, one link each, sha as staging, 3,705,065 bytes, none in the root. The cand PNG is the kit
  mask `990b3c92`; live is `91a2485b`.
- The mask at full size (sheet-0, sheet-1, diff): green only, no red. It fits the reweighted strap sitting slightly
  further in.

**Condition for 602's apply:** the post-apply app check must include SeaBandolier front, side and back at full size.
That is the first render with the new mask beside the real index, so any hole would show there.

## Apply

Held. L/H's fresh sweep waves A and B are pinned to `a7a08a38` (none of their rows touches these 7 meshes); the release
point is after wave B's index stage, relayed by the coordinator. Kit v2 is verified by the coordinator (§6); it goes to 602 only when the coordinator
releases it, and 602's app check must include SeaBandolier front, side and back at full size.

**Released to 602 by the coordinator, 4 Dec 23:35Z**, after it confirmed wave B's index stage finished (23:30Z, L/H's
own log) with the active index still `a7a08a38`. Its brief to 602 carries the paths, the mask-first copy order
(`apply()` needs the mask in place), the `f8e882ec` expectation and the SeaBandolier views. The app check queues behind
L/H's GPU lane (~23:55Z). 602's record: `_docs/s12-refresh-tier2-2026-11-22/rw-apply-2026-12-04/`.

**Applied locally by 602, 5 Dec 01:42:31Z: `a7a08a38` → `f8e882ec`** (`rw-apply-2026-12-04/APPLY.md`). Gates passed;
`index-diff.json` byte-equal to `82ad5bfc`; leaf diff 15/0/0; app check 36/36 at full size on this kit's outfits,
poses and cameras. A bare-torso pass (15 shots) and a before pass on the `a7a08a38` entry plus a no-bandolier body
(30 shots) show no hole, gap or poke-through introduced at the strap edge.

**Coordinator, 5 Dec: the apply is VERIFIED** (active `f8e882ec`; its verification is in `APPLY.md`). The speck note
below is a low-priority follow-up with no kit change: a cross render at idle lshoulder-front (new mesh `5906630f` with
the old mask `91a2485b`, and old mesh `a6ecd955` with the new mask `990b3c92`) to tell the mask edge from the strap's
contact shading, only when a GPU slot is idle.

Cleanup, 5 Dec: the three mask outputs (`public/models/s12t2-cov/rw-{orig,live,cand}-seabandolier`, 9 files) moved to
`masks/records/` (byte-checked, then deleted by literal path; the other 488 coverage runs untouched).
`compare.json` still names their old paths. `s12t2-rw-cand` (`ba5d2a43`) and `s12t2-rc-cand-v2` (`a7a08a38`) stay
for the cross render.

**Follow-up note (from 602's apply):** a faint row of dark specks on the skin just outside the strap's lower edge at the
left shoulder, on a bare torso at close range only. In idle they appear after the reweight, where the strap rides
slightly higher; in the emote they were already there before it (`compare/zoom3-idle-lsf.png`, `z-idle-front.png`,
`z-emote-lsf.png`). Likely mask pinholes: the body discards wherever the linearly sampled mask exceeds 0.5
(`src/rig/BodyDecals.ts`), so a hidden texel the strap does not cover in that frame shows the darker inside of the
body, and their sparse spacing looks like isolated texels. Not yet shown: whether the idle ones are some of the 91 new
texels or old texels uncovered by the strap's new position. Proposed A/B (sent to the coordinator 5 Dec): the active
meshes with the old mask (`s12t2-rw-cand`, `ba5d2a43`) against the new, bare torso, idle and emote close-ups. If the new
texels cause them: prune isolated and 1-texel edge texels (or fall back to v1's mask); if not, it is the general
mask-edge-across-poses question for the generator, not this kit.

Cleanup, 4 Dec: the proof's 11 copies (`masks/copied-paths.txt`: the three `s12t2-rwm-*` indexes and the two mirrored
meshes) were deleted after checking each was a byte copy of an original still in the root, with no junction on its
path; only the folders this left empty were removed. Kept until the coordinator verifies the apply: the three mask
outputs `public/models/s12t2-cov/rw-*`, the candidate indexes `s12t2-rw-cand`, `s12t2-rw-cand-v2`, and the kit. If the
index moves past `a7a08a38` first, the patch is rebuilt. Going live needs the user's own typed yes, as part of v22.

## 7. Mask A/B (5 Dec): the specks are not the new mask

The coordinator's brief (it superseded the four-way cross render prepared earlier, which never ran): render the new
meshes with the old mask (A, `ba5d2a43`) and with the new mask (B, a byte copy of the active `f8e882ec`) in one run on
main `2068b14`, bare torso, 602's cameras and poses. `G/reweight-review/mask-ab/`: `setup.py` (the two indexes differ
only in the bandolier's `bodyMaskUrl`), `serve-ab.mjs` (602's copy server with port and index as arguments),
`capture-ab.mjs` (602's bare-torso pick, cam and q read from its `picks-baretorso.json`; A then B per shot),
`sheets-ab.py`, `slot.sh` (marker `s12-rw-cross`, the steward's yes, idle GPU lane only). The app ran from a `git
archive` of `2068b14` plus `npm ci` in `C:\work\the-finals-outfit\mask-ab-2068b14` (removed after the run).

- **Run 1** (02:30:56–02:32:13Z) was **invalid**: the servers lacked `VITE_ANIMATIONS_BASE`, so the app loaded no clips
  and all 8 shots were the still pose (filed in `mask-ab/run1-still/`). Run 2 sets it and fails unless the idle, kick
  and emote shots differ.
- **Run 2** (02:35:25–02:36:37Z; slot `.done` ok, ports 0, server trees killed by PID): `shots/report.json` 8/8 ok,
  each side requested exactly the new mesh and its own mask, 0 console errors, clips fetched; the poses differ by
  0.9–1.0 M pixels.
- **At full size:** idle lshoulder-front and idle front show the same faint row of dark specks just below the strap's
  lower edge on A and B; emote shows the same faint streaks under its lower-left edge on both; kick is identical (the
  pale sliver at the strap's inner edge is on both, as 602 found before the reweight). A vs B differ by 8–166 pixels
  per view, on the silhouette edge and the alpha-hashed eyelashes, none at the strap edge.

**Result: the specks appear with the old mask too, so the 91 new texels do not cause them.** By the coordinator's rule
there is no kit change; the mask-edge-across-poses question is parked for the generator. Not established: old-mask
texels uncovered by the raised strap, or the strap's contact shading (a render with the bandolier's mask removed would
split it; not run). Sent to the coordinator for its full-size judgement, 5 Dec.
