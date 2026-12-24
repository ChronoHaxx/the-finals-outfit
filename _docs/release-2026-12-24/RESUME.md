# Resume here (24 Dec 2026, evening)

v22 is built, staged and checked as far as the notes below say. **Nothing is uploaded or merged.** Work in
`C:\work\the-finals-outfit\release-v22-2026-12-24`, branch `trial/v22-fixes`; `claude/release-v22-2026-12-24` is the PR's
branch (draft PR 160). Processor cores 20-23 at BelowNormal; the graphics card only through `C:\work\card\card.py`.

**Done**
- Everything in `README.md` up to and including the staging on C:. The staging stays valid: every change since is code only.
- The chest pins (7423417), the hologram glow (e0971ba), and the import fixes from the release review (241a0df, 98e0ae3).
  The coordinator approved them.
- The findings that can wait: `_docs/after-v22-2026-12-24/FINDINGS.md`.

**Left, in this order**
1. `npm run build` and the full suite on the newest commit. Both clean: push to `claude/release-v22-2026-12-24` and update PR
   160's text. With a game open, `tests/release-rollback.test.mjs` can time out; run it again when the PC is quiet.
2. The browser check's remaining steps (`tools/browser-check.mjs`; results in `C:\work\the-finals-outfit\v22-check-2026-12-24`).
3. The user's typed go in the Finals main chat. Then upload, bump, merge and the live checks: `README.md`, steps 3 to 6.

**Every push:** `npm run build` first. The tests and `tsc -p .` don't check types here.
