// Record the uploaded hosts from the wrangler logs. Prints nothing secret; writes one new file.
//   node write-hosts.mjs PLAN GENERATED_DIR V SHARD_IDS OUT.json      (SHARD_IDS e.g. 1,2 for the leaves, 0,1,2 for all)
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [planPath, dir, v, ids, out] = process.argv.slice(2);
if (!out) throw new Error('usage: write-hosts.mjs PLAN GENERATED_DIR V SHARD_IDS OUT.json');
if (existsSync(out)) throw new Error(`Preserve ${out}`);
const plan = JSON.parse(readFileSync(planPath, 'utf8'));
const shards = {};
for (const id of ids.split(',').map(Number)) {
  const { name } = plan.shards[id];
  const log = readFileSync(join(dir, `wrangler-${v}-shard-${name.slice(-3)}.log`), 'utf8');
  const urls = [...new Set(log.match(/https:\/\/[0-9a-f]{8}\.the-finals-outfit-assets\.pages\.dev/g) ?? [])];
  if (urls.length !== 1) throw new Error(`${name}: expected one immutable host in the wrangler log, found ${urls.length}`);
  const { manifestSha256 } = JSON.parse(readFileSync(join(dir, `stage-${v}-shard-${name.slice(-3)}.json`), 'utf8'));
  shards[name] = { immutable: true, baseUrl: `${urls[0]}/`, manifestSha256, recordedAt: new Date().toISOString() };
}
writeFileSync(out, JSON.stringify({ planSha256: createHash('sha256').update(JSON.stringify(plan)).digest('hex'), shards }, null, 2) + '\n', { flag: 'wx' });
console.log(Object.entries(shards).map(([k, s]) => `${k} ${s.baseUrl}`).join('\n'));
