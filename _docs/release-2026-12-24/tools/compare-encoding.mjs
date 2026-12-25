// Would the host already hold every unchanged file? Compares a freshly staged shard with the previous release's
// manifests: a file with the same source must have the same staged bytes, or the host takes it as new and the upload
// grows by gigabytes (a different zlib would do that). Reads manifests only.
//   node compare-encoding.mjs PREVIOUS_FOLDER_PREFIX SHARD_COUNT STAGED_FOLDER...
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const [prefix, count, ...folders] = process.argv.slice(2);
if (!folders.length) throw new Error('usage: compare-encoding.mjs PREVIOUS_FOLDER_PREFIX SHARD_COUNT STAGED_FOLDER...');
const rows = dir => JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).files;
const previous = Object.assign({}, ...Array.from({ length: Number(count) }, (_, i) => rows(prefix + i)));
const hosted = new Set(Object.values(previous).map(row => row.sha256));
const source = row => row.sourceSha256 ?? row.sha256;
let same = 0, fresh = 0, freshBytes = 0; const differ = [];
for (const dir of folders) for (const [rel, row] of Object.entries(rows(dir))) {
  const old = previous[rel];
  if (old && source(old) === source(row) && old.sha256 !== row.sha256) differ.push(rel);
  if (hosted.has(row.sha256)) same++; else { fresh++; freshBytes += row.bytes; }
}
console.log(JSON.stringify({ alreadyHosted: same, toUpload: fresh, toUploadMB: Math.round(freshBytes / 1e5) / 10,
  sameSourceOtherBytes: differ.length, examples: differ.slice(0, 5) }));
if (differ.length) process.exit(1);
