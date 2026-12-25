// The v22 review site on this PC, as the live site will be once v22 is out.
//   node serve-review.mjs [PORT]        Stop it with Ctrl+C.
// Files v22 adds or changes are opened by name on this PC (release.json, expected-lists.tsv). Every other 3D file comes
// from v21's live hosts, so the hard disk is hardly read. Nothing is uploaded, and no visit is counted: no analytics
// or share-preview address is set.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, '../..');
const port = Number(process.argv[2] ?? 5186), origin = `http://127.0.0.1:${port}/`;
process.chdir(root);
const release = JSON.parse(readFileSync(path.join(here, 'release.json'), 'utf8'));
const local = new Set([...Object.keys(release.controls),
  ...readFileSync(path.join(here, 'expected-lists.tsv'), 'utf8').split(/\r?\n/).filter(Boolean).map(row => row.split('\t')[0])]);
const { owners } = JSON.parse(readFileSync(path.join(root, release.previous.plan), 'utf8'));
// The staging copy on the fast disk holds all of them once it exists (stage-local.sh), so the hard disk stays quiet.
const copy = path.join(process.env.STAGING_ROOT || 'C:/work/the-finals-outfit/release-staging', release.name, 'source/public');
const source = [...local].every(rel => existsSync(path.join(copy, rel))) ? copy : release.source;
const hosts = Object.values(release.previous.hosts).map(id => `https://${id}.the-finals-outfit-assets.pages.dev/`);

// The live site's own hosts (deploy.yml), except that every reconstruction file is asked of this server.
const live = name => /^ {6}(\w+): (https:\S+)$/.exec(readFileSync('.github/workflows/deploy.yml', 'utf8').split(/\r?\n/)
  .find(line => line.startsWith(`      ${name}: https:`)) ?? '')?.[2] ?? (() => { throw new Error(`deploy.yml has no ${name}`); })();
Object.assign(process.env, { VITE_ASSETS_BASE: live('ASSETS_BASE'), VITE_MODELS_BASE: live('MODELS_BASE'), VITE_RECONSTRUCTION_BASE: origin,
  VITE_ANIMATIONS_BASE: live('ANIMATIONS_BASE'), VITE_CHINALS_ANIMATIONS_BASE: live('CHINALS_ANIMATIONS_BASE'), VITE_SCENES_BASE: live('SCENES_BASE') });

const types = { json: 'application/json', glb: 'model/gltf-binary', png: 'image/png', webp: 'image/webp' };
const count = { disk: 0, diskMB: 0, hosted: 0 };
const models = { name: 'v22-models', configureServer(server) {
  server.middlewares.use(async (req, res, next) => {
    const [pathname, query = ''] = (req.url ?? '').split('?');
    if (!pathname.startsWith('/models/') || /(^|&)import(=|&|$)/.test(query)) return next();
    const rel = pathname.slice(1);
    const send = (status, body, cache = 'no-cache') => { res.statusCode = status;
      res.setHeader('Content-Type', types[rel.split('.').pop()] ?? 'application/octet-stream');
      res.setHeader('Cache-Control', cache); res.setHeader('Content-Length', body.length); res.end(req.method === 'HEAD' ? undefined : body); };
    try {
      if (local.has(rel)) { const body = await readFile(path.join(source, rel)); count.disk++; count.diskMB += body.length / 1e6; return send(200, body); }
      if (owners[rel] === undefined) return send(404, Buffer.from('not in v22'));
      const hosted = await fetch(hosts[owners[rel]] + rel); count.hosted++;
      return send(hosted.status, Buffer.from(await hosted.arrayBuffer()), hosted.ok ? 'max-age=3600' : 'no-cache');
    } catch (error) { console.error(`${rel}: ${error.message}`); send(502, Buffer.from(String(error.message))); }
  });
} };
const { createServer } = await import(pathToFileURL(path.join(root, 'node_modules/vite/dist/node/index.js')).href);
const server = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), plugins: [models],
  server: { host: '127.0.0.1', port, strictPort: true, watch: { ignored: ['**/scripts/generated/**', '**/_docs/**'] } } });
await server.listen();
const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
console.log(`v22 review build ${head}: open ${origin}?reconstructed=1   (Ctrl+C stops it)\nnew files come from ${source}`);
setInterval(() => console.log(`so far: ${count.disk} files (${count.diskMB.toFixed(0)} MB) from this PC, ${count.hosted} from the live hosts`), 60_000).unref();
