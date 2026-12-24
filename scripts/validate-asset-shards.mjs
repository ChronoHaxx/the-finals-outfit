import fs from 'node:fs';
import { verifyShardRelease } from './lib/verify-shards.mjs';
// A plan with frozen hosts also needs the plan each of them was staged from: --previous OLD_PLAN, once per release.
const args = process.argv.slice(2), previous = [];
for (let at; (at = args.indexOf('--previous')) >= 0;) previous.push(JSON.parse(fs.readFileSync(args.splice(at, 2)[1], 'utf8')));
const [planPath, hostsPath, reportPath] = args;
if (!planPath || !hostsPath) throw new Error('Usage: validate-asset-shards.mjs PLAN HOSTS [REPORT.json] [--previous OLD_PLAN]...');
if (reportPath && fs.existsSync(reportPath)) throw new Error('Preserve the previous report; choose a new output path');
const report = await verifyShardRelease(JSON.parse(fs.readFileSync(planPath, 'utf8')), JSON.parse(fs.readFileSync(hostsPath, 'utf8')), fetch, { previous });
if (reportPath) fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(report, null, 2));
