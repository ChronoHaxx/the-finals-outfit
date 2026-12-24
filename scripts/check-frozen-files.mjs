// Is every file a release takes from an earlier release's hosts really there? (scripts/lib/frozen-files.mjs) Read only.
//
//   node scripts/check-frozen-files.mjs PLAN.json REPORT.json [--at-once 12] [--sample 200] [--retry-seconds 2,10,30] [--estimate]
//
// One header-only request per file, then at least --sample random files downloaded and hashed. Exits 1 on any miss and
// writes no report. It can be stopped at any time: files already found are kept in REPORT.json.found, and the next run
// with the same plan goes on from there. --estimate prints the request count and time, and asks for nothing.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { digest } from './lib/asset-shards.mjs';
import { checkFrozenFiles } from './lib/frozen-files.mjs';

const args = process.argv.slice(2), take = (name, fallback) => { const at = args.indexOf(name); return at < 0 ? fallback : args.splice(at, 2)[1]; };
const atOnce = Number(take('--at-once', 12)), sample = Number(take('--sample', 200)), retries = String(take('--retry-seconds', '2,10,30')).split(',').map(s => Number(s) * 1000);
const estimate = args.includes('--estimate');
const [planPath, reportPath] = args.filter(arg => !arg.startsWith('--'));
if (!planPath || (!reportPath && !estimate) || !(atOnce >= 1 && atOnce <= 32) || !(sample >= 200) || !retries.every(ms => ms >= 0)) {
  console.error('usage: check-frozen-files.mjs PLAN REPORT [--at-once 1-32] [--sample 200 or more] [--retry-seconds 2,10,30] [--estimate]'); process.exit(2); }
const plan = JSON.parse(readFileSync(planPath, 'utf8')), planSha256 = digest(JSON.stringify(plan));
const files = (plan.frozen ?? []).reduce((sum, f) => sum + f.paths.length, 0);
// Measured 24 Dec 2026 against v21's hosts: 3.8 header requests a second for each one in flight.
const minutes = left => { const n = Math.max(1, Math.round(left / (3.8 * atOnce) / 60)); return `${n} minute${n === 1 ? '' : 's'}`; };
if (estimate) { console.log(`${files} header-only requests and ${sample} or more downloads, about ${minutes(files)} at ${atOnce} at once`); process.exit(0); }
if (existsSync(reportPath)) throw new Error(`Preserve ${reportPath}`);

const foundPath = `${reportPath}.found`, done = new Set();
if (existsSync(foundPath)) {
  const [first, ...lines] = readFileSync(foundPath, 'utf8').split('\n');
  if (first !== planSha256) throw new Error(`${foundPath} is about another plan; choose a new report name`);
  lines.slice(0, -1).forEach(line => done.add(line)); // the last piece is empty, or a line cut off when a run was stopped
  if (lines.at(-1)) writeFileSync(foundPath, [first, ...lines.slice(0, -1), ''].join('\n'));
} else writeFileSync(foundPath, `${planSha256}\n`, { flag: 'wx' });
console.log(`${files} files on ${plan.frozen?.length ?? 0} earlier hosts, ${done.size} already found; about ${minutes(files - done.size)} at ${atOnce} at once`);

const started = Date.now();
const report = await checkFrozenFiles(plan, { atOnce, sample, retries, done, onFound: key => appendFileSync(foundPath, `${key}\n`), onProgress: text => console.log(text) });
const summary = { planSha256, checkedAt: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), ...report };
if (report.problems.length) {
  report.problems.slice(0, 20).forEach(problem => console.error(problem));
  console.error(`FAILED: ${report.problems.length} problem(s). Do not point the site at this release.`);
  process.exit(1);
}
writeFileSync(reportPath, `${JSON.stringify(summary, null, 2)}\n`, { flag: 'wx' });
console.log(`all ${report.files} files are there, and ${Object.values(report.sampled).reduce((a, b) => a + b, 0)} sampled files have the planned bytes (${report.requests} requests, ${summary.seconds} s)`);
