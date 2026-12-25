# Guided functional review: the 2 Dec batch (Heavy, credits, docs, converter)

## What you are checking

The site gains the Heavy contestant and a credits page. The review catches a Heavy outfit that breaks, a piece that
silently disappears when you switch class, or the credits page failing to open.

- PRs: integration check [#151](https://github.com/ChronoHaxx/the-finals-outfit/pull/151) **run 9** over #141, #146,
  #148 and #149 (docs), [#150](https://github.com/ChronoHaxx/the-finals-outfit/pull/150) (credits, with the review fixes
  and, at 7a2ffb2, the game-file tools named as you chose),
  [#153](https://github.com/ChronoHaxx/the-finals-outfit/pull/153) (converter, scripts only),
  [#152](https://github.com/ChronoHaxx/the-finals-outfit/pull/152) (shader fixes, with its review fixes: it passed its own
  check on 1 Dec, 22:30Z) and [#144](https://github.com/ChronoHaxx/the-finals-outfit/pull/144) (Heavy public, with the
  Heavy camera fix).
- Test this revision: `claude/integration-check-2026-12-01` at run 9, **e4a894a** (run 8, 02d8afa, plus #150 at
  7a2ffb2: only `src/data/credits.ts` and `CREDITS.md` differ), main 9f80feb plus those eight heads, #144 at 8887a42. The 3D files are this PC's local index **3d495267**, the one the v21 release uploads.
- Open: http://127.0.0.1:5186/?reconstructed=1 after the command below (it opens that for you). Keep the
  `?reconstructed=1`: without it this review server shows the old 3D path, and Heavy falls back to Medium. The live
  site needs no switch.
- Prerequisites: none beyond this PC. No account, no secrets.
- Approximate hands-on time: 10 minutes.
- Agent checks: steps 1-6 **PASS on run 6** (d48d645, 1 Dec 22:35-22:50Z), except one defect: on Heavy the default
  camera cut off the top of the head. Fixed on #144 (the opening framing scales with the class). Steps 1-6 and the
  step 7 link **PASS on run 8** (02d8afa, 1 Dec 23:05-23:12Z).
- Known issue, not fixed in this batch: in a **scene backdrop** (Season 12 menu or intro tunnel) the scene's fixed
  camera is framed for Medium, so Heavy's head is cut off there. Outside scenes Heavy is framed whole.
- User checks: **PENDING**. Agent results do not tick the boxes below.

## Get it running

In **PowerShell** (any folder):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File E:\Coding\the-finals-outfit\.claude\worktrees\jovial-fermat-65dc6d\scripts\generated\release-2026-12-01\review\serve-review.ps1
```

Your browser opens the site. If the welcome page shows, click **ENTER BUILDER**. To stop, press Ctrl+C in that
PowerShell window. Nothing here uploads anything.

Item searches look in the open category only, and items show the game's names (from the wiki).

## Try it yourself

- [ ] **1. Start:** wait for the builder to load. Expected: the Medium contestant stands in the starting outfit
  (Spectator Standard T-shirt, Buckle-Up Jeans, Canvas Shoes), with no error banner.
- [ ] **2. Heavy:** under **Class**, click **HEAVY**. Expected: the bigger contestant, the whole body in the picture
  with room above the head, still in the whole starting outfit, and no "left off" notice. Then open **Lower Body**,
  search **Tutu** and wear **Tutu Skirt With Tights Nylon**. Expected: worn on Heavy, no notice. It is a full-body piece,
  so it replaces the T-shirt and jeans, and a message says "Removed SPECTATOR STANDARD: it can't be worn with Tutu
  Skirt With Tights Nylon" with **UNDO**.
- [ ] **3. A piece not on Heavy yet:** still on Heavy, open **Upper Body**, search **Bounty** and wear **BOUNTY CUT**.
  Expected: a notice "Not on Heavy yet: BOUNTY CUT…"; the face and shoes stay on. (A top takes the full-body tutu off,
  as in the game.)
- [ ] **4. Switch back:** under **Class**, click **MEDIUM**. Expected: Bounty Cut is now worn (the outfit kept it), the
  camera shows the Medium body as before, and **Androgynous** can be picked again.
- [ ] **5. Credits:** click **Credits** in the footer under the outfit panel. Expected: the "Credits & licences" page
  lists Embark; the tools with their licences, including FModel, CUE4Parse and UEFormat, each with what it is used for;
  the FModel Discord's THE FINALS thread; Finals Texturer; and meshoptimizer and fflate among the libraries.
  **Full licence texts…** opens a text file; on this review server it only says the texts are collected when the site is
  built (every CI build writes and checks the real file). **← Back to your outfit** returns to your outfit.
- [ ] **6. Ordinary outfit:** open **Outfits** (top of the category list), pick any in-game outfit, click **WEAR THIS
  OUTFIT**, then **EMOTES** and any emote. Expected: it renders and animates normally.

If something fails, stop at that step and report its number and what happened. Reply "1-6 pass", or for example "4
fails: Bounty Cut is gone on Medium".

## After the release: on the live site

The agent runs these first. Before the merge of #144, its bump commit must have CI green (build and share-compatibility).
That commit goes on #144 after main (with #150) is merged into it, and #144 must show CLEAN on that head.

- [ ] **7. An old link:** open the share link recorded below. It was made on the live site before the deploy. Expected:
  the Light contestant in Arch Arcadian with Trick Marks body paint and Arena Eye-Black blush, 10 pieces, none missing
  and no notice.
- [ ] **8. Androgynous and Heavy:** on https://chronohaxx.github.io/the-finals-outfit/ pick **Androgynous** on Medium,
  then click **HEAVY**. Expected: Androgynous greys out, Masculine is used on Heavy, and the whole body is in the
  picture. Click **MEDIUM**. Expected: Androgynous is back.

Pre-deploy link for step 7 (made on the live v20 site, 1 Dec 2026 22:52Z; Light, 8 outfit pieces plus body paint and
blush): https://the-finals-outfit-share.chronohaxx.workers.dev/s/1WwGqPHchRiM?o=2.12gh.36o.52hb.62hf.82ha.a2hc.b2hd.c2he.h0.l1m&ar=l&lt=studio

## Recorded result

- Agent, run 6 (d48d645 on local index 3d495267, 1 Dec 22:35-22:50Z, Browser pane at 1280x800): 1 PASS; 2 PASS but
  the head cut off at the default camera (measured: the picture reaches 2.03 m at the body, Heavy stands 2.11 m); 3, 4,
  5 and 6 PASS. Step 5's licence link shows the dev placeholder, as expected on this server.
- Agent, run 8 (02d8afa on local index 3d495267, 1 Dec 23:05-23:12Z, Browser pane at 1280x800, beside the WuWa
  encode's CPU phase with the steward's OK): 1-6 PASS.
  - Heavy is framed whole (camera 0, 1.15, 4.14 looking at 1.035); Medium is back to 0, 1, 3.6 when switched.
  - A camera moved by hand stays where it is across a class change; Reset camera then goes to the class's framing.
  - Back from Credits on Heavy settles on Heavy's framing (it passes through Medium's while the body loads).
  - Step 2 shows #152's new "Removed … can't be worn with …" message with Undo.
  - Step 7's link, opened on this build before the release: Light, 10 pieces (body paint and blush included), no
    notice.
  - Known issue: Heavy's head is cut off in scene backdrops (fixed scene camera, src/lib/scenes.ts).
  - (Run 7, 079e0e9, added #152 to run 6 but still had the old #144.)
- Agent, run 9 (e4a894a = run 8 + #150 7a2ffb2, CI green): the Credits page of the 7a2ffb2 production build (private-word
  check on), 1 Dec 23:17-23:20Z: FModel, CUE4Parse and UEFormat named with what each is for and their licences, the
  FModel Discord thread named, the licence file served (20 packages). Run 8's results stand for everything else (no
  other file differs).
- Tested revision/build (user): not run by the user.
- User reported at: 2026-12-02 ~00:01Z, the user's typed reply to the combined ask, word for word: "go".
- Passed / failed / untested step numbers: user steps 1-6 untested by the user (agent PASS above).
- Explicitly waived checks, if any: steps 1-6 under the user's 22 Nov standing waiver of manual checks on all PRs; the
  user answered the ask with "go" without running them.
- Readiness: ready (agent checks PASS on run 8 and run 9's Credits page; CI green on every head).
- Merge authorization: "go" (2026-12-02 ~00:01Z). Merged 00:02-00:04Z in order with --match-head-commit: #141
  7e857b6, #146 461a770, #148 3c6e2f7, #149 14fa577, #150 7a2ffb2, #152 b5719f1, #153 97e0e14; main ea8f70b (tree
  identical to run 9 before #144), deployed 00:04-00:07Z.
- Upload: v21 uploaded 2 Dec 21:26-21:56Z as an E:-lane job (the PC was off from ~01Z, then the steward re-queued it).
  Every check passed (README.md). #144 is bumped to control 8dfa5134 and leaves 01b0e1a4/fd6c80d7 in the same commit as
  this record; merge after CI green and CLEAN on that head.
- #144 merged 2 Dec 22:05:19Z as 2068b14 (--match-head-commit 34e4301; CI green, CLEAN, the coordinator's review of the
  bump approved), under the same "go". Deploy run 46981307818 succeeded at 22:06Z. The live bundle (index-DCC37ZDM.js)
  carries 8dfa5134, 01b0e1a4 and fd6c80d7 and none of ec3f22af, 41925c06 or 141bb377.
- Agent, live checks on https://chronohaxx.github.io/the-finals-outfit/ (2 Dec 22:12-22:16Z, built-in Browser pane at
  1280x800, in the steward's GPU slot): **7 PASS**: the pre-deploy link (200, preview card) opens the Light contestant in
  Arch Arcadian, 10 pieces with Trick Marks and Arena Eye-Black, the whole body and no notice. **8 PASS**: Androgynous on
  Medium renders; HEAVY greys Androgynous out, uses Masculine and frames the whole body, naming TOP CHARACTER BOMBER as
  "Not on Heavy yet" (kept in the outfit); MEDIUM brings Androgynous and the bomber back. No console errors.
- User steps 7-8: not run by the user (agent PASS above; the boxes stay unticked).
