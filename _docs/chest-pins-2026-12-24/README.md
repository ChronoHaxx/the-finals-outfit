# Chest pins, badges, ammo and chest guns (24 December 2026)

Items worn on the left chest sank into the clothes, or vanished, as soon as the shoulders moved. Two rules now place them. The
first is the game's. The second is ours.

## A. Movement: the game's own step

`src/rig/DeformationRig.ts`, `moveClavicleAttachment`. In the game these items hang from a joint between the upper spine and the
shoulder. The joint sits at the shoulder, looks at the spine and the collarbone, takes 28.6% of the way towards the spine, then
turns half-way towards two fixed points on the spine and the collarbone. We had them fixed to the spine.

- At rest the joint changes nothing: under 0.00001 mm on Light, Medium and Heavy.
- The expected poses in `tests/rig/deformation-rig.test.ts` were worked out from the game's own skeleton, apart from this code.
- The rest-pose export resets this joint too (`restPose` in `OutfitExport.ts`). It is not a bone of the body's skin, so three.js's
  own reset leaves it out.

## B. Seat: our own rule, not the game's

`src/rig/PinSeat.ts`, `CharacterRig.refreshPinSeats`. The game's files hold no push for thick tops: a pin stands 8 to 19 mm off its
joint, a puffer jacket 30 to 50 mm. So with the game's movement alone a flat pin stays buried under a puffer or a coat. We do not
know what the game itself shows there.

Each time the outfit changes, the rig measures in the rest pose how high the cloth stands against the pin's visible face, and moves the pin
straight out until its face is 2 mm clear. The move then follows the pin's own motion.

- Outwards only, at most 40 mm. The thickest top measured needs about 36 mm.
- 2 mm, because with the arms hanging the cloth moves 1 to 2 mm against the pin. With 0.5 mm the maple leaf still had a bite in it on
  the hoodie.
- Judged by the pin's face alone, so an item thick enough to show whole stays put. The chest gun and pistol do not move.
- A strap or a pouch lying over the pin does not push it out: the cloth is the surface that most of the lower cells agree on.
- It ignores cut-outs in the cloth's texture, so on a mesh or lace top the pin sits on the garment as if it were solid.
- Cost: about 6 ms a run on the thickest tops, three runs per outfit change, and only while a chest item is worn.

## Known limits

- The cropped puffer's key ring hangs where the pins go. It lies on the cloth, so the rule leaves it out, and a thin arc of it shows
  through the badge, the medal, the clover and the maple leaf.
- With the shoulder raised about 40 degrees, a flat pin on the hoodie or the puffer is still about a third hidden.
- The maple leaf's thin stem dips into the tee and the zip-top.
