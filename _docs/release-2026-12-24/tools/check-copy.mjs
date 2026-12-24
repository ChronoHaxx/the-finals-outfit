// Does the copy hold every file the new hosts will hold? Reads names only.
//   node check-copy.mjs PLAN.json COPY_DIR
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const [planPath, dir] = process.argv.slice(2), plan = JSON.parse(readFileSync(planPath, 'utf8'));
const missing = [...new Set(plan.shards.flatMap(shard => shard.paths))].filter(p => !existsSync(join(dir, p)));
if (missing.length) { console.log(`${missing.length} files the plan publishes are not in the copy: ${missing.slice(0, 5).join(', ')}`); process.exit(1); }
const mb = shard => `${shard.paths.length} files, ${(shard.bytes / 1e6).toFixed(0)} MB`;
const beside = plan.shards.slice(1).map(shard => shard.paths.filter(p => plan.owners[p] !== shard.id).length).reduce((a, b) => a + b, 0);
console.log(`the copy is complete: control ${mb(plan.shards[0])}; ${plan.shards.slice(1).map(shard => `leaf ${shard.id} ${mb(shard)}`).join(', ')}, of which ${beside} old files that new ones load beside them`);
