# Credits and scope

This is an unofficial fan project. It is not affiliated with, endorsed by, or
connected to Embark Studios AB.

## What belongs to whom

THE FINALS, its cosmetics, and every mesh, texture and icon depicting them are
the property of **Embark Studios AB**. Nothing in this repository grants any
right to them.

The application code here is original work. The cosmetic catalog in
`src/data/items.json` is metadata — item identifiers, display names and
equipment slots, including internal entries found in the extracted catalog.
These are game metadata of the same kind
catalogued publicly by [thefinals.wiki](https://thefinals.wiki) and
[the-finals.fandom.com](https://the-finals.fandom.com), and they are kept here
so the builder has something to build with. The artwork the catalog *points at*
is not kept here, and never has been.

Public display names and catalog matching in `src/data/wiki-catalog.json` use
[THE FINALS Wiki](https://www.thefinals.wiki/wiki/All_Cosmetics), retrieved on
12 September 2026, together with the game's localization table. Each match
records its wiki page and revision. Wiki descriptions and artwork are not
included. See `_docs/public-catalog-2026-09-12.md` for matching rules and limits.

## What is deliberately not in this repository

Extracted game assets — item icons, character and cosmetic meshes, skin and
material textures, and anything baked or rendered from them.

This is a decision, not an oversight. Git history cannot be un-published: a
commit that ships Embark's artwork stays shipped even after a later delete, and
a private repository that is made public publishes its entire history in one
act. So the raw material stays on the machine that generated it, and only the
curated layer is committed.

Almost none of the extraction technique in `scripts/` is original work here. It
was worked out in public, over months, by the people in the FModel Discord's
`#the-finals` thread and its sister threads — packed texture channel layouts, the
bone-binding and rig discoveries, decal placement maths, and the independent
`.ucas` extractor that made any of it possible.

## Tools, data and inspiration

The site's own [Credits & licences page](https://chronohaxx.github.io/the-finals-outfit/#/credits)
(`src/data/credits.ts`) is the up-to-date list. It is linked from the builder's
footer and the roadmap's footer. In short:

- **Community research:** the FModel Discord's THE FINALS thread
  ([fmodel.app/discord](https://fmodel.app/discord)), and dogecore's type
  mappings for the Season 12 game files.
- **Tools** (used offline to prepare the models; none of their code runs on the
  site): [FModel](https://github.com/4sval/FModel) (GPL-3.0),
  [CUE4Parse](https://github.com/FabianFG/CUE4Parse) (Apache-2.0),
  [UEFormat](https://github.com/h4lfheart/UEFormat) (GPL-3.0-or-later),
  [Blender](https://www.blender.org/) (GPL-2.0-or-later),
  [glTF-Transform](https://gltf-transform.dev/) (MIT),
  [sharp](https://sharp.pixelplumbing.com/) (Apache-2.0) and
  [Playwright](https://playwright.dev/) (Apache-2.0). The site's Credits page
  names them too, each with what it is used for (`NAME_GAME_FILE_TOOLS` in
  `src/data/credits.ts`, the owner's choice of 1 Dec 2026).
- **Inspiration and related projects** (no code from them is used here):
  JeremyHedgehog's [Finals Texturer](https://github.com/JeremyHedgehog/finals-texturer)
  (GPL-3.0), a Blender add-on whose documented material rules were a useful
  cross-check, and Teralix42's ARC Texturer Revamped (GPL-3.0), a Blender add-on
  for another Embark game whose outfit assembly and labelled fallbacks for
  unfinished materials informed ideas here. Google's
  [model-viewer](https://modelviewer.dev/) (Apache-2.0): the iPhone and iPad
  route of View in AR (built only with `VITE_AR_QUICK_LOOK`, off by default; the
  Credits page names it only in such a build) opens its model the way
  model-viewer does, a file made in the page handed to AR Quick Look. On Android,
  View in AR follows three.js's AR examples to stand the contestant on a real
  floor; until it has been tried on a real phone, the site shows it, and credits
  it, only at an address ending in `?arview=1`.
- **Open-source libraries in the site:** React, three.js, zeux's
  [meshoptimizer](https://github.com/zeux/meshoptimizer) decoder (MIT; it comes
  with three.js and unpacks the compressed 3D files, and meshoptimizer also
  compresses them offline), 101arrowz's [fflate](https://github.com/101arrowz/fflate)
  (MIT; also inside three.js), React Three Fiber, Drei, Zustand, React Router, Zod
  and the Saira typeface, built with Vite, Tailwind CSS and TypeScript. Every
  build writes the licence text of each bundled package, of the code three.js
  copies in and of Vite's runtime helpers to `third-party-licenses.txt` at the
  site's root, and fails if anything it ships has none.

## Where the site uses its own rule, not the game's

Most of how clothes fit and move here follows the game's own rules. Where the
game's files give no answer, the site fills the gap with a rule of its own, and
that rule is not Embark's work or a claim about the game:

- **Chest pins on thick tops.** Pins, badges and other chest items move with the
  chest and shoulder as in the game. How far they stand out on a puffer, a coat
  or a hoodie is our own rule (`src/rig/PinSeat.ts`). See
  `_docs/chest-pins-2026-12-24/README.md`.

## What the deployed site serves

The repository holds no artwork, but a deployed build points `VITE_ASSETS_BASE`
at a host that serves it, so the running site does display Embark's item icons
and meshes.

Those files were **extracted from the game's own package files** with the
community tooling described above. They did not come from thefinals.wiki, from
the Fandom wiki, or from any other third party, and no licence from those
sources applies to them — the catalog *metadata* overlaps with what those wikis
publish; the artwork does not. Saying otherwise would misdescribe both the files
and the wikis.

Keeping the artwork out of git rather than off the internet is a deliberate and
limited distinction: a host can be emptied, and git history cannot.

## Corrections and removals

If you hold rights to something reproduced here and want it changed or taken
down, that request will be honoured without argument. Open an issue.
