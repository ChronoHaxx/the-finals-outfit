# Found while reviewing v22, for after v22 (24 December 2026)

Three independent reviews of what v22 changes (377666c against the live 2068b14), stopped early at the user's wish. The proof
scripts are in `scripts/`, one folder per review. "Proven" means a script showed it; the rest was only read in the code.

**Fixed for v22 in 241a0df and 98e0ae3, not on this list:** an undone import that travels back, a re-import after a rollback, a backup that
can't bring back a deleted outfit, an old backup replacing newer work after a visit without the browser's database, and the
home-screen app's `id`.

**Fixed in v22: rollback tests failed here with "fetch failed"** (`tests/release-rollback.test.mjs`), a different one each run, only on a
busy PC. The cause was the tests' own web server, not a request limit as first noted. It runs in the same process as the test, and the
test runs git and node with `spawnSync`, which blocks that process. Past 5 seconds the server closed its idle connections just as the next
request used one (ECONNRESET after 6 ms). Blocked for 7 seconds: 3 of 6 requests failed before, 0 of 12 after. The site and the release
tools are not affected.

**GitHub runs none of the saved-outfit tests** (`tests/outfit-*.test.ts`): only this PC does. They take under a minute and guard
the rule that no work is lost, so they belong in `deploy.yml`'s test step.

## Saving outfits

| Finding | Where | State |
|---|---|---|
| Renaming, then tapping outside the panel, loses the new name | `SavedOutfits.tsx:118` | Already live. Shown on a stand-in page; try once in a real browser |
| At 100 outfits, edits to the unsaved draft are lost on reload | `useSavedOutfits.ts:268` | Already live. Proven |
| 100 outfits can't be imported into a fresh browser: the automatic "Outfit 1" makes 101, and deleting it makes another | `outfit-transfer.ts:301` | New in v22. Proven |
| Two deletes in a row leave one Undo; a second import drops the first one's Undo (the preview now says so) | `useSavedOutfits.ts` | Partly live. Proven |
| An edit made while another tab's write is landing leaves the page until the next visit | `outfit-library.ts:857` | Already live, needs milliseconds. Proven |
| A squad's name field may undo another tab's rename; "Add the builder's outfit" may drop pieces missing from the catalogue | `Squad.tsx`, `useSquads.ts` | Read only |

## Phones

| Finding | Where | State |
|---|---|---|
| iPhone home-screen app: the Guide's header and close button sit under the clock | `FeatureGuide.tsx:105` | New in v22. Read only; needs a phone |
| Same app, full screen: the last 39 to 54 pixels of a tall panel are cut off, "Reset to Studio" among them | `ViewerPanel.tsx`, `CharacterViewer.tsx:574` | New in v22. Read only; needs a phone |
| Upright phones: Graphics and Guide never get their "not tried yet" mark, because the hidden AR button takes a place | `discovery.ts:114` | New in v22, cosmetic. Proven |
| A long lighting name pushes the full-screen button off the left edge at 360 to 375 pixels wide; at 320 it is off with any name | the viewer's top row | Already live. 320 seen in a picture, the rest estimated |
| For up to 12 seconds after a delete, the "Deleted" notice covers the Import button under the import preview; its × clears it | `SavedOutfits.tsx:359` | New in v22, cosmetic. Seen at 1600 x 1000 |
| The home-screen tip shows 43 words for 9 seconds, once | `hints.ts` | Read only |
| `?arview=1`: a session that ends while it is still starting freezes the page | `ArView.tsx` | Proven with a stand-in device; probably can't happen in Chrome |
| `?arview=1` on the dev server ends at once, so test AR on a built version | React's double mount in development | Proven |

## Chest items

| Finding | Where | State |
|---|---|---|
| Changing Masculine to Androgynous leaves a worn chest item about 17 mm from its place until the page reloads | `OutfitPass.ts`, about line 470: the item's key leaves out the body type | Already live. Proven |
| On the top "Chain Reaction" the medal is pushed out 39.7 mm, and 4 of 11 pins reach the 40 mm limit; one edge may stand about 32 mm off the cloth | `PinSeat.ts` `MAX_LIFT` | New in v22. Measured, not looked at |
| Medal half covered on the Wise-Wing poncho, a third on the Trentila commando jacket | `PinSeat.ts` | Measured, not compared with live, missing from "Known limits" |
| Only the top and the outer layer count as cloth, so three tutus worn as lower body are left out; 28 garments lack the data and get no push | `CharacterRig.ts:446` | Read only |
| The maple leaf's stem also dips into the coat's lapel | known limit | Seen by the coordinator |

Not checked: cancelled or late loads, an emote during an outfit change, the Squad page with pins, the push's cost on a phone,
video, tiled pictures, and a real .glb export.

**To run a script again:** copy its folder to `scripts/generated/bughunt/`, where its imports expect it, and use `npx tsx` from the
repository's root. `saves/02` also needs the live library: `git show 2068b14:src/lib/outfit-library.ts` as `v21-outfit-library.ts`.
