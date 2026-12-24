// Handing the visitor a file to keep (4 Dec 2026, the saved-outfits file).
//
// A download link works in desktop browsers and in Safari on an iPhone (the file goes to Files, in Downloads). A web
// app opened from the iPhone home screen is the awkward case: a download there has no Files sheet to land in, so it
// gets the share sheet instead, whose "Save to Files" keeps it. The share sheet only opens straight from a tap; if
// preparing the file took long enough for the browser to stop counting the tap, the caller shows a button and the
// visitor's next tap opens it ("needs-tap").

export type SaveOutcome = "downloaded" | "shared" | "cancelled" | "needs-tap";

/** True in a web app opened from the iPhone or iPad home screen. */
export function homeScreenApp(): boolean {
  try { return (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; }
}

function canShareFile(file: File): boolean {
  try { return typeof navigator.share === "function" && !!navigator.canShare?.({ files: [file] }); } catch { return false; }
}

export function textFile(text: string, fileName: string, type = "application/json"): File {
  return new File([text], fileName, { type });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Open the share sheet with the file; call straight from a tap. */
export async function shareFile(file: File): Promise<SaveOutcome> {
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    if (error instanceof DOMException && error.name === "NotAllowedError") return "needs-tap";
    throw error;
  }
}

/** Give the visitor the file: the share sheet in a home-screen web app that has one, a download everywhere else. */
export async function saveFile(file: File): Promise<SaveOutcome> {
  if (homeScreenApp() && canShareFile(file)) return shareFile(file);
  download(file);
  return "downloaded";
}
