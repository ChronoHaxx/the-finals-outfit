import { type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { buildShareUrl } from "../lib/share-url";
import { withoutPose } from "../lib/share-pose";
import { withoutView } from "../lib/camera-view";
import { withoutLighting } from "../lib/share-lighting";
import { builderPath, chinalsAvailable, creditsPath, hashSearch, modeOfPath, roadmapPath, type SiteMode } from "../lib/site-mode";
import { DEVELOPER_CATALOG } from "../lib/catalog-mode";
import { useBuildStore } from "../store/useBuildStore";
import { useIntroStore } from "../store/useIntroStore";
import { useGuideStore } from "../store/useGuideStore";
import { useFeature } from "../lib/discovery";
import CatalogUpdateNote from "./CatalogUpdateNote";
import { GitHubIcon, GuideIcon, HangerIcon, NotesIcon } from "./Icons";

export const REPOSITORY_URL = "https://github.com/ChronoHaxx/the-finals-outfit";

const navItem = "flex h-8 items-center gap-1.5 px-2.5 max-sm:px-2 hud text-fg-muted transition-colors hover:text-fg aria-[current=page]:text-fg";

function Wordmark() {
  return <span className="flex items-center gap-2.5">
    <span aria-hidden="true" className="chamfer grid size-8 place-items-center bg-finals text-white [--cut:8px]">
      <HangerIcon size={18} />
    </span>
    <span className="leading-none">
      <span className="display block text-[22px] tracking-[0.01em]">Outfit Builder</span>
      <span className="hud mt-0.5 block text-[8.5px] text-fg-dim">Fan-made · for THE FINALS</span>
    </span>
  </span>;
}

// The outfit on screen as the builder's query ("?o=…"). A link that leaves the builder carries it in its route, so Back
// still works after a reload of the page it opened (the Roadmap round trip). "" when not on the builder.
function useOutfitQuery(onBuilder: boolean): string {
  const build = useBuildStore(state => state.build);
  const bodyType = useBuildStore(state => state.bodyType);
  const playerNumber = useBuildStore(state => state.playerNumber);
  const archetype = useBuildStore(state => state.archetype);
  return onBuilder ? new URL(buildShareUrl(window.location.href, { build, bodyType, playerNumber, archetype })).hash.slice(2) : "";
}

// The app's one header. On the builder the wordmark is plain text: the picker does not write the
// edited outfit into the address bar, so a "home" link there could reload an older shared outfit.
// The Credits page has no header link on purpose: it is a quiet page, reached from the footers (CreditsLink).
export default function TopBar({ page }: { page: "builder" | "roadmap" | "credits" }) {
  const showNotes = useIntroStore(state => state.show);
  const location = useLocation();
  const mode = modeOfPath(location.pathname);
  const switchable = page === "builder" && chinalsAvailable();
  const query = useOutfitQuery(page === "builder");
  return <>
    <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-ink-950 px-3 sm:px-4">
      {page === "builder"
        ? <h1 aria-label={DEVELOPER_CATALOG ? "Developer cosmetic catalog" : "Cosmetic outfit builder"}><Wordmark /></h1>
        : <Link to={{ pathname: builderPath(mode), search: location.search }} aria-label="Back to your outfit"><Wordmark /></Link>}
      {DEVELOPER_CATALOG && <span title="Full extracted catalog · internal names · may include unreleased items. Unlisted, publicly accessible."
        className="hud hidden border border-kept/40 px-1.5 py-1 text-kept sm:block">Dev catalog</span>}
      {switchable && <div className="hidden md:block"><ModeSwitch mode={mode} /></div>}
      <div className="ml-auto hidden pr-2 xl:block"><CatalogUpdateNote /></div>
      <nav aria-label="Project links" className="-mr-1.5 ml-auto flex items-center xl:ml-0 xl:border-l xl:border-line xl:pl-2">
        <button type="button" onClick={showNotes} className={navItem}>
          <NotesIcon size={14} /><span className="hidden sm:inline">Patch notes</span><span className="sm:hidden">Notes</span>
        </button>
        <Link to={page === "builder" ? `${roadmapPath(mode)}${query}` : { pathname: roadmapPath(mode), search: location.search }}
          aria-current={page === "roadmap" ? "page" : undefined} className={navItem}>Roadmap</Link>
        {/* Phones: the Guide button needs the room, so the repository link waits for a wider screen (Report issue still
            leads to GitHub). */}
        <a href={REPOSITORY_URL} target="_blank" rel="noreferrer" aria-label="GitHub repository" className={`${navItem} max-sm:hidden`}>
          <GitHubIcon size={16} />
        </a>
        <GuideButton />
      </nav>
    </header>
    {/* Phones: the header has no room, so the switch gets a row of its own (only where the mode exists). */}
    {switchable && <div className="flex items-center justify-between gap-3 border-b border-line bg-ink-950 px-3 py-1.5 md:hidden">
      <span className="hud text-fg-dim">Game version</span>
      <ModeSwitch mode={mode} />
    </div>}
  </>;
}

/** The quiet way to the Credits page (pages/Credits.tsx) from the builder's footer. Like the header's Roadmap link it
 *  carries the outfit on screen, so the page's Back link returns to it. */
export function CreditsLink({ className }: { className?: string }) {
  const mode = modeOfPath(useLocation().pathname);
  const query = useOutfitQuery(true);
  return <Link to={`${creditsPath(mode)}${query}`} className={className}>Credits</Link>;
}

// The Guide (FeatureGuide.tsx): the tour, an index that points at each control, and the keys. Last in the row, at the
// window's corner. Until a visitor has opened it, it may wear the red "not tried yet" corner (lib/discovery.ts).
function GuideButton() {
  const showGuide = useGuideStore(state => state.show);
  const feature = useFeature("guide", "Guide: the tour, every control and the shortcuts (?)");
  return <button type="button" onClick={showGuide} aria-haspopup="dialog" {...feature} className={navItem}>
    <GuideIcon size={15} /><span className="max-sm:sr-only">Guide</span>
  </button>;
}

// Global | 终极角逐 Chinals (lib/site-mode.ts). It changes the route only: the outfit, the saved outfits and an unsaved
// link draft (whose ?o= stays in the address) are the same in both modes. A pose is dropped, since it names the other
// mode's emotes, and so are a camera view and the lighting, both applied when the link opened (re-reading them would move
// the camera back and offer the lighting again). Replace, not push: Back would otherwise bring back a link the saved
// outfits had already tidied away.
function ModeSwitch({ mode }: { mode: SiteMode }) {
  const navigate = useNavigate();
  const go = (target: SiteMode) => {
    if (target === mode) return;
    navigate({ pathname: builderPath(target), search: withoutLighting(withoutView(withoutPose(hashSearch(window.location.hash)))) }, { replace: true });
  };
  const option = (value: SiteMode, label: ReactNode, title: string) => (
    <button type="button" aria-pressed={mode === value} onClick={() => go(value)} title={title}
      className={`hud flex h-7 items-center gap-1 px-2.5 transition-colors ${mode === value ? "bg-ink-800 text-fg" : "text-fg-muted hover:text-fg"}`}>
      {label}
    </button>
  );
  const feature = useFeature("chinals");
  return <div role="group" aria-label="Game version" {...feature} className="flex border border-line">
    {option("global", "Global", "THE FINALS as published worldwide")}
    {option("chinals", <><span lang="zh-Hans" className="normal-case tracking-normal">终极角逐</span> Chinals</>,
      "终极角逐: THE FINALS as Tencent publishes it in mainland China (emotes only, for now)")}
  </div>;
}
