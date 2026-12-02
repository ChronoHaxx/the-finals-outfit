import { SLOT_LABELS, type Slot } from "./slots";
import { ARCHETYPE_LABELS, bodyTypeOn, type ArchetypeId } from "./archetype";
import { BODY_TYPE_LABELS } from "./body-type";

// Builds a prefilled GitHub "new issue" link. Nothing is submitted: the person reviews the text on
// GitHub and decides whether to file it. No backend or token is involved.

export interface IssueItem { slot: Slot; id: string; name: string; status: string }
export interface IssueContext {
  repositoryUrl: string;      // https://github.com/<owner>/<repo>
  shareUrl: string;           // stable outfit link that reproduces the build
  items: readonly IssueItem[];
  focus?: IssueItem;          // the item the report is about, when one was chosen
  body?: string;              // the class and body type the viewer shows (bodyLabel); no line without it
  userAgent?: string;
  viewport?: { width: number; height: number; pixelRatio: number };
  catalog?: "public" | "developer";
}

// GitHub rejects very long query strings; keep well under the common ~8 KB URL limit.
export const MAX_ISSUE_URL = 7000;

/** The report's body line: the class shown and the body type it shows on that class, e.g. "Heavy · Masculine" (an
 *  Androgynous outfit shows as Masculine on Light and Heavy, as the viewer draws it). */
export function bodyLabel(archetype: ArchetypeId, bodyType: unknown): string {
  return `${ARCHETYPE_LABELS[archetype]} · ${BODY_TYPE_LABELS[bodyTypeOn(bodyType, archetype)]}`;
}

export function issueTitle(context: IssueContext): string {
  const subject = context.focus ? `${context.focus.name} (${SLOT_LABELS[context.focus.slot]})` : "Outfit preview";
  return `Preview issue: ${subject}`;
}

export function issueBody(context: IssueContext): string {
  const lines = [
    "## What looks wrong",
    "<!-- Describe what you see and what you expected (the in-game icon or look). Screenshots help. -->",
    "",
    "## Steps to reproduce",
    `1. Open ${context.shareUrl}`,
    "2. Rotate or zoom to the problem area.",
    "",
    "## Outfit",
    ...context.items.map(item =>
      `- ${SLOT_LABELS[item.slot]}: ${item.name} \`${item.id}\` (${item.status})${item.id === context.focus?.id ? " **← reported item**" : ""}`),
    "",
    "## Context",
    ...(context.body ? [`- Body: ${context.body}`] : []),
    ...(context.catalog ? [`- Catalog: ${context.catalog}`] : []),
    ...(context.viewport ? [`- Viewport: ${context.viewport.width}×${context.viewport.height} @${context.viewport.pixelRatio}x`] : []),
    ...(context.userAgent ? [`- Browser: ${context.userAgent}`] : []),
  ];
  return lines.join("\n");
}

export function issueUrl(context: IssueContext): string {
  const base = `${context.repositoryUrl.replace(/\/+$/, "")}/issues/new`;
  const make = (body: string) => `${base}?${new URLSearchParams({ title: issueTitle(context), body, labels: "preview" })}`;
  let url = make(issueBody(context));
  if (url.length > MAX_ISSUE_URL) {
    // Drop the per-item list first; the share link still reproduces the full outfit.
    url = make(issueBody({ ...context, items: context.focus ? [context.focus] : [] }));
  }
  if (url.length > MAX_ISSUE_URL) url = make(issueBody({ ...context, items: [], userAgent: undefined }));
  return url;
}
