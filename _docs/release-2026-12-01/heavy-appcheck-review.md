# Heavy kit app check: full-size review (1 Dec 2026)

**What was checked:** 602's app check of the Heavy kit apply, run in the steward slot `heavy-appcheck` from 10:02:57Z
to 10:12:46Z on the live local index `3d4952676d27c5d9`. Shots and `report.json` are in the main checkout's
`_docs/archetypes-2026-11-22/heavy-kit-apply-2026-12-01/app-check/`; the apply record is `APPLY.md` there.

**My own checks of the apply, before the review:**
- the active index is `3d495267…`, and the apply's `before/assets.json` is `03822381…`;
- all 20 published files match the kit's shas, with link count 1;
- the leaf diff from `before/` to active is +136/0/0, equal path for path and value for value to the kit's leaf diff.

**How:** for each of the 15 picks, one sheet pairs the app check's three Heavy shots (idle front, idle back, kick) with
my reviewed preview shots of the same pick (`captures-heavy-outfit-03822381`). Each shot is cropped to the figure at its
own resolution, not scaled, and every sheet was looked at full size.

**Result: PASS, 45 of 45.**
- The 14 meshes match their reviewed previews in every pose: tutu, basic T-shirt, sweater, tall sneakers, T-shirt,
  waist pouches (with the boiler-suit top), strapped pants, starter sneakers, quarter socks (under the jeans, as in the
  preview), bandolier, starter tee (under the biker vest), boiler-suit top, tech boots and tech pants.
  - No skin through the clothes.
  - No gap at the neck, hem, waist, cuffs or ankles, standing or kicking.
- At idle the hands rest inside the tutu's flare. The preview shows the same, and 602 found the Medium shot does too, so
  it is not Heavy-specific.
- The Bounty Hunter Top is left off on Heavy with the notice "Not on Heavy yet: BOUNTY CUT". No KnightCape_H loads, the
  torso shows bare, and the rest of the outfit is intact. This is the designed behaviour.
- The 5 meshes no item can show on Heavy yet stay unseen (`unseen-5.md` in the apply record).
