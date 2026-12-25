import { useEffect, useRef, useState } from "react";
import { useFeature } from "../lib/discovery";
import { PanelHeader } from "./ViewerPanel";
import { SLOT_LABELS, type Slot } from "../lib/slots";
import { getBrowseItem } from "../lib/browse-catalog";
import { assetUrl } from "../lib/assets";
import { hideBroken } from "../lib/hide-broken";
import type { LibrarySnapshot, OutfitRecord } from "../lib/outfit-library";
import { NAME_MAX } from "../lib/outfit-library";
import type { MissingPiece } from "../lib/saved-outfit-pieces";
import { MAX_FILE_BYTES } from "../lib/outfit-transfer";
import { saveFile, shareFile, textFile } from "../lib/save-file";
import {
  confirmImport, deleteOutfit, dismissNotice, dismissToast, duplicateOutfit, exportMessage, exportSavedOutfits, forgetMissing,
  importBlocker, newOutfit, previewImport, renameOutfit, replanImport, saveDraft, selectOutfit, undoImport, useSavedOutfits,
  type ImportPreview,
} from "../store/useSavedOutfits";
import { ChevronIcon, CloseIcon, CopyIcon, PencilIcon, PlusIcon, TrashIcon } from "./Icons";

const iconButton = "grid size-9 shrink-0 place-items-center text-fg-dim transition-colors hover:text-fg disabled:opacity-35 disabled:hover:text-fg-dim";
const notice = "flex items-start gap-2 border px-3 py-2 text-xs leading-snug";
const amber = "border-kept/25 bg-kept/10 text-kept";

function ago(time: number, now: number): string {
  const minutes = Math.round((now - time) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} ${days === 1 ? "day" : "days"} ago`;
  return new Date(time).toLocaleDateString();
}

function currentName(library: LibrarySnapshot | null): string {
  const current = library?.current;
  if (!current) return "Outfit";
  if (current.kind === "draft") return current.draft.name;
  return library.outfits.find(record => record.id === current.id)?.name ?? "Outfit";
}

/** Status beside the outfit name: quiet when all is well, amber when the visitor should know something. */
function SaveState({ library }: { library: LibrarySnapshot | null }) {
  if (!library) return null;
  const draft = library.current?.kind === "draft";
  const [label, warn, title] =
    library.status === "off" ? ["Saving off", true, "This browser does not let the site store anything (private window or blocked site data). Outfits last until you close the tab."]
    : draft ? ["Not saved", true, "This outfit is not one of your saved outfits yet"]
    : library.status === "error" ? ["Save failed", true, `Your browser refused to save: ${library.error ?? "unknown error"}. Your changes are kept on this page and saving retries on your next change.`]
    : library.status === "saving" ? ["Saving…", false, "Saving in this browser"]
    : ["Saved", false, "Saved in this browser"];
  return <span title={title} className={`hud mt-1 whitespace-nowrap ${warn ? "text-kept" : "text-fg-dim"}`}>{label}</span>;
}

function OutfitRow({ record, current, now }: { record: OutfitRecord; current: boolean; now: number }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(record.name);
  const input = useRef<HTMLInputElement>(null);
  // Escape unmounts the field, and a blur on the way out must not save what was typed.
  const settled = useRef(false);
  useEffect(() => { if (editing) { settled.current = false; input.current?.select(); } }, [editing]);
  const pieces = Object.values(record.slots);
  const icons = pieces.map(id => getBrowseItem(id)).filter(item => !!item).slice(0, 5);
  const commit = () => {
    if (settled.current) return;
    settled.current = true;
    setEditing(false);
    renameOutfit(record.id, name);
  };
  const cancel = () => { settled.current = true; setName(record.name); setEditing(false); };
  return <li className={`relative flex items-stretch border-b border-line ${current ? "bg-ink-800" : ""}`}>
    {current && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-finals" />}
    {editing
      ? <form className="flex min-w-0 flex-1 items-center px-3 py-2" onSubmit={event => { event.preventDefault(); commit(); }}>
          <input ref={input} value={name} maxLength={NAME_MAX} aria-label="Outfit name" onChange={event => setName(event.target.value)}
            onBlur={commit} onKeyDown={event => { if (event.key === "Escape") { event.stopPropagation(); cancel(); } }}
            className="h-9 min-w-0 flex-1 border border-ink-600 bg-ink-950 px-2 text-sm text-fg outline-none focus:border-fg" />
        </form>
      : <button type="button" onClick={() => selectOutfit(record.id)} aria-current={current ? "true" : undefined}
          className="flex min-w-0 flex-1 flex-col gap-1 py-2 pl-3 pr-1 text-left transition-colors hover:bg-ink-800">
          <span className="block truncate text-[13px] font-semibold uppercase leading-tight tracking-[0.02em] [font-stretch:87.5%]">{record.name}</span>
          <span className="flex min-w-0 items-center gap-2">
            <span aria-hidden="true" className="flex shrink-0 gap-0.5">
              {icons.map(item => <span key={item.id} className="size-5 bg-ink-700">
                <img src={assetUrl(item.imageUrl)} alt="" width={40} height={40} loading="lazy" decoding="async" onError={hideBroken}
                  className="size-full object-contain" />
              </span>)}
            </span>
            <span className="hud min-w-0 truncate text-[9px] text-fg-dim">
              {pieces.length} {pieces.length === 1 ? "piece" : "pieces"} · {ago(record.updatedAt, now)}
            </span>
          </span>
        </button>}
    {!editing && <span className="flex items-center pr-1">
      <button type="button" className={iconButton} onClick={() => { setName(record.name); setEditing(true); }}
        aria-label={`Rename ${record.name}`} title="Rename"><PencilIcon /></button>
      <button type="button" className={iconButton} onClick={() => duplicateOutfit(record.id)}
        aria-label={`Duplicate ${record.name}`} title="Duplicate"><CopyIcon /></button>
      <button type="button" className={iconButton} onClick={() => deleteOutfit(record.id)}
        aria-label={`Delete ${record.name}`} title="Delete (can be undone)"><TrashIcon /></button>
    </span>}
  </li>;
}

/** The outfit's name, which opens the list of saved outfits. */
export function OutfitSwitcher() {
  const library = useSavedOutfits(state => state.library);
  const [open, setOpen] = useState(false);
  const feature = useFeature("saved-outfits", "Your saved outfits");
  const root = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!open) return;
    setNow(Date.now());
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const name = currentName(library);
  const current = library?.current;
  const atCap = !!library && library.outfits.length >= library.cap;
  return <div ref={root} className="flex min-w-0 items-center gap-2">
    <h2 className="min-w-0">
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} aria-haspopup="dialog"
        aria-label={`Saved outfits: ${name}`} {...feature}
        className="group flex min-w-0 max-w-full items-center gap-1.5 text-left">
        <span className="display truncate text-[24px] group-hover:text-white">{name}</span>
        <ChevronIcon size={12} className={`mb-0.5 shrink-0 text-fg-dim transition-transform group-hover:text-fg ${open ? "rotate-180" : ""}`} />
      </button>
    </h2>
    <SaveState library={library} />
    {open && library && <div role="dialog" aria-label="Saved outfits"
      className="panel absolute inset-x-0 top-[calc(100%+6px)] z-40 flex max-h-[min(70dvh,30rem)] animate-drop flex-col motion-reduce:animate-none lg:top-auto lg:bottom-[calc(100%+6px)] lg:right-auto lg:w-[24rem]">
      <PanelHeader title="Saved outfits" onClose={() => setOpen(false)} closeLabel="Close saved outfits">
        <span className="hud ml-1 tabular-nums text-fg-dim" title={`This browser keeps up to ${library.cap} outfits`}>{library.outfits.length} / {library.cap}</span>
      </PanelHeader>
      {library.status === "off"
        ? <p className={`${notice} ${amber} m-3 mb-0`}>Saving is off: this browser isn’t letting the site store anything (a private window, or site data is blocked). Your outfits last until you close this tab.</p>
        : <p className="px-3 pt-2.5 text-[11px] leading-snug text-fg-dim">Changes save as you go, in this browser only. Private windows forget them when closed, and Safari can clear them after a week without a visit. Share a link to keep an outfit anywhere.</p>}
      {current?.kind === "draft" && <div className={`${notice} ${amber} mx-3 mt-2.5 items-center`}>
        <p className="flex-1">{atCap || current.draft.reason === "cap"
          ? <><b>{current.draft.name}</b> isn’t saved: you have {library.cap} saved outfits. Delete one, then save.</>
          : current.draft.reason === "preset"
            ? <><b>{current.draft.name}</b> is an in-game outfit you haven’t saved. Changing anything saves it.</>
            : <><b>{current.draft.name}</b> is a shared outfit you haven’t saved. Changing anything saves it.</>}</p>
        <button type="button" onClick={() => { if (saveDraft()) setOpen(false); }} disabled={atCap}
          className="hud h-8 shrink-0 bg-fg px-3 text-ink-950 hover:bg-white disabled:opacity-40">Save</button>
      </div>}
      <ul className="mt-2.5 min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-line [scrollbar-width:thin]">
        {library.outfits.map(record => <OutfitRow key={record.id} record={record} now={now}
          current={current?.kind === "record" && current.id === record.id} />)}
        {library.outfits.length === 0 && <li className="px-3 py-4 text-sm text-fg-dim">No saved outfits yet.</li>}
      </ul>
      <div className="border-t border-line p-2">
        <button type="button" onClick={() => { if (newOutfit()) setOpen(false); }} disabled={atCap}
          title={atCap ? `You have ${library.cap} saved outfits. Delete one to make room.` : "Start a new outfit from the starting look"}
          className="flex h-10 w-full items-center justify-center gap-2 border border-ink-600 text-[15px] font-bold uppercase tracking-[0.02em] [font-stretch:70%] transition-colors hover:border-fg hover:bg-ink-800 disabled:opacity-40 disabled:hover:border-ink-600 disabled:hover:bg-transparent">
          <PlusIcon size={13} />New outfit
        </button>
      </div>
      <OutfitFile />
    </div>}
  </div>;
}

const fileButton = "hud flex h-9 flex-1 items-center justify-center border border-ink-600 px-2 text-fg-dim transition-colors hover:border-fg hover:text-fg disabled:opacity-40";

/** "Red, Blue and 3 more" */
function someNames(names: readonly string[]): string {
  if (!names.length) return "";
  const shown = names.slice(0, 3).map(name => `“${name}”`);
  return names.length > 3 ? `${shown.join(", ")} and ${names.length - 3} more` : shown.length > 1
    ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : shown[0];
}

/** What an import will do, before it does it. */
function ImportPlanView({ preview, onBringBack }: { preview: Extract<ImportPreview, { ok: true }>;
  onBringBack: (bringBack: boolean) => void }) {
  const { counts, names, liveAfter, cap, bringBack } = preview.plan;
  const rows: [number, string, string][] = [
    [counts.added, "new", someNames(names.added)],
    [counts.updated, "updated (changed in the file since)", someNames(names.updated)],
    [counts.restored, "back (deleted here)", someNames(names.restored)],
    [counts.deleted, "deleted (deleted in the file after this copy)", someNames(names.deleted)],
    [counts.copies, "kept as copies (changed both here and in the file)", someNames(names.copies)],
    [counts.keptLocal, "kept as they are (newer here)", ""],
    [counts.keptDeleted, "stay deleted (deleted here)", ""],
    [counts.same, "already here", ""],
    [counts.newer, "skipped (saved by a newer version of the site)", ""],
    [counts.skipped, "skipped (damaged in the file)", ""],
  ];
  return <ul className="flex flex-col gap-0.5 text-[11px] leading-snug text-fg-dim">
    {rows.filter(([count]) => count > 0).map(([count, what, list]) => <li key={what}>
      <b className="tabular-nums text-fg">{count}</b> {what}{list && <>: {list}</>}
    </li>)}
    {names.bringBack.length > 0 && <li className="mt-1">
      <label className="flex items-start gap-2 text-fg">
        <input type="checkbox" checked={bringBack} onChange={event => onBringBack(event.target.checked)} className="mt-0.5 shrink-0" />
        <span>Bring back {someNames(names.bringBack)}: deleted here, but still in the file.</span>
      </label>
    </li>}
    {counts.undone > 0 && <li>{counts.undone === 1 ? "1 of these was" : `${counts.undone} of these were`} imported from
      this file before and then undone here: importing brings {counts.undone === 1 ? "it" : "them"} in again.</li>}
    {preview.file.otherParts > 0 && <li>Parts of this file need a newer version of the site and are left out.</li>}
    <li className="mt-1 text-fg">Afterwards: {liveAfter} of {cap} saved outfits.</li>
    {preview.plan.changes && <li>You can undo this import until you reload the page or import another file.</li>}
  </ul>;
}

/** Export and import every saved outfit as a file: to keep a copy, or to carry them to another browser (an iPhone's
 *  home-screen app keeps its own storage, apart from Safari's). Export writes nothing; import shows what it will do
 *  first and has one Undo. */
function OutfitFile() {
  const exportFeature = useFeature("export-outfits", "Save every outfit to a file");
  const importFeature = useFeature("import-outfits", "Add the outfits from an exported file");
  const lastImport = useSavedOutfits(state => state.lastImport);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ text: string; warn?: boolean } | null>(null);
  const [preview, setPreview] = useState<Extract<ImportPreview, { ok: true }> | null>(null);
  /** A file ready to share, when the share sheet needs a fresh tap (a home-screen app). */
  const [ready, setReady] = useState<{ file: File; message: string } | null>(null);

  const report = (text: string, warn = false) => setStatus({ text, warn });
  const failed = (what: string, error: unknown) =>
    report(`Couldn’t ${what}: ${error instanceof Error ? error.message : String(error)}`, true);

  const runExport = async () => {
    setBusy(true); setStatus(null); setPreview(null); setReady(null);
    try {
      const result = await exportSavedOutfits();
      if (!result) { report("Saved outfits aren’t ready yet. Try again in a moment.", true); return; }
      const file = textFile(result.text, result.fileName);
      const outcome = await saveFile(file);
      if (outcome === "needs-tap") { setReady({ file, message: exportMessage(result) }); report("Your file is ready to save."); }
      else if (outcome !== "cancelled") report(exportMessage(result));
    } catch (error) {
      failed("export", error);
    } finally {
      setBusy(false);
    }
  };

  const shareReady = async () => {
    if (!ready) return;
    try {
      const outcome = await shareFile(ready.file);
      if (outcome === "shared") { setReady(null); report(ready.message); }
    } catch (error) { failed("save the file", error); }
  };

  const choose = async (file: File | undefined) => {
    if (input.current) input.current.value = ""; // the same file can be chosen again
    if (!file) return;
    setStatus(null); setPreview(null); setReady(null);
    if (file.size > MAX_FILE_BYTES) { report("This file is too large to be an outfits file. Nothing was imported.", true); return; }
    setBusy(true);
    try {
      const result = previewImport(await file.text(), file.name);
      if (result.ok) setPreview(result); else report(result.message, true);
    } catch (error) {
      failed("read the file", error);
    } finally {
      setBusy(false);
    }
  };

  const runImport = () => {
    if (!preview) return;
    const outcome = confirmImport(preview);
    if (outcome.kind === "stale") {
      setPreview(outcome.preview);
      report("Your outfits changed while this was open, so here is the import again. Nothing was imported yet.");
      return;
    }
    setPreview(null);
    report(outcome.message, outcome.kind === "refused");
  };

  const blocker = preview && importBlocker(preview.plan);
  return <div className="flex flex-col gap-2 border-t border-line p-2">
    <div className="flex gap-2">
      <button type="button" onClick={() => void runExport()} disabled={busy} {...exportFeature} className={fileButton}>Export outfits</button>
      <button type="button" onClick={() => input.current?.click()} disabled={busy} {...importFeature} className={fileButton}>Import outfits</button>
      <input ref={input} type="file" accept="application/json,.json" hidden tabIndex={-1} aria-hidden="true"
        onChange={event => void choose(event.target.files?.[0])} />
    </div>
    {preview && <div role="region" aria-label="Import" className="flex flex-col gap-2 border border-ink-600 bg-ink-900 p-2.5">
      <p className="text-xs leading-snug text-fg">
        {preview.plan.changes ? <>Import <b className="break-all">{preview.fileName}</b>?</>
          : preview.plan.names.bringBack.length > 0
            ? <>Nothing changes from <b className="break-all">{preview.fileName}</b> unless you bring back {preview.plan.names.bringBack.length === 1 ? "the outfit" : "the outfits"} below.</>
            : <>Nothing to import: everything in <b className="break-all">{preview.fileName}</b> is already here, or newer here.</>}
      </p>
      <ImportPlanView preview={preview} onBringBack={bringBack => setPreview(replanImport(preview, bringBack))} />
      {blocker && <p className={`${notice} ${amber}`}>{blocker}</p>}
      <div className="flex gap-2">
        {preview.plan.changes && <button type="button" onClick={runImport} disabled={!!blocker}
          className="hud h-8 flex-1 bg-fg px-3 text-ink-950 hover:bg-white disabled:opacity-40">Import</button>}
        <button type="button" onClick={() => setPreview(null)}
          className="hud h-8 flex-1 border border-ink-600 px-3 text-fg-dim hover:border-fg hover:text-fg">{preview.plan.changes ? "Cancel" : "Close"}</button>
      </div>
    </div>}
    {ready && <button type="button" onClick={() => void shareReady()}
      className="hud h-8 bg-fg px-3 text-ink-950 hover:bg-white">Save the file</button>}
    {status && <p role="status" className={`text-[11px] leading-snug ${status.warn ? "text-kept" : "text-fg-dim"}`}>{status.text}</p>}
    {lastImport && !preview && <div className="flex items-center gap-2 text-[11px] leading-snug text-fg-dim">
      <p className="flex-1">{lastImport.message}</p>
      <button type="button" onClick={() => { const message = undoImport(); if (message) report(message); }}
        className="hud shrink-0 underline underline-offset-2 hover:text-fg">Undo import</button>
    </div>}
  </div>;
}

function missingText(piece: MissingPiece): string {
  const name = piece.name ?? piece.id;
  const slot = SLOT_LABELS[piece.slot as Slot] ?? piece.slot;
  if (piece.reason === "moved" && piece.nowIn) return `${name} (${slot}; now a ${SLOT_LABELS[piece.nowIn]} item)`;
  if (piece.reason === "clash") return `${name} (${slot}; can’t be worn with another piece)`;
  return `${name} (${slot}; not in the catalogue now)`;
}

/** Messages about the outfit on screen that stay until dealt with: pieces that can't be shown, and what the
 * library did on its own (an outfit kept as a copy, a recovery). */
export function OutfitNotices() {
  const library = useSavedOutfits(state => state.library);
  const missing = useSavedOutfits(state => state.missing);
  const onRecord = library?.current?.kind === "record";
  if (!missing.length && !library?.notice) return null;
  return <div className="flex flex-col gap-1.5">
    {missing.length > 0 && <div role="status" className={`${notice} ${amber}`}>
      <p className="flex-1">
        {missing.length === 1 ? "1 saved piece isn’t shown" : `${missing.length} saved pieces aren’t shown`}: {missing.map(missingText).join(", ")}.
        {onRecord && (missing.length === 1
          ? " It stays in this outfit until you put something else in that slot."
          : " They stay in this outfit until you put something else in those slots.")}
      </p>
      {onRecord && <button type="button" onClick={forgetMissing} className="hud shrink-0 underline underline-offset-2 hover:text-fg">Remove</button>}
    </div>}
    {library?.notice && <div role="status" className={`${notice} ${amber}`}>
      <p className="flex-1">{library.notice}</p>
      <button type="button" onClick={dismissNotice} aria-label="Dismiss" className="grid size-5 shrink-0 place-items-center hover:text-fg"><CloseIcon size={11} /></button>
    </div>}
  </div>;
}

/** The result of the last action, with Undo. It floats (a snackbar on phones, over the foot of the 3D view on
 * desktop) so showing it never resizes the viewer. Undo is offered for a while; nothing is lost when it goes. */
export function OutfitToast() {
  const toast = useSavedOutfits(state => state.toast);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => {
      if (useSavedOutfits.getState().toast?.id === toast.id) dismissToast();
    }, toast.undo ? 12_000 : 8_000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  return <div role="status" aria-live="polite"
    className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 lg:absolute lg:inset-x-0 lg:bottom-[calc(100%+8px)]">
    {toast && <div key={toast.id} className="pointer-events-auto flex animate-rise items-center gap-2 border border-ink-600 bg-ink-850 py-1.5 pl-3 pr-1.5 text-xs leading-snug text-fg shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8)]">
      <p className="flex-1">{toast.message}</p>
      {toast.undo && <button type="button" onClick={toast.undo} className="hud h-8 shrink-0 bg-fg px-3 text-ink-950 hover:bg-white">Undo</button>}
      <button type="button" onClick={dismissToast} aria-label="Dismiss" className="grid size-8 shrink-0 place-items-center text-fg-dim hover:text-fg"><CloseIcon size={12} /></button>
    </div>}
  </div>;
}
