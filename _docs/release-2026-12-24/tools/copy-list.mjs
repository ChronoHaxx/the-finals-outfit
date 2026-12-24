// Which files to copy from the hard disk.
//   node copy-list.mjs new PREVIOUS_PLAN PATHS.txt OUT.txt    to plan from: new files and the control folder's own indexes
//   node copy-list.mjs publish PLAN OUT.txt                   to stage from: everything the new hosts will hold
import { readFileSync, writeFileSync } from 'node:fs';
const [what, planPath, ...rest] = process.argv.slice(2), plan = JSON.parse(readFileSync(planPath, 'utf8')), out = rest.at(-1);
const index = p => /^models\/reconstructed-assemblies-v1\/[^/]+\.json$/.test(p);
const paths = what === 'new' ? readFileSync(rest[0], 'utf8').split(/\r?\n/).filter(p => p && (!plan.nodes[p] || index(p)))
  : what === 'publish' ? [...new Set(plan.shards.flatMap(shard => shard.paths))].sort() : undefined;
if (!paths?.length) throw new Error('usage: copy-list.mjs new PREVIOUS_PLAN PATHS OUT | publish PLAN OUT');
writeFileSync(out, `${paths.join('\n')}\n`);
console.log(`${paths.length} files`);
