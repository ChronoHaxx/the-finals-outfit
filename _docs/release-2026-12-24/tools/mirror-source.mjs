// Copy the files a release needs from the hard disk to the NVMe, once, so planning, encoding, checking and uploading
// never read the hard disk again (v21 read it twice: the planner's hash, then wrangler's).
//   node mirror-source.mjs PATHS.txt PUBLIC_DIR MIRROR_DIR
// It trusts nothing: the planner hashes the mirror, and the gate compares that plan with the previous release, so a bad
// or stale copy shows up as an unexplained change. Reruns continue: a file with the same size and time is kept, and a
// file is only ever renamed into place complete. Files are read one at a time, in folder order, to spare the disk head.
import { copyFileSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const [list, from, to] = process.argv.slice(2);
if (!to) throw new Error('usage: mirror-source.mjs PATHS.txt PUBLIC_DIR MIRROR_DIR');
const source = resolve(from), mirror = resolve(to), started = Date.now();
if (source === mirror) throw new Error('the mirror must be another folder');
const stat = file => statSync(file, { throwIfNoEntry: false });
const same = (a, b) => b && a.size === b.size && Math.abs(a.mtimeMs - b.mtimeMs) < 2000;
const paths = readFileSync(list, 'utf8').split(/\r?\n/).filter(Boolean);
let copied = 0, kept = 0, bytes = 0;
for (const [i, rel] of paths.entries()) {
  if (/^\/|\\|(^|\/)\.\.(\/|$)|:/.test(rel)) throw new Error(`Unsafe path: ${rel}`);
  const src = join(source, rel), dest = join(mirror, rel), a = stat(src);
  if (!a?.isFile()) throw new Error(`Missing source: ${rel}`);
  if (same(a, stat(dest))) kept++;
  else {
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(src, `${dest}.part`); // CopyFileW keeps the source's modified time
    if (!same(a, stat(`${dest}.part`))) throw new Error(`Source changed while copying: ${rel}`);
    renameSync(`${dest}.part`, dest);
    copied++; bytes += a.size;
  }
  if ((i + 1) % 5000 === 0) console.log(`${i + 1}/${paths.length} files, ${(bytes / 1024 ** 3).toFixed(2)} GiB copied, ${Math.round((Date.now() - started) / 1000)} s`);
}
console.log(JSON.stringify({ files: paths.length, copied, kept, bytesCopied: bytes, seconds: Math.round((Date.now() - started) / 1000) }));
