// Early stop: was a file this release leaves on v21's hosts edited on this PC since? The planner refuses such a file too,
// but only after the new files are copied. Reads three small files, no model file.
//   node check-listing.mjs PREVIOUS_PLAN REPORT.json PATHS.txt        (from the repo root)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const { unchangedFiles } = await import(pathToFileURL(resolve('scripts/lib/unchanged-files.mjs')).href);
const [plan, reportPath, list] = process.argv.slice(2), report = JSON.parse(readFileSync(reportPath, 'utf8'));
const known = unchangedFiles(readFileSync(plan), report), edited = [];
let kept = 0;
for (const p of readFileSync(list, 'utf8').split(/\r?\n/).filter(Boolean)) try { if (known(p)) kept++; } catch (error) { edited.push(error.message); }
if (edited.length) { console.log(`${edited.length} edited: ${edited.slice(0, 5).join('; ')}`); process.exit(1); }
console.log(`${report.checked} files of the last release listed in ${report.listSeconds} s at ${report.at}; the ${kept} this release needs are unchanged since ${report.since}`);
