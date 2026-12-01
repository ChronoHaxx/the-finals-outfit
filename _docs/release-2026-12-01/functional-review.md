# Guided functional review: the 2 Dec batch (Heavy, credits, docs, converter)

## What you are checking

The site gains the Heavy contestant and a credits page. The review catches a Heavy outfit that breaks, a piece that
silently disappears when you switch class, or the credits page failing to open.

- PRs: integration check [#151](https://github.com/ChronoHaxx/the-finals-outfit/pull/151) run 5 over #141, #146,
  #148 and #149 (docs), [#150](https://github.com/ChronoHaxx/the-finals-outfit/pull/150) (credits),
  [#153](https://github.com/ChronoHaxx/the-finals-outfit/pull/153) (converter, scripts only) and
  [#144](https://github.com/ChronoHaxx/the-finals-outfit/pull/144) (Heavy public).
  [#152](https://github.com/ChronoHaxx/the-finals-outfit/pull/152) (shader fixes) is **held out**: a review found that old
  share links with body paint plus makeup would silently lose a piece.
- Test this revision: `claude/integration-check-2026-12-01` at **2d49c7a** (main 9f80feb plus those seven heads). The
  3D files are this PC's local index **3d495267**, the one the v21 release uploads.
- Open: http://127.0.0.1:5186/ after the command below.
- Prerequisites: none beyond this PC. No account, no secrets.
- Approximate hands-on time: 10 minutes.
- Agent checks: **NOT RUN yet** (waiting for tonight's GPU slot).
- User checks: **PENDING**. Agent results do not tick the boxes below.

## Get it running

In **PowerShell** (any folder):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File E:\Coding\the-finals-outfit\.claude\worktrees\jovial-fermat-65dc6d\scripts\generated\release-2026-12-01\review\serve-review.ps1
```

Your browser opens the builder showing the Medium contestant in the starting outfit. To stop, press Ctrl+C in that
PowerShell window. Nothing here uploads anything.

## Try it yourself

- [ ] **1. Start:** wait for the builder to load. Expected: the Medium contestant stands in the starting outfit
  (black T-shirt, jeans, tall sneakers), with no error banner.
- [ ] **2. Heavy:** under **Class**, click **HEAVY**. Expected: the bigger contestant, still in the whole starting
  outfit, with no "left off" notice. Then search **Tutu Skirt With Tights Nylon** and wear it. Expected: worn on Heavy,
  no notice.
- [ ] **3. A piece not on Heavy yet:** still on Heavy, wear **Bounty Hunter Top Nylon**. Expected: a notice names it as
  not on Heavy yet; the rest of the outfit stays on.
- [ ] **4. Switch back:** under **Class**, click **MEDIUM**. Expected: the Bounty Hunter top is now worn. The outfit
  kept it; nothing was lost.
- [ ] **5. Credits:** scroll to the bottom of the builder and click **Credits** in the footer. Expected: the "Credits &
  licences" page lists Embark, the tools with their licences, and Finals Texturer. **Back** returns to your outfit.
- [ ] **6. Ordinary outfit:** open any in-game preset outfit on Medium and play an emote. Expected: it renders and
  animates normally.

If something fails, stop at that step and report its number and what happened. Reply "1-6 pass", or for example "4
fails: the Bounty Hunter top is gone on Medium".

## After the release: on the live site

The agent runs these first. Before the merge of #144, its bump commit must have CI green (build and share-compatibility).

- [ ] **7. An old link:** open the share link recorded below. It was made on the live site before the deploy. Expected:
  the same outfit as before, with no piece missing and no notice.
- [ ] **8. Androgynous and Heavy:** on https://chronohaxx.github.io/the-finals-outfit/ pick **Androgynous** on Medium,
  then click **HEAVY**. Expected: Androgynous greys out and Masculine is used on Heavy. Click **MEDIUM**. Expected:
  Androgynous is back.

Pre-deploy link for step 7: recorded during the agent checks (pending).

## Recorded result

- Tested revision/build: 2d49c7a on local index 3d495267
- User reported at: pending
- Passed / failed / untested step numbers: pending
- Explicitly waived checks, if any: none yet. The 22 Nov standing waiver covers manual checks, so the user may waive these.
- Readiness: pending
- Merge authorization: not yet given (the combined ask)
