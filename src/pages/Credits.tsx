import { useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import TopBar, { REPOSITORY_URL } from "../components/ProjectLinks";
import { CREDIT_SECTIONS, THIRD_PARTY_NOTICES_PATH, type Credit, type CreditSection } from "../data/credits";
import { builderPath, modeOfPath } from "../lib/site-mode";

// Who and what this site builds on (src/data/credits.ts), in the Roadmap page's layout. A quiet page: the builder's and
// the roadmap's footers link here, the header does not.
const sectionId = (section: CreditSection) => `credits-${section.id}`;
const textLink = "underline underline-offset-2 hover:text-fg";

function CreditEntry({ credit }: { credit: Credit }) {
  return <li className="space-y-1.5 border-b border-line py-4">
    <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span className="text-[19px] font-bold uppercase leading-tight tracking-[0.01em] [font-stretch:75%]">
        {credit.url
          ? <a href={credit.url} target="_blank" rel="noreferrer" className="underline decoration-fg-dim underline-offset-4 transition-colors hover:decoration-finals">{credit.name}</a>
          : credit.name}
      </span>
      {credit.by && <span className="text-sm text-fg-muted">by {credit.by}</span>}
      {credit.licence && <span className="hud border border-line px-1.5 py-1 text-fg-dim" title="Licence">{credit.licence}</span>}
    </p>
    <p className="max-w-3xl text-sm leading-relaxed text-fg-muted">{credit.what}</p>
  </li>;
}

export default function Credits() {
  const location = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const title = document.title;
    document.title = "Credits & licences · Outfit Builder";
    heading.current?.focus();
    window.scrollTo(0, 0);
    return () => { document.title = title; };
  }, []);
  const notices = `${import.meta.env.BASE_URL.replace(/\/?$/, "/")}${THIRD_PARTY_NOTICES_PATH}`;
  return <div className="min-h-dvh">
    <TopBar page="credits" />
    <main className="mx-auto max-w-5xl space-y-12 px-4 py-8 sm:px-6 sm:py-12">
      <header className="space-y-4">
        <Link to={{ pathname: builderPath(modeOfPath(location.pathname)), search: location.search }} className="hud inline-block text-fg-muted transition-colors hover:text-fg">&larr; Back to your outfit</Link>
        <p className="hud flex items-center gap-2 text-fg-muted"><span aria-hidden="true" className="h-3 w-1 bg-finals" />Where credit is due</p>
        <h1 ref={heading} tabIndex={-1} className="display text-[clamp(52px,9vw,96px)] outline-none">
          Credits <span className="text-finals">&amp;</span> licences
        </h1>
        <p className="max-w-2xl text-[15px] leading-relaxed text-fg-muted">
          This site stands on other people's work: the game itself, public wikis, years of community research, free tools
          and open-source libraries. Here is who and what, and under which licence.
        </p>
      </header>

      {CREDIT_SECTIONS.map(section => <section key={section.id} aria-labelledby={sectionId(section)}>
        <h2 id={sectionId(section)} className="display text-[40px]">{section.title}</h2>
        {section.intro && <p className="mt-3 max-w-2xl text-sm leading-relaxed text-fg-muted">{section.intro}</p>}
        <ul className="mt-4 border-t border-line">
          {section.credits.map(credit => <CreditEntry key={credit.name} credit={credit} />)}
        </ul>
      </section>)}

      <footer className="space-y-2 border-t border-line pt-6 text-sm text-fg-muted">
        <p><a href={notices} target="_blank" rel="noreferrer" className={textLink}>Full licence texts of every open-source package in this site</a>.</p>
        <p>Missing a credit, or something here is yours? <a href={`${REPOSITORY_URL}/issues`} target="_blank" rel="noreferrer" className={textLink}>Open an issue on GitHub</a>.</p>
        <p className="text-xs text-fg-dim">Fan-made project, unaffiliated with Embark Studios. THE FINALS is a trademark of Embark Studios AB.</p>
      </footer>
    </main>
  </div>;
}
