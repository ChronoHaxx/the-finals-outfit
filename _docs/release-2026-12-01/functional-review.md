# Guided functional review: the 2 Dec batch (Heavy, credits, docs, converter)

## What you are checking

The site gains the Heavy contestant and a credits page. The review catches a Heavy outfit that breaks, a piece that
silently disappears when you switch class, or the credits page failing to open.

- PRs: integration check [#151](https://github.com/ChronoHaxx/the-finals-outfit/pull/151) **run 8** over #141, #146,
  #148 and #149 (docs), [#150](https://github.com/ChronoHaxx/the-finals-outfit/pull/150) (credits, with the review fixes),
  [#153](https://github.com/ChronoHaxx/the-finals-outfit/pull/153) (converter, scripts only),
  [#152](https://github.com/ChronoHaxx/the-finals-outfit/pull/152) (shader fixes, with its review fixes: it passed its own
  check on 1 Dec, 22:30Z) and [#144](https://github.com/ChronoHaxx/the-finals-outfit/pull/144) (Heavy public, with the
  Heavy camera fix).
- Test this revision: `claude/integration-check-2026-12-01` at the **run 8** head named in the combined ask (main 9f80feb
  plus those eight heads). The 3D files are this PC's local index **3d495267**, the one the v21 release uploads.
- Open: http://127.0.0.1:5186/?reconstructed=1 after the command below (it opens that for you). Keep the
  `?reconstructed=1`: without it this review server shows the old 3D path, and Heavy falls back to Medium. The live
  site needs no switch.
- Prerequisites: none beyond this PC. No account, no secrets.
- Approximate hands-on time: 10 minutes.
- Agent checks: steps 1-6 **PASS on run 6** (d48d645, 1 Dec 22:35-22:50Z), except one defect: on Heavy the default
  camera cut off the top of the head. Fixed on #144 (the opening framing scales with the class). Run 8 re-check:
  pending.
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
  so it replaces the T-shirt and jeans.
- [ ] **3. A piece not on Heavy yet:** still on Heavy, open **Upper Body**, search **Bounty** and wear **BOUNTY CUT**.
  Expected: a notice "Not on Heavy yet: BOUNTY CUT…"; the face and shoes stay on. (A top takes the full-body tutu off,
  as in the game.)
- [ ] **4. Switch back:** under **Class**, click **MEDIUM**. Expected: Bounty Cut is now worn (the outfit kept it), the
  camera shows the Medium body as before, and **Androgynous** can be picked again.
- [ ] **5. Credits:** click **Credits** in the footer under the outfit panel. Expected: the "Credits & licences" page
  lists Embark, the tools with their licences, Finals Texturer, and meshoptimizer and fflate among the libraries.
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
- Agent, run 8: pending. (Run 7, 079e0e9, added #152 to run 6 but still had the old #144.)
- Tested revision/build (user): pending
- User reported at: pending
- Passed / failed / untested step numbers: pending
- Explicitly waived checks, if any: none yet. The 22 Nov standing waiver covers manual checks, so the user may waive these.
- Readiness: pending
- Merge authorization: not yet given (the combined ask)
