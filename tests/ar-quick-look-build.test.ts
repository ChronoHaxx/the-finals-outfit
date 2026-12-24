import { test } from "node:test";
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build, type Rollup } from "vite";

// AR Quick Look ships only where the owner turns it on (VITE_AR_QUICK_LOOK, src/lib/ar-flag.ts): it hands visitors a
// USDZ they can save and share. Review of PR #158: with the flag off it must be absent from the build itself, not just
// hidden, so the production bundle carries no USDZ writer at all. This builds the app (in memory, no public folder)
// without the flag and with it, and looks for the Quick Look chunk and the USDZ media type in what would ship.

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

async function shipped(flag: string | undefined): Promise<{ files: string[]; code: string }> {
  const saved = process.env.VITE_AR_QUICK_LOOK;
  if (flag === undefined) delete process.env.VITE_AR_QUICK_LOOK; else process.env.VITE_AR_QUICK_LOOK = flag;
  try {
    const result = await build({
      root, configFile: join(root, "vite.config.ts"), mode: "production", logLevel: "silent", publicDir: false,
      build: { write: false, reportCompressedSize: false },
    });
    const outputs = (Array.isArray(result) ? result : [result]) as Rollup.RollupOutput[];
    const chunks = outputs.flatMap(output => output.output);
    return {
      files: chunks.map(chunk => chunk.fileName),
      code: chunks.map(chunk => chunk.type === "chunk" ? chunk.code : "").join("\n"),
    };
  } finally {
    if (saved === undefined) delete process.env.VITE_AR_QUICK_LOOK; else process.env.VITE_AR_QUICK_LOOK = saved;
  }
}

test("with VITE_AR_QUICK_LOOK unset the build has no Quick Look code; with it set, it does", { timeout: 240_000 }, async () => {
  const off = await shipped(undefined);
  assert.ok(off.files.some(file => /^assets\/index-.*\.js$/.test(file)), "the app was built");
  assert.ok(!off.files.some(file => /ArQuickLook/.test(file)), `no Quick Look chunk: ${off.files.filter(f => f.endsWith(".js")).join(", ")}`);
  assert.doesNotMatch(off.code, /model\/vnd\.usdz\+zip/, "no USDZ media type anywhere in the shipped code");
  assert.doesNotMatch(off.code, /preliminary:anchoring/, "no USDZ writer");
  // The same check finds it when it is there, so the absence above is real.
  const query = await shipped("query");
  assert.ok(query.files.some(file => /ArQuickLook/.test(file)), "a query build carries the Quick Look chunk");
  assert.match(query.code, /preliminary:anchoring/);
});
