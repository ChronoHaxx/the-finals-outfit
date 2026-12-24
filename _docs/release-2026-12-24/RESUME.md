# Resume here (24 Dec 2026, restarted 14:37Z on the user's word, through the steward)

Work in `C:\work\the-finals-outfit\release-v22-2026-12-24`; the old worktree on E: sits on an earlier commit. Use processor
cores 20-23 at BelowNormal priority. Commit after every step.

**Done**
- Part 1 (planner, release check, staging, planning without re-reading): approved by the coordinator.
- The build fix in `src/lib/ar-flag.ts` (cac9c5a). GitHub's build check is green on 9907ce7.
- Parts 2 and 3 (080ae17 to 635c57e): approved by the coordinator.
- Since then: tests for the gate's checks (dd9f35a), dropped files must be a 404 (0e5e7ea), one burst on E:, and two kept
  copies of each release's plan with their sha256 in `scripts/release-hosts.json` (the commit that holds this note).

- The one read from E: (67 s) and the staging on C:. The plan, the gate and the leaf all passed; numbers in `README.md`.

**Left, in this order**
1. The chest-pin fix from 602: the coordinator names the commits. Merge them, empty `blockedBy` in `release.json`, and check
   that they change no 3D file. If one does, this staging is out of date.
2. The browser check of the merged build, when the steward gives the graphics card (`functional-review.md`).
3. Upload, bump and merge only after the user's typed go in the Finals main chat (`README.md`, steps 3 to 6).

**Every push:** `npm run build` first. The tests and `tsc -p .` don't check types here.
