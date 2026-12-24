# Resume here (paused 24 Dec 2026, 14:15Z, until after 17:50)

Start again when the steward or the coordinator writes after 17:50, or when the user writes. Work in
`C:\work\the-finals-outfit\release-v22-2026-12-24`; the old worktree on E: sits on an earlier commit. Code head: 635c57e.

**Done**
- Part 1 (planner, release check, staging, planning without re-reading): approved by the coordinator.
- The build fix in `src/lib/ar-flag.ts` (cac9c5a). `npm run build` passes. The online checks on 635c57e weren't seen finished.
- Part 2 (host list, in-use check, health check, check of reused files, rollback rehearsal): 080ae17 to 63bf390, not reviewed.
- Part 3 (staging scripts, runbook, both gate checks on the date listing): 62b8528 and 635c57e, not reviewed.

**Left, in this order**
1. Fix what the reviews of parts 2 and 3 find.
2. A committed test that breaks each gate check on the listing ("since", "publicDir"). They were only tried by hand.
3. In the release check, ask the new control host for each dropped file and insist on a 404, not a page with a 200. v22's one
   dropped file has no route, so the test needs a made-up release.
4. Make the read from E: one burst. `stage-local.sh` now lists, copies the new files, plans for about 10 seconds, then copies
   the control's files. Predict the second list first, so both copies run back to back.
5. In the runbook and the ask to the user: about 750 MB to publish, before compression (610 MB is the compressed estimate).
6. Ask the coordinator for a disk slot, then stage. Report files, MB, seconds, the listing's result, and how many old files
   the new leaf had to copy.
7. The chest-pin fix, then the browser check when the steward gives the graphics card.

**Waiting for an answer:** whether to commit v21's plan compressed (3.6 MB). Its hosts can't be reused or checked without it.

**Every push:** `npm run build` first. The tests and `tsc -p .` don't check types here.
