# Class bodies float or sink at idle: the first clip on a class body (29 Nov 2026)

**Found in:** the 29 Nov capture slot for the Heavy review and the Light G1 rows.

**Status:**
- Fixed in this PR (#138).
- Unit tests in place.
- **Checked in the real app** (29 Nov, 13:47–13:56 UTC): Light, Medium and Heavy stand on the floor.
- **Light is public, so the fix needs a release, and a public deploy needs the user's own yes.**

## The bug

**What you see:** on every page load with a Light body, the idle plays with the body about 15 cm above the floor. Its
feet hang above the contact shadow. A Heavy body (preview only) sinks about as far.

**Confirmed on the live site:**
- The check: [live-ground.mjs](live-ground.mjs) loads `chronohaxx.github.io/the-finals-outfit` in one headless Edge.
  Starting outfit, idle at 6 s, the same camera for both.
- Medium stands on its shadow. Light hovers above it.
- The shots are in `$M/captures-2026-11-29/live/`.

**Why:**
- **The scale:** clips are authored on the Medium skeleton. On a class body, `buildClip` scales their bone translations
  (the pelvis, the prop bone) by the class skeleton scale, as Unreal's scaled translation retargeting does.
- **Where it was read:** the scale came from the bound body in `bind()`.
- **The ordering:** `play()` awaited the clip *before* calling `bind()`. So the first clip on a new body was built at the
  previous body's scale: Medium's 1 on a fresh page load.
- **The result:** the pelvis track kept the Medium height while the legs are ×0.85 (Light) or ×1.15 (Heavy).
- **What hid it:** a later clip on the same body was rebuilt at the right scale, because `bind()` cleared the cache. But
  a page load, a share link or a capture only ever shows the first clip.

**The fix:**
- Callers read the scale from the body the clip will play on (`archetypeTranslationScale(root)`).
- `clip(id, scale)` caches by `id@scale`.
- `prepareTake` builds for the bound body's scale, as before.
- `bind()` drops cached clips of other scales.

**Tests:** two in `tests/rig/rig-animator.test.ts`.
- The first clip on a class body puts the pelvis within the class-scaled clip range.
- One animator moving Medium → Heavy → Light → Medium builds each first clip, and a second clip, at that body's scale.
- On main's RigAnimator both fail (pelvis at the Medium 1.055 m); with the fix they pass.
- 62/62 in the rig-animator, transport, emote-props and video-export files, and `tsc -b --noEmit` is clean.
- The full suite's only failures are 14 asset tests that read `public/models`, which a worktree doesn't have.

## The capture slot (13:03–13:33 UTC)

**The runner:** [run-slot.mjs](run-slot.mjs), run from the session scratchpad with `overlay_server.py` beside it.
- It waits for the steward's quiet guard: 2 minutes with no Edge or headless shell, and nothing on 4173 or 5173–5179.
- It writes `_ops/pc-steward/slot/archetypes-captures.started`.
- It starts the overlay (5199, `g1-heavy-preview`) and vite (5181).
- It runs both capture scripts, which resume after a kill.
- Then, ok or failed, it stops what it started and writes `.done`.

**Results:**
- `.done`: status ok; G1 56 shots, Heavy 180; no errors; no ports left open.
- The kill-and-resume test killed the first G1 run after 3 shots, and the rerun printed "resuming: 3 shots already
  done".
- **The reports' mesh counts read 0** (`_H loaded`, and the G1 `meshes`). The mesh fetches don't show in the page's
  resource timing. The class is applied, as the images show; the count is not evidence either way.

## The review, by looking (grounding aside)

**Heavy against Medium:** 6 outfits and 22 items; idle front and back, plus the kick.
- **Every missing piece is one the class notice names.** Examples: the starter T-shirt and canvas shoes, the arcade
  bomber, the alliance helmet and sneakers, the cupid tights, the arena-ready low sneakers. No piece drops silently.
- **The head and its sockets are right.** The visor, headphones, glasses, hoods, bucket, umpire and fencer masks,
  headband and shoe-phone all sit on the Heavy head as on Medium.
- **The hair is right:** the mullets, the curly bob, the cupid wig.
- **The back items are right:** the bandolier, the quiver, both demon tails, the cupid wings.
- **The body masks are right.** No skin pokes through the sweaters, jeans, coats, tank, skirt, kilt or tights, standing
  or in the kick.
- **Not chased:** a faint line along the upper chest by the collarbone on the bare Heavy chest. Something similar
  shows on the bare Medium chest. It looks like the skin's own detail.

**G1 (Light against Medium):**
- **The quarter socks match Medium** under the cotton (white mariachi) and wool (lawyer-black mariachi) materials, front,
  side and back. The wool sock, which reads UV1 and has only UV0 on Light, shows the same ribbing.
- **The tutu matches** in idle, at the hips and in the kick.
- **Apart from scale, the float is the only difference.**

## The real-app check (13:47–13:56 UTC, on the steward's go)

**How it ran:** `MODE=groundcheck` [run-slot.mjs](run-slot.mjs) on this branch, with the same quiet guard, markers and
self-stop. It ran [ground-check.mjs](ground-check.mjs): starting outfit, idle at 6 s, the world heights of the bones
from the dev harness.

| | pelvis (m) | ball l / r (m) | pelvis ÷ Medium |
| --- | ---: | ---: | ---: |
| Light | 0.8183 | 0.0131 / 0.0140 | **0.8499** (class 0.85) |
| Medium | 0.9628 | 0.0154 / 0.0165 | 1 |
| Heavy | 1.1072 | 0.0177 / 0.0190 | **1.1500** (class 1.15) |

- **The gate passes:** each ratio is within 0.02 of the class scale. Before the fix, Light's ratio was ~1.0.
- **The balls of the feet sit 1–2 cm up in every class,** at the class scale of Medium's, so the soles touch the floor.
- **The images agree:** all three stand on their contact shadows (`$M/captures-2026-11-29/ground/`).
- **The 56 G1 shots were re-taken on the fixed build** (`$M/captures-2026-11-29/g1-fixed/`) for the user's A/B page.
- `.done`: ok. Nothing was left running.

## Next

1. **A release once this merges**, on the user's yes.
