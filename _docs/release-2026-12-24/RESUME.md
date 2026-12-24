# Resume here (24 Dec 2026, restarted 14:37Z on the user's word, through the steward)

Work in `C:\work\the-finals-outfit\release-v22-2026-12-24`; the old worktree on E: sits on an earlier commit. Use processor
cores 20-23 at BelowNormal priority. Commit after every step.

**Done**
- Part 1 (planner, release check, staging, planning without re-reading): approved by the coordinator.
- The build fix in `src/lib/ar-flag.ts` (cac9c5a). GitHub's build check is green on 9907ce7.
- Parts 2 and 3 (080ae17 to 635c57e): approved by the coordinator.
- Since then: tests for the gate's checks (dd9f35a), dropped files must be a 404 (0e5e7ea), one burst on E:, and two kept
  copies of each release's plan with their sha256 in `scripts/release-hosts.json` (the commit that holds this note).

**Left, in this order**
1. The read from E:, approved by the steward and the coordinator: one thread, with an "E: lane" marker, stop if it runs past 5
   minutes. `COPY_ONLY=1 bash _docs/release-2026-12-24/stage-local.sh`, and `keep` for the plans' copies on E:.
2. Plan and stage from C: with the same command without `COPY_ONLY`. Report files, MB, seconds, the listing's result, and how
   many old files the new leaf had to copy.
3. The chest-pin fix from 602 (the coordinator names the commits), then the browser check when the steward gives the
   graphics card.
4. Upload, bump and merge only after the user's typed go in the Finals main chat.

**Every push:** `npm run build` first. The tests and `tsc -p .` don't check types here.
