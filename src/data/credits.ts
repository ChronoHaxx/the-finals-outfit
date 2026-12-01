// Credits & licences (src/pages/Credits.tsx, #/credits). Data only.
//
// The owner's rule (30 Nov 2026): credit everyone this site builds on, down to feature parity and idea inspiration, so
// nothing looks taken without credit. Quietly: a footer link, not a banner. When a new tool, data source, library or
// inspiration starts mattering, add it here. Credit people only by their public handles.
//
// This page is not public text in the src/lib/public-text.ts sense: it names the tools on purpose.

export interface Credit {
  name: string;
  by?: string;
  url?: string;
  licence?: string;
  what: string;
}

export interface CreditSection {
  id: string;
  title: string;
  intro?: string;
  credits: Credit[];
}

/** The build writes the licence text of every bundled open-source package to this file, at the site's root
 *  (vite.config.ts, scripts/lib/third-party-notices.ts). */
export const THIRD_PARTY_NOTICES_PATH = "third-party-licenses.txt";

export const CREDIT_SECTIONS: readonly CreditSection[] = [
  {
    id: "game",
    title: "The game",
    credits: [
      {
        name: "THE FINALS",
        by: "Embark Studios AB",
        url: "https://www.reachthefinals.com/",
        what: "The game, its cosmetics and every model, texture, icon, animation and sound shown here belong to Embark "
          + "Studios. This is an unofficial fan project, not affiliated with or endorsed by Embark Studios. Rights holders "
          + "can open an issue to have anything changed or removed.",
      },
    ],
  },
  {
    id: "data",
    title: "Names and data",
    credits: [
      {
        name: "THE FINALS Wiki",
        url: "https://www.thefinals.wiki/wiki/All_Cosmetics",
        what: "Public cosmetic names and sets, matched page by page. Wiki text and artwork are not copied.",
      },
      {
        name: "THE FINALS Fandom wiki",
        url: "https://the-finals.fandom.com/",
        what: "A second public catalogue, used to check names.",
      },
    ],
  },
  {
    id: "community",
    title: "Community research",
    intro: "Most of what makes the models look right was worked out in public by other people first.",
    credits: [
      {
        name: "The FModel Discord's THE FINALS thread",
        url: "https://fmodel.app/discord",
        what: "Years of shared findings on how the game packs its textures, rigs, decals and files. This site's tooling "
          + "stands on that work.",
      },
      {
        name: "Season 12 mappings",
        by: "dogecore",
        what: "The type mappings shared for the Season 12 game files, which let the site read the new season.",
      },
    ],
  },
  {
    id: "tools",
    title: "Tools",
    intro: "Used offline to prepare the models; none of their code runs on this site.",
    credits: [
      { name: "FModel", by: "4sval and contributors", url: "https://github.com/4sval/FModel", licence: "GPL-3.0",
        what: "Browsing the game's files." },
      { name: "CUE4Parse", by: "FabianFG and contributors", url: "https://github.com/FabianFG/CUE4Parse", licence: "Apache-2.0",
        what: "Reading the game's files." },
      { name: "UEFormat", by: "h4lfheart", url: "https://github.com/h4lfheart/UEFormat", licence: "GPL-3.0",
        what: "Moving models into Blender." },
      { name: "Blender", by: "Blender Foundation", url: "https://www.blender.org/", licence: "GPL-2.0-or-later",
        what: "Converting and checking models." },
      { name: "glTF-Transform", by: "Don McCurdy", url: "https://gltf-transform.dev/", licence: "MIT",
        what: "Optimising the 3D files." },
      { name: "meshoptimizer", by: "Arseny Kapoulkine", url: "https://github.com/zeux/meshoptimizer", licence: "MIT",
        what: "Compressing the 3D files." },
      { name: "sharp", by: "Lovell Fuller and contributors", url: "https://sharp.pixelplumbing.com/", licence: "Apache-2.0",
        what: "Preparing images." },
      { name: "Playwright", by: "Microsoft", url: "https://playwright.dev/", licence: "Apache-2.0",
        what: "Rendering checks against the game's item icons." },
    ],
  },
  {
    id: "inspiration",
    title: "Inspiration and related projects",
    intro: "Projects we learned from or compared notes with. No code from them is used here.",
    credits: [
      {
        name: "Finals Texturer",
        by: "JeremyHedgehog",
        url: "https://github.com/JeremyHedgehog/finals-texturer",
        licence: "GPL-3.0",
        what: "A Blender add-on for THE FINALS. Its documented material rules were a useful cross-check for how this site "
          + "shades skin, faces and clothing.",
      },
      {
        name: "ARC Texturer Revamped",
        by: "Teralix42",
        licence: "GPL-3.0",
        what: "A Blender add-on for Embark's ARC Raiders, whose outfit assembly and labelled fallbacks for unfinished "
          + "materials informed ideas here.",
      },
    ],
  },
  {
    id: "libraries",
    title: "Open-source libraries in this site",
    intro: "The site itself is built with these. Their full licence texts ship with every build.",
    credits: [
      { name: "React and React DOM", by: "Meta Platforms, Inc. and affiliates", url: "https://react.dev/", licence: "MIT",
        what: "The interface." },
      { name: "three.js", by: "three.js authors", url: "https://threejs.org/", licence: "MIT", what: "3D rendering." },
      { name: "React Three Fiber", by: "Poimandres", url: "https://github.com/pmndrs/react-three-fiber", licence: "MIT",
        what: "three.js in React." },
      { name: "Drei", by: "Poimandres", url: "https://github.com/pmndrs/drei", licence: "MIT", what: "3D helpers." },
      { name: "Zustand", by: "Poimandres", url: "https://github.com/pmndrs/zustand", licence: "MIT", what: "App state." },
      { name: "React Router", by: "Remix Software", url: "https://reactrouter.com/", licence: "MIT", what: "Pages and links." },
      { name: "Zod", by: "Colin McDonnell", url: "https://zod.dev/", licence: "MIT", what: "Checking data." },
      { name: "Saira", by: "Omnibus-Type, via Fontsource", url: "https://fontsource.org/fonts/saira", licence: "OFL-1.1",
        what: "The typeface." },
      { name: "Vite, Tailwind CSS and TypeScript", url: "https://vite.dev/", licence: "MIT / MIT / Apache-2.0",
        what: "Building the site." },
    ],
  },
];

/** The npm packages behind each credit in the "libraries" section (tests/credits.test.ts checks that every runtime
 *  dependency in package.json has its credit). */
export const LIBRARY_PACKAGES: Readonly<Record<string, readonly string[]>> = {
  "React and React DOM": ["react", "react-dom"],
  "three.js": ["three"],
  "React Three Fiber": ["@react-three/fiber"],
  "Drei": ["@react-three/drei"],
  "Zustand": ["zustand"],
  "React Router": ["react-router-dom", "react-router"],
  "Zod": ["zod"],
  "Saira": ["@fontsource-variable/saira"],
  "Vite, Tailwind CSS and TypeScript": ["vite", "tailwindcss", "typescript"],
};
