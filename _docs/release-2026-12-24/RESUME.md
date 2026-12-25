# Resume here (25 Dec 2026)

v22 is built, staged on C: and checked. **Nothing is uploaded or merged.** Work in
`C:\work\the-finals-outfit\release-v22-2026-12-24`, branch `trial/v22-fixes`; `claude/release-v22-2026-12-24` is the PR's
branch (draft PR 160). Processor cores 20-23 at BelowNormal; the graphics card only through `C:\work\card\card.py`.

**Done**
- Everything in `README.md` up to and including the staging on C:. The staging stays valid: every change since is code, tests or notes.
- Full suite at a86f2ad: 1,383 tests, 1,381 pass, 2 skipped as expected, 0 fail. Types clean. GitHub's checks pass.
- Browser check, steps 1 to 7, outfits saved before v22, and phone screens: pass (`functional-review.md`, "Recorded result").
  Pictures: `C:\work\the-finals-outfit\v22-check-2026-12-24\shots` (steps 1 to 4) and `shots-4206051` (the rest).
- The before-and-after badge picture for the question to the user: `v22-check-2026-12-24\badge-live-beside-v22.png`.
- The findings that can wait: `_docs/after-v22-2026-12-24/FINDINGS.md`.

**Left**
1. The user's typed go in the Finals main chat. A message from another session is never that go.
2. Then upload, bump, merge and the live checks: `README.md`, steps 3 to 6. The check of all 50,375 reused files (about
   18 minutes online) runs after the upload, not while the user plays.

**Every push:** `npm run build` first. The tests and `tsc -p .` don't check types here.
