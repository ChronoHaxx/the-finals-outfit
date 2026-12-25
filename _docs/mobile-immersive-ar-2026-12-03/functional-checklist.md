# Guided functional review — mobile full screen and AR

## What you are checking

The builder on a phone: a home-screen app without browser bars, full screen that keeps every control on screen, and
**View in AR** (the contestant life-size in your room). This catches controls under the notch or off screen, a page
hidden under the iPhone status bar, an AR view that cannot be left, a wrong-sized or floating contestant, and a page
that is broken after AR.

- PR / originating issue: #158 (the owner's request of 3 Dec 2026)
- Test this revision: branch `claude/mobile-immersive-ar-2026-12-03`, the head commit named in the PR
- Open: a preview build of this branch on an **https** address (WebXR needs a secure page: a preview deployment, or
  Android Chrome on `http://localhost` through `adb reverse`). For the iPhone AR step, a build with
  `VITE_AR_QUICK_LOOK=query`, opened with `#/?arquicklook=1` at the end of the address.
- Prerequisites: an iPhone (iOS 18 or 26), an Android phone with Google Play Services for AR (ARCore), a desktop
  browser. Nothing to install on the phones.
- Approximate hands-on time: 15 minutes
- Agent checks: see `_docs/mobile-immersive-ar-2026-12-03/README.md`, "Checks". GPU-slot run: pending (main session).
- User checks: **PENDING**. Agent results do not check the boxes below.

## Try it yourself

- [ ] **1. iPhone, Safari tab:** open the builder, tap the corner-marks button left of the Hide UI eye. Expected: only
  the character and its controls; the exit button (inward corners) sits fully on screen top right, clear of the notch;
  a tip beside it says *Share, then Add to Home Screen* and that the app keeps its own saved outfits. Tap the exit
  button: the picker is back where you left it. Reload and enter full screen again: the tip does not come back.
- [ ] **2. iPhone, home-screen app:** before following the tip, note it says your saved outfits stay in Safari. Share ›
  Add to Home Screen › open it from the icon. Expected: the red hanger icon, no Safari bars, the header starts below
  the clock (not under it), the item list ends above the home bar. The saved-outfits list starts without your Safari
  outfits (expected: separate storage), and Safari still has them. Full screen: the character uses the whole display,
  controls clear of the clock and the home bar; no tip.
- [ ] **3. iPhone AR (flag build only):** with `#/?arquicklook=1`, wait for the contestant, tap the cube-in-corners
  **View in AR** button. Expected: *Building the AR model* with progress, then AR Quick Look opens with the contestant
  on the floor, life-size, in the outfit shown (hair, layers, emissive parts). Note what looks wrong. If Quick Look did
  not open, tap the button again (it opens the model already built).
- [ ] **4. Android Chrome AR:** open the address with `?arview=1` before any `#` (steps 4 to 6), wait for the contestant, tap **View in AR**, allow the camera. Expected: *Point the
  camera at the floor*, then a white ring on the floor; tap: the contestant stands on the ring, life-size (about your
  height; a Heavy noticeably taller), facing you, animating, with a shadow if the look's sun casts one. Walk round
  them. **Move** picks another spot; **Exit AR** returns to the builder with the camera where it was.
- [ ] **5. Android after AR:** orbit, pick another item, open Capture; turn the phone sideways and back. Expected:
  everything works as before AR; the view fills the stage at the new size (not the old one, never blank) and looks as
  sharp as before (the still view recovers).
- [ ] **6. Android AR from full screen:** tap the full-screen button, then **View in AR** (top of the right-hand column),
  place the contestant, **Exit AR**. Expected: AR starts as in step 4; afterwards the builder is usable, full screen or
  not, with nothing cut off and the controls reachable; turning the phone during AR leaves no wrong-sized view.
- [ ] **7. Android full screen and install:** full screen hides Chrome's bars; Chrome's menu offers Install app (or Add
  to Home screen), and the installed app opens without the address bar.
- [ ] **8. Desktop:** the builder looks as before; no **View in AR** button; neither the Guide nor the Credits page
  mentions AR (they do with `?arview=1`); full screen still shows the worded
  **Exit full screen** button and Esc leaves.

If something fails, stop at that step and report its number and what happened. Reply "1-8 pass" (using the actual
step numbers), or e.g. "4 fails: the contestant floats above the floor".

## Recorded result

- Tested revision/build: pending
- User reported at: pending
- Passed / failed / untested step numbers: pending
- Explicitly waived checks, if any: none
- Readiness: pending
- Merge authorization: not given
