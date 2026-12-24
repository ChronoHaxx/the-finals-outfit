import { digest } from './asset-shards.mjs';

// Lets the planner take unchanged files from the last release's plan instead of reading them (readAssetGraph's `known`).
// The only evidence it accepts is a full report from scripts/check-in-place.py about exactly that plan. Anything the
// report found changed stops the plan if the release needs it: such a file must be looked at, not guessed about.
export function unchangedFiles(planBytes, report) {
  const plan = JSON.parse(planBytes), controls = new Set(plan.controls);
  const files = Object.keys(plan.nodes).filter(p => !controls.has(p));
  if (report?.formatVersion !== 1 || report.plan !== digest(planBytes)) throw new Error('The unchanged-files report is not about this plan');
  if (report.folders !== report.allFolders || report.checked !== files.length)
    throw new Error(`The unchanged-files report is partial: ${report.checked} of ${files.length} files`);
  if (!Array.isArray(report.changed) || !Array.isArray(report.touched) || Number.isNaN(Date.parse(report.since)) || Number.isNaN(Date.parse(report.at)))
    throw new Error('Invalid unchanged-files report');
  const changed = new Map(report.changed.map(row => [row.path, row.why])), vouched = new Set(files);
  return p => {
    if (changed.has(p)) throw new Error(`Edited in place since the last release: ${p} (${changed.get(p)})`);
    return vouched.has(p) ? plan.nodes[p] : undefined;
  };
}
