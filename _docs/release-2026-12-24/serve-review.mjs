// The v22 review site on this PC: this worktree's build on the main checkout's local 3D files (the ones v22 uploads).
//   node serve-review.mjs [PORT] [PUBLIC_DIR]        Stop it with Ctrl+C.
// Nothing is uploaded, and no visit is counted: no analytics or share-preview address is set.
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const port = Number(process.argv[2] ?? 5186);
const publicDir = path.resolve(process.argv[3] ?? 'E:/Coding/the-finals-outfit/public');
process.chdir(root);
// Poses, emotes and scenes come from the live hosts, as on the site (without them every pose is the A-pose).
process.env.VITE_ANIMATIONS_BASE = 'https://fd946744.the-finals-outfit-assets.pages.dev/';
process.env.VITE_CHINALS_ANIMATIONS_BASE = 'https://7c9add72.the-finals-outfit-chinals-assets.pages.dev/';
process.env.VITE_SCENES_BASE = 'https://1d367244.the-finals-outfit-assets.pages.dev/';
const { createServer } = await import(pathToFileURL(path.join(root, 'node_modules/vite/dist/node/index.js')).href);
// Vite's own static server would transform requests for .json under /models/; send those files as they are.
const rawModelJson = { name: 'raw-model-json', configureServer(server) {
  server.middlewares.use(async (req, res, next) => {
    const [pathname, query = ''] = (req.url ?? '').split('?');
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !pathname.startsWith('/models/') || !pathname.endsWith('.json') || /(^|&)import(=|&|$)/.test(query)) return next();
    let body;
    try {
      const file = path.resolve(publicDir, `.${decodeURIComponent(pathname)}`);
      if (!file.startsWith(publicDir + path.sep)) return next();
      body = await readFile(file);
    } catch { return next(); }
    res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-cache'); res.setHeader('Content-Length', body.length);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
} };
const server = await createServer({ root, configFile: path.join(root, 'vite.config.ts'), publicDir, plugins: [rawModelJson],
  server: { host: '127.0.0.1', port, strictPort: true, fs: { allow: [root, publicDir] }, watch: { ignored: ['**/public/**', '**/scripts/generated/**', '**/_docs/**'] } } });
await server.listen();
const head = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
console.log(`v22 review build ${head}: open http://127.0.0.1:${port}/?reconstructed=1   (Ctrl+C stops it)`);
