# Guided functional review: release v22

## What you are checking

The site gains 97 items in 3D, outfits you can save to a file, and a phone app view. This catches a pin that sinks into
a shirt, a back item in the wrong place, a Heavy outfit that breaks, an old link that opens wrong, or a lost outfit.

- PR: the v22 release PR (this branch, `claude/release-v22-2026-12-24`)
- Test this revision: the commit the server prints when it starts; it must match the PR's head
- Open: http://127.0.0.1:5186/?reconstructed=1 after the command below. Keep `?reconstructed=1`; the live site doesn't need it.
- Prerequisites: this PC. No account.
- Approximate hands-on time: 10 minutes
- Agent checks: **PASS**, steps 1 to 7 (results at the end)
- User checks: **PENDING**. Agent results do not tick the boxes below.

## Get it running

In **PowerShell**, any folder:

```powershell
node C:\work\the-finals-outfit\release-v22-2026-12-24\_docs\release-2026-12-24\serve-review.mjs
```

Open the address it prints. If the welcome page shows, click **ENTER BUILDER**. Ctrl+C in that window stops it. It
uploads nothing, and outfits you save there stay on that address, apart from your real ones. The new files
come from the copy on C:, and everything unchanged comes from the live site's hosts, so it needs the internet.

## Try it yourself

Search looks only in the category you have open.

- [ ] **1. Start:** wait for the builder to load. Expected: the Medium contestant in the starting outfit, no error banner.
- [ ] **2. New back item:** open **Upper Back**, search **Wicked Echoes** and wear either of the two. Turn the character round.
  Expected: two sheathed katanas on the back, close to the clothes, not floating or cutting through.
- [ ] **3. New chest pin on a top:** open **Upper Body**, search **Quarter-Zip Shirt** and wear the black and yellow one.
  Then open **Upper Back**, search **Bronze Sporty Spirit** and wear it. Expected: the whole bronze medal shows on the left
  chest, on top of the shirt, with no edge cut off. Play any emote: it stays on the shirt.
- [ ] **4. A pin and a hologram on jackets:** keep the pin on. In **Upper Body**, search **ISEUL-T ELEVATE**, a cropped puffer
  jacket, and wear it. Expected: the whole medal shows on top of the jacket. (The jacket's own key ring may show through it.)
  Then search **Crop Rotation Top**, wear it and turn the character a little to the side. Expected: beside the sleeve, pale
  lettering you can see through, not a solid white block.
- [ ] **5. Heavy:** put **Wicked Echoes** back on, then under **Class** click **HEAVY**. Expected: the katanas sit on the
  bigger back. In **Lighting**, choose the backdrop **Season 12 menu**. Expected: the whole body in the picture, with room
  above the head. Click **MEDIUM**. Expected: the camera follows to Medium.
- [ ] **6. An old link:** open the link under "Old link" below. Expected: the Light contestant with 10 pieces, none
  missing and no notice.
- [ ] **7. Outfits in a file:** open **Saved outfits**, click **Export outfits** and save the file. Rename one outfit, then
  click **Import outfits** and pick that file. Expected: it says what it will do first, and your new name is kept.
  Then delete that outfit and pick the file again. Expected: it offers to bring the outfit back, unticked. Tick it and
  import: the outfit is back as it was in the file. **Undo import** deletes it again.

If something fails, stop there and report its number and what happened. Reply "1-7 pass", or for example "3 fails: half
the medal is hidden".

**Old link** (made on the live v20 site, 1 Dec):
http://127.0.0.1:5186/?reconstructed=1#/?o=2.12gh.36o.52hb.62hf.82ha.a2hc.b2hd.c2he.h0.l1m&ar=l&lt=studio

## After the release, on the live site

The agent runs 8 and 9 first. 10 and 11 need your phone.

- [ ] **8. The old link again, live:**
  https://the-finals-outfit-share.chronohaxx.workers.dev/s/1WwGqPHchRiM?o=2.12gh.36o.52hb.62hf.82ha.a2hc.b2hd.c2he.h0.l1m&ar=l&lt=studio
  Expected: as in step 6.
- [ ] **9. Live items:** on https://chronohaxx.github.io/the-finals-outfit/ repeat steps 2, 3 and 4. Expected: the same.
- [ ] **10. Your phone:** open the site and tap the full-screen button. Expected: the character fills the screen, with every
  button reachable. On an iPhone, a tip explains **Add to Home Screen**.
- [ ] **11. AR, on an Android phone with AR:** open https://chronohaxx.github.io/the-finals-outfit/?arview=1 in Chrome. Only
  this address shows the button; ordinary visitors don't see it. Wait for the contestant, tap **View in AR**, allow the
  camera, point at the floor and tap the ring. Expected: the contestant stands there at life size, and **Exit AR** brings
  the builder back as it was. This is its first try on a real phone. If it passes, turning it on for everyone is one line.

## Recorded result

- Tested revision/build: the production build. Steps 1 to 4 at 377666c, steps 5 to 7 and the extra checks at 4206051 (25 Dec
  2026, 00:02 UTC). From 377666c on, the app's code changed only in saving and importing outfits, the home-screen app's
  `id` and one patch note's text. a86f2ad after it changes only a test helper and a note.
- Agent results: steps 1 to 7 **pass**, judged from full-size pictures in a desktop Edge on this PC. No failed requests. The
  one console line is the usage counter, which the check blocks on purpose.
  - Extra: two outfits saved on today's live site open in v22 with every field unchanged, and the live site still opens
    them after a rename in v22, so going back loses nothing.
  - Extra: phone screens at 390 and 844 px, in and out of full screen, are fine. At 320 px the full-screen button is off
    the left edge. v22 leaves that row as it is live.
  - Not checked: a real phone, AR, the home-screen app on an iPhone, and a real file download (the check catches the file).
- User reported at: pending
- Passed / failed / untested step numbers: pending
- Explicitly waived checks, if any: none for v22 (the user's standing waiver of 22 Nov covers manual checks on PRs; the go is separate)
- Readiness: agent checks done; waits for the user's go
- Merge authorization: not yet given
