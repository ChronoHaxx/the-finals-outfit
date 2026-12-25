# Mobile full screen and AR (3 Dec 2026)

On 3 Dec 2026 the owner asked, from an iPhone, for a full-screen mode and an AR mode on mobile where the builder did not
have them yet. Branch `claude/mobile-immersive-ar-2026-12-03`, draft PR #158. Nothing here is merged or deployed by
this work; it goes into the next release ask.

## What each device gets

| Device | Full screen | AR |
| --- | --- | --- |
| iPhone, Safari tab | CSS layout (no element Fullscreen API on iPhone). Says once, beside the full-screen button: *Share, then Add to Home Screen* for no address bar, and that the app keeps its own saved outfits (see "Home-screen storage" below). | None by default. With the Quick Look flag on: **View in AR** builds a USDZ on the phone and opens AR Quick Look. |
| iPhone, home-screen app | No browser bars at all (manifest `display: standalone`, `black-translucent` status bar). The page keeps clear of the status bar and home indicator; full screen uses the whole display. | As above. |
| iPad | Real Fullscreen API (as since PR #27). | As iPhone (Quick Look, flag). |
| Android Chrome | Real Fullscreen API (as since PR #27); installable as an app. | **View in AR** (WebXR `immersive-ar`): the live scene, same shaders and outfit, on a hit-tested floor at real scale. No file. |
| Desktop | Unchanged. | No button (Chrome on desktop reports no `immersive-ar`). |

## Facts checked (3 Dec 2026, web search, standard mode)

- **iPhone Safari has no element fullscreen.** Only `<video>` can go fullscreen on iPhone; WebKit bug 206854 tracks it,
  and a March 2026 report was closed as its duplicate. Safari 17.4 beta removed the brief iPhone support of 17.2 beta.
  caniuse marks iOS `requestFullscreen` "partial" through 27.2. iPad has it.
  [WebKit 206854](https://www2.webkit.org/show_bug.cgi?id=206854),
  [WebKit 310661](https://bugs.webkit.org/show_bug.cgi?id=310661),
  [caniuse](https://caniuse.com/mdn-api_element_requestfullscreen),
  [Apple forums 133248](https://developer.apple.com/forums/thread/133248).
- **Home-screen apps on iOS.** Since iOS 26, every site added to the Home Screen opens as a web app by default, manifest
  or not; the manifest is still read (icons, display, start URL, scope). `display: standalone` works since iOS 11.3;
  `fullscreen` falls back to standalone, `minimal-ui` to the browser. `black-translucent` is still the only way to draw
  under the status bar. iOS 26.1 had a status-bar regression in full-screen web apps.
  [heise](https://heise.de/-10749652), [firt.dev iOS PWA notes](https://firt.dev/notes/pwa-ios/),
  [WebKit 301994](https://bugs.webkit.org/show_bug.cgi?id=301994).
- **Home-screen storage (review of #158, checked 3 Dec 2026).** On iOS a home-screen web app gets its own storage
  container: nothing in localStorage or IndexedDB is shared with Safari. A WebKit engineer called it by design in 2022
  ("Home Screen apps are created as isolated entities without shared state with the browser"); web.dev's storage guide
  says the same. Since iOS 17.2 login cookies are copied into the app when it is installed (firt.dev), but site storage
  is not. Safari's seven-day cap on script-written storage does not apply to home-screen apps. No 2025-2026 source says
  iOS 18 or 26 changed the isolation. So saved outfits, squads and settings made in Safari are not in the home-screen
  app, and removing its icon deletes what was saved in it. The tip says so before anyone follows it. An export/import of
  the library is a follow-up (PR body).
  [WebKit 181849](https://bugs.webkit.org/show_bug.cgi?id=181849),
  [web.dev, Storage for the web](https://web.dev/articles/storage-for-the-web),
  [firt.dev](https://firt.dev/notes/pwa-ios/), [WebKit blog, storage policy](https://webkit.org/?p=14403).
- **100dvh and safe areas on iOS 26 Safari.** Several reports of fixed and viewport-sized layouts misbehaving under the
  floating tab bar; Safari 26.1 fixed a bottom gap for viewport-sized fixed containers. The builder never scrolls, so
  the toolbar never collapses under it; this stays a real-device check.
  [Apple forums 800798](https://developer.apple.com/forums/thread/800798),
  [WebKit 297779](https://bugs.webkit.org/show_bug.cgi?id=297779).
- **WebXR on iPhone:** none (visionOS only). [firt.dev](https://firt.dev/notes/pwa-ios/).
- **AR Quick Look.** `<a rel="ar">` with one `<img>` child; detection by `a.relList.supports("ar")`, which alone can say
  yes where Quick Look cannot show AR (WKWebView, [WebKit 239135](https://bugs.webkit.org/show_bug.cgi?id=239135); Apple
  lists Quick Look AR for iPhone, iPad and Vision Pro only). So the viewer also requires iPhone or iPad, as model-viewer's
  `IS_IOS` does (an iPad in desktop mode reports `MacIntel` with touch points), and accepts the iOS browsers model-viewer
  names (CriOS, EdgiOS, FxiOS, GSA, DuckDuckGo). Review of #158. A blob URL works:
  model-viewer generates its USDZ with three's USDZExporter, puts it on a blob URL (type `model/vnd.usdz+zip`) with a
  `download` attribute and clicks a hidden anchor after the async build. iOS 17 had blob regressions, fixed in 17.5
  beta 4. URL fragments (`#allowsContentScaling=0`) are ignored on blob URLs.
  [WebKit blog](https://webkit.org/blog/8421/viewing-augmented-reality-assets-in-safari-for-ios/),
  [model-viewer ar.ts](https://github.com/google/model-viewer/blob/master/packages/model-viewer/src/features/ar.ts),
  [model-viewer #4746](https://www.github.com/google/model-viewer/issues/4746),
  [WebKit 259141](https://bugs.webkit.org/show_bug.cgi?id=259141),
  [Apple forums 676598](https://developer.apple.com/forums/thread/676598).
- **Quick Look shares the file.** Its share sheet hands on what it was given; on iOS 26.0-26.1 it shares the USDZ file
  itself rather than a source URL (reported as an IP leak, no workaround, thread locked).
  [Apple forums 812371](https://developer.apple.com/forums/thread/812371).
- **WebXR AR on Android.** `immersive-ar` with the `hit-test` feature (`requestHitTestSource`, secure context only) on
  ARCore devices; DOM overlay shipped in Chrome 83 for Android. Android XR Chrome also supports hit test and anchors.
  Detection is at run time (`isSessionSupported("immersive-ar")`), so no version is assumed.
  [MDN requestHitTestSource](https://developer.mozilla.org/en-US/docs/Web/API/XRSession/requestHitTestSource),
  [caniuse DOM overlays](https://caniuse.com/wf-webxr-dom-overlays),
  [Android XR web](https://developer.android.com/develop/xr/web).
- **three.js USDZExporter (r184, read from `node_modules`).** MeshStandardMaterial only, one material per mesh (an
  array is skipped with a warning; geometry groups are ignored). No skinning or morphs: positions as stored. Writes
  `map` (+ opacity from its alpha when `transparent`, `opacityThreshold` from `alphaTest`), `emissiveMap`
  (× emissive × intensity), `normalMap`, `aoMap` (R), `roughnessMap` (G), `metalnessMap` (B); clearcoat for physical.
  Textures always PNG, scaled to `maxTextureSize`; geometry as ASCII USDA, stored uncompressed. No `doubleSided` (warns).
  Texture offset/repeat go into a `UsdTransform2d` that Quick Look misreads (FB10036297, FB11442287).

## How it is built

- **Full screen** (`src/lib/immersive-mode.ts`, `src/pages/Builder.tsx`, `src/components/CharacterViewer.tsx`).
  PR #27's mode is unchanged in kind. Found on a 390 px phone viewport: the worded **Exit full screen** button ran 30 px
  off the left edge. It now stays the icon below a 28rem stage (label and aria-label unchanged). The iPhone tip shows
  only where the Fullscreen API is absent, `navigator.standalone === false` and the display is not standalone.
- **Home-screen app** (`public/manifest.webmanifest`, `public/icons/`, `index.html`, `src/index.css`). Relative
  `start_url`, `scope` and `id`, so the app starts at the deployment's base path (tested against the Pages path and a
  root host). Icons from `public/favicon.svg` (`scripts/build-app-icons.mjs`). `--frame-top`/`--frame-bottom` are the
  safe-area insets in `display-mode: standalone` and 0 in a tab; `body` pads by them and `h-frame` replaces `h-dvh` on
  the one-screen pages.
- **WebXR AR** (`src/lib/ar-support.ts`, `src/components/ArView.tsx`). Placement offsets the XR reference space, not
  the rig: the scene origin (feet, lights, floor shadow) lands on the tapped floor point, turned to face the viewer.
  For the session the still-view accumulator, the contact shadow, the automatic resolution, orbiting and light markers
  are off, because three draws every `render()` through the XR camera while presenting (and would move the contact
  shadow's camera). The floor shadow (sun shadow only) stands the contestant on the real floor when the sun casts.
  The camera's pose, fov and clip range and three's custom reference space are restored when the session ends.
- **Quick Look** (`src/rig/ArQuickLook.ts`, bake shared with `src/rig/OutfitExport.ts`). CPU pose at one instant in the
  rig root's frame (morphs, both skin influence sets, mesh transform), the export's UV-space bake at 512 px per UV tile,
  one mesh per baked section and tile with the tile placement folded into the UVs, real back faces for double-sided
  materials, then USDZExporter. Code in its own chunk (18 KB), loaded on the first tap, and only in a build with the flag `on` or `query`: with it off the import is dead code at build time and no chunk is emitted (`tests/ar-quick-look-build.test.ts`). Quick Look is offered on iPhone and iPad only.

## What survives the USDZ path

From the code paths, not yet seen on a device (the GPU-slot and iPhone checks below decide):

| Part | In the USDZ |
| --- | --- |
| Body, head, face | Yes: baked base colour, normal, ORM. Body-hide cut-outs as alpha-tested opacity. |
| Layered outfit parts | Yes, each section and UV tile its own mesh. Fitting morphs applied. |
| Hair cards | Yes: alpha-tested (threshold 0.3, as the .glb), back faces as real triangles. |
| Emissive parts, screens | Yes: baked emissive map with its peak as the scale. Animated screens are frozen at the bake. |
| Glass, thin translucent | Blended with the source opacity; no refraction or transmittance. |
| Additive holograms | Left out (UsdPreviewSurface has no additive blending), as in the .glb export. |
| Glitch and other time-driven effects | One frame, as baked. |
| View-dependent shading (cloth sheen, glass) | Taken from the camera at the moment of the bake. |
| Fur shells (shader vertex offset) | The shells sit on the base surface; the offset is not reproduced. |
| Sections that are not standard materials, or have no UVs | Left out, listed in the console. |

Size is unmeasured: PNG textures (three per baked material, 512 px) plus uncompressed ASCII geometry. The GPU-slot run
prints `[ar quick look] N MB, P pieces, T triangles` to the console.

## The owner's decision (asset exposure)

Quick Look lets anyone save and share the USDZ it opens, and since iOS 26 the share sheet sends the file itself. That is
a new downloadable copy of the assembled outfit, against the asset-lockdown wish. So it ships **off**:
`VITE_AR_QUICK_LOOK` unset (or any value but `on`/`query`) means no Quick Look anywhere in production; `query` allows it
only with `?arquicklook=1`; `on` turns it on for every iPhone and iPad. The dev server honours `?arquicklook=1`. The
WebXR route makes no file and needs no decision.

**Since 24 Dec 2026 Android's button is behind a link flag too:** only an address with `?arview=1` shows it, because it has
never run on a real phone. Once the user's phone check passes, change `WEBXR_FLAG` in `src/lib/ar-flag.ts` to `"on"`. The
Guide and the Credits page follow the flags, and share links drop both parameters.

## Checks (3 Dec 2026, head of the branch when this record was written)

- `npm test`: 1217 pass, 8 fail (the known `public/models` and ski-blade fixture tests), 6 skipped.
- `npx tsc --noEmit -p tsconfig.app.json`: pass.
- `npm run build` with `PUBLIC_TEXT_DENYLIST` set and `VITE_BASE=/the-finals-outfit/`: pass.
- `npm run check:notices`: 20 packages, each with its licence text.
- Phone viewport (headless Edge, SwiftShader, no models loaded; dev server and the production build): page 390x844 with
  no scroll; full screen covers 390x844 with the controls inset by the safe areas; the exit button 32x32 on screen;
  simulated home-screen insets (47/34 px) give a 763 px page under the status bar and no scroll; the iPhone tip shows
  in a Safari-tab emulation only. A faked WebXR device shows **View in AR** (disabled until the contestant loads);
  desktop shows none.
- Not run here (GPU or device): a real outfit in AR, a USDZ of a real outfit, Quick Look itself.
