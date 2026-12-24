import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ALWAYS_LOADED, REPO_ROOT, SITE_URL, checkSiteHealth, healthSummary, readDeployConfig, sampleAssets, workflowBases,
  workflowEnv } from './site-health.mjs';
import { joinBase, modelBase } from '../../src/lib/asset-routing.mjs';

const host = label => `https://${label}.the-finals-outfit-assets.pages.dev/`;
// Chinals clips live in their own Pages project, so their host differs from the others by more than the deployment.
const CHINALS = 'https://chin.the-finals-outfit-chinals-assets.pages.dev/';
const WORKFLOW = `
jobs:
  build:
    env:
      ASSETS_BASE: ${host('icons')}
      MODELS_BASE: ${host('models')}
      RECONSTRUCTION_BASE: ${host('control')}  # comment
      SHARE_PREVIEW_BASE: https://share.example.workers.dev
      ANIMATIONS_BASE: '${host('anim')}'
      CHINALS_ANIMATIONS_BASE: ${CHINALS}
      SCENES_BASE: ${host('scenes')}
      RECONSTRUCTION_ROUTES_FILE: routes.json
    steps:
      - env:
          VITE_BASE: /\${{ github.event.repository.name }}/
          VITE_ASSETS_BASE: \${{ env.ASSETS_BASE }}
          VITE_SCENES_BASE: \${{ env.SCENES_BASE }}
`;
// leaf2 serves nothing the catalogue names, so its probe falls back to the deployment manifest.
const ROUTES = { formatVersion: 1, hosts: [{ baseUrl: host('leaf'), prefixes: ['models/reconstructed-family-a-v1/'] },
  { baseUrl: host('leaf2'), prefixes: ['models/reconstructed-unused-v1/'] }] };
const ITEMS = [
  { id: 'a', imageUrl: 'items/hair/a.webp', model: { gltfPath: 'models/hair/a.glb', material: { albedo: 'models/hair/a.albedo.webp' } } },
  { id: 'b', imageUrl: 'items/top/b.webp', decal: { layers: [{ colorPath: 'models/reconstructed-family-a-v1/b_c.png' }] } },
];
const config = (workflow = WORKFLOW, routes = ROUTES) => readDeployConfig({ workflow, readFile: () => JSON.stringify(routes) });

const ALL = [host('icons'), host('models'), host('control'), host('leaf'), host('leaf2'), host('anim'),
  'https://share.example.workers.dev', CHINALS, host('scenes')];

// A fake live site and asset hosts; `change` edits a response by URL substring.
function site({ bundle, change = {} } = {}) {
  const calls = [];
  bundle ??= `const hosts = ${JSON.stringify(ALL)};`;
  const fetcher = async (url, options) => {
    url = String(url);
    calls.push({ url, method: options.method });
    let body = '', status = 200;
    let headers = { 'content-type': 'application/json' };
    if (url === SITE_URL) {
      headers = { 'content-type': 'text/html; charset=utf-8' };
      body = '<script type="module" crossorigin src="/the-finals-outfit/assets/index-x.js"></script>' +
        '<link rel="stylesheet" crossorigin href="/the-finals-outfit/assets/index-x.css">' +
        '<link rel="preload" href="/the-finals-outfit/assets/items-x.json" as="fetch" crossorigin="">';
    } else if (url.endsWith('index-x.js')) { headers = { 'content-type': 'text/javascript' }; body = bundle; }
    else if (url.endsWith('index-x.css')) headers = { 'content-type': 'text/css' };
    else if (url.endsWith('items-x.json')) body = '[]';
    else {
      const type = { glb: 'model/gltf-binary', webp: 'image/webp', png: 'image/png', json: 'application/json' }[url.split('.').pop()];
      headers = { 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=31536000, immutable',
        server: 'cloudflare', 'cf-ray': 'test-LHR' };
      if (url === `${host('anim')}manifest.json`) body = JSON.stringify({ formatVersion: 1, defaultIdle: 'idle', base: 'set-1/',
        props: 'props-1/props.json', clips: [{ id: 'emote', file: 'emote.json' }, { id: 'idle', file: 'idle.json' }] });
      if (url.endsWith('props.json')) body = JSON.stringify({ formatVersion: 1, actors: { Prop: { file: 'Prop.glb' } } });
    }
    for (const [match, edit] of Object.entries(change)) if (url.includes(match)) ({ status = status, headers = headers, body = body } = edit(headers));
    return new Response(options.method === 'HEAD' ? null : body, { status, headers });
  };
  return { calls, fetcher };
}
// The hosts of the live release (as config has them) and of the one before it, whose control host nothing live names.
const OLD = host('old-control');
const releases = (cfg = config()) => {
  const hosts = cfg.assetHosts.map(({ name, base }) => ({ url: base, role: name, files: base === host('scenes') ? ['plate.webp'] : ['manifest.json', 'models/x.glb'] }));
  return { formatVersion: 1, live: { release: 'v2', hosts }, rollback: { release: 'v1', hosts: [...hosts.filter(h => h.url !== host('control')),
    { url: OLD, role: 'RECONSTRUCTION_BASE', files: ['manifest.json', 'models/old.glb'] }] } };
};
const check = (fake, cfg = config(), list = releases(cfg)) => checkSiteHealth({ config: cfg, items: ITEMS, releases: list, fetcher: fake.fetcher });

test('reads the hosts from the deploy workflow and the routes file', () => {
  const cfg = config();
  assert.deepEqual(cfg.hosts.map(h => h.base), [host('icons'), host('models'), host('control'), host('leaf'), host('leaf2')]);
  assert.equal(cfg.animationsBase, host('anim'));
  assert.equal(cfg.sharePreviewBase, 'https://share.example.workers.dev');
  assert.equal(workflowEnv(WORKFLOW, 'PREVIEW_REF'), '');
  assert.throws(() => workflowEnv(`${WORKFLOW}      ASSETS_BASE: ${host('other')}\n`, 'ASSETS_BASE'), /different values/);
  assert.throws(() => workflowEnv('      ASSETS_BASE: ${{ vars.ASSETS }}\n', 'ASSETS_BASE'), /expression/);
  assert.throws(() => config(WORKFLOW.replace(host('icons'), 'http://insecure.example/')), /plain https URL/);
});

test('every *_BASE line is an expected host, including lines added later, with no edit to the check', async () => {
  // The live check failed from 15 Nov 2026: the app named the Chinals clip host (then the scenes host), which the
  // check did not read, because it read five named base lines only.
  assert.deepEqual(Object.keys(workflowBases(WORKFLOW)), ['ASSETS_BASE', 'MODELS_BASE', 'RECONSTRUCTION_BASE',
    'SHARE_PREVIEW_BASE', 'ANIMATIONS_BASE', 'CHINALS_ANIMATIONS_BASE', 'SCENES_BASE'], 'VITE_* copies are skipped');
  const cfg = config();
  assert.deepEqual(cfg.namedOnly, [{ name: 'SHARE_PREVIEW_BASE', base: 'https://share.example.workers.dev/' },
    { name: 'CHINALS_ANIMATIONS_BASE', base: CHINALS }, { name: 'SCENES_BASE', base: host('scenes') }]);
  for (const base of [CHINALS, host('scenes')]) {
    assert(cfg.expectedHostnames.includes(new URL(base).hostname));
    assert(cfg.bundleStrings.includes(base));
  }
  const report = await check(site());
  assert.deepEqual(report.namedOnly.map(line => line.name), ['SHARE_PREVIEW_BASE'], 'the clip and scene hosts are probed through the host list');
  assert.match(healthSummary(report), /not probed: `SHARE_PREVIEW_BASE` \(`share`\)\./);

  // A base line nobody has written yet: expected once deploy.yml has it, required in the bundle, foreign without it.
  const future = config(WORKFLOW.replace('      RECONSTRUCTION_ROUTES_FILE', `      FUTURE_BASE: ${host('future')}\n      RECONSTRUCTION_ROUTES_FILE`));
  const withFuture = `const hosts = ${JSON.stringify([...ALL, host('future')])};`;
  await check(site({ bundle: withFuture }), future);
  await assert.rejects(check(site(), future), /not built with main's deploy.yml hosts \(missing .*future/);
  await assert.rejects(check(site({ bundle: withFuture })), /names asset hosts deploy.yml does not: future\./);

  // Any base line, known or new, must still be a literal plain https URL.
  assert.throws(() => config(`${WORKFLOW}      FUTURE_BASE: \${{ vars.FUTURE }}\n`), /FUTURE_BASE is an expression/);
  assert.throws(() => config(WORKFLOW.replace(host('scenes'), 'http://scenes.example/')), /SCENES_BASE must be a plain https URL/);
});

test('the real deploy.yml and routes file parse, and every host gets a file the app requests', () => {
  const cfg = readDeployConfig();
  const workflow = readFileSync(resolve(REPO_ROOT, '.github/workflows/deploy.yml'), 'utf8');
  for (const [name, value] of Object.entries(workflowBases(workflow))) {
    assert(cfg.bundleStrings.includes(value), `${name} is not required in the live bundle`);
    assert(cfg.expectedHostnames.includes(new URL(value).hostname), `${name}'s host is not expected`);
  }
  const items = JSON.parse(readFileSync(resolve(REPO_ROOT, 'src/data/items.json'), 'utf8'));
  assert(cfg.hosts.length >= 2 && cfg.hosts.every(h => h.base.startsWith('https://') && h.base.endsWith('/')));
  for (const sample of sampleAssets(items, cfg)) {
    // A new routed shard can hold only files the app reaches through the assembly index, never named in items.json.
    // The live check then probes that deployment's manifest.json. The other hosts must always have a real file.
    if (!sample.fromCatalogue) {
      assert.match(sample.role, /^reconstruction shard \(/, `the ${sample.role} host has no file in items.json to probe`);
      continue;
    }
    const routed = sample.path.startsWith('models/') ? joinBase(modelBase(sample.path, cfg.bases), '') : cfg.bases.assetsBase;
    assert.equal(routed, sample.base, `${sample.path} is not served by the ${sample.role} host`);
  }
});

test('the always-loaded samples are still what the app loads first', () => {
  const viewer = readFileSync(resolve(REPO_ROOT, 'src/components/CharacterViewer.tsx'), 'utf8');
  // The outfit pass (moved out of the viewer, 11 Nov 2026) reads the assembly index on every pass.
  const pass = readFileSync(resolve(REPO_ROOT, 'src/rig/OutfitPass.ts'), 'utf8');
  const assembly = readFileSync(resolve(REPO_ROOT, 'src/rig/SourceAssembly.ts'), 'utf8');
  assert(viewer.includes(`modelUrl("${ALWAYS_LOADED[0]}")`));
  assert(pass.includes('modelUrl("models/reconstructed-assemblies-v1")'));
  assert(assembly.includes('${baseUrl}/supported-items.json') && ALWAYS_LOADED[1].endsWith('/supported-items.json'));
});

test('a routed shard that items.json never names falls back to its manifest; other hosts do not', () => {
  const cfg = config();
  const leaf2 = sampleAssets(ITEMS, cfg).find(s => s.base === host('leaf2'));
  assert.deepEqual([leaf2.path, leaf2.fromCatalogue, /^reconstruction shard \(/.test(leaf2.role)], ['manifest.json', false, true]);
  const noIcons = sampleAssets([], cfg).find(s => s.role === 'icons');
  assert.deepEqual([noIcons.path, noIcons.fromCatalogue], ['manifest.json', false]);
  assert.doesNotMatch(noIcons.role, /^reconstruction shard \(/);
});

test('a healthy site passes with one HEAD per host and no large downloads', async () => {
  const fake = site();
  const report = await check(fake);
  assert.deepEqual(report.hosts.map(h => h.path), ['items/hair/a.webp', 'models/hair/a.glb', ALWAYS_LOADED[0],
    'models/reconstructed-family-a-v1/b_c.png', 'manifest.json']);
  assert.deepEqual(report.hosts.map(h => h.fromCatalogue), [true, true, true, true, false]);
  assert.deepEqual(report.animation, { clips: 2, idle: 'idle', props: 1 });
  const gets = fake.calls.filter(c => c.method === 'GET').map(c => c.url);
  assert.deepEqual(gets, [SITE_URL, 'https://chronohaxx.github.io/the-finals-outfit/assets/index-x.js',
    `${host('anim')}manifest.json`, `${host('anim')}props-1/props.json`]);
  assert(fake.calls.some(c => c.method === 'HEAD' && c.url === `${host('anim')}set-1/idle.json`));
  assert(fake.calls.some(c => c.method === 'HEAD' && c.url === `${host('anim')}props-1/Prop.glb`));
});

test('every host of the live release and its rollback is asked for its manifest and one file, headers only', async () => {
  const fake = site(), report = await check(fake), asked = fake.calls.filter(c => c.method === 'HEAD').map(c => c.url);
  for (const base of [...ALL.filter(h => !h.includes('share.')), OLD]) {
    if (base !== host('scenes')) assert(asked.includes(`${base}manifest.json`), base);
    assert(asked.some(url => url.startsWith(base) && !url.endsWith('manifest.json')), base);
  }
  assert.equal(report.listed.length, 9);
  assert.match(healthSummary(report), /All 9 hosts of the live release \(v2\) and its rollback \(v1\) respond/);
});

test('a missing host fails the check and says which release loses it', async () => {
  const gone = label => site({ change: { [`${label}.the-finals-outfit`]: () => ({ status: 404, headers: { 'content-type': 'text/html' } }) } });
  await assert.rejects(check(gone('old-control')), /host of the rollback release v1 \(RECONSTRUCTION_BASE\): HEAD https:\/\/old-control\..*manifest\.json returned HTTP 404/);
  await assert.rejects(check(gone('chin')), /host of the live release v2 \(CHINALS_ANIMATIONS_BASE\) and the rollback release v1/);
  // A host that is up but lost the file.
  await assert.rejects(check(site({ change: { 'models/old.glb': () => ({ status: 404 }) } })), /rollback release v1 .*models\/old\.glb returned HTTP 404/);
});

test('fails when the host list and deploy.yml disagree, either way', async () => {
  const short = releases(); short.live.hosts = short.live.hosts.filter(h => h.url !== host('leaf2'));
  await assert.rejects(check(site(), config(), short), /release-hosts\.json does not match deploy\.yml/);
  const stale = releases(); stale.live.hosts.push({ url: OLD, role: 'reconstruction routes', files: ['manifest.json'] });
  await assert.rejects(check(site(), config(), stale), /release-hosts\.json does not match deploy\.yml/);
});

test('a control host that takes files back through a route is still one host', () => {
  const cfg = config(WORKFLOW, { formatVersion: 1, hosts: [...ROUTES.hosts, { baseUrl: host('control'), prefixes: ['models/reconstructed-family-a-v1/gone.bin'] }] });
  assert.equal(cfg.hosts.filter(h => h.base === host('control')).length, 1);
  assert.deepEqual(cfg.assetHosts.filter(h => h.base === host('control')).map(h => h.name), ['RECONSTRUCTION_BASE']);
});

test('fails when the live app was not built from main\'s deploy.yml', async () => {
  await assert.rejects(check(site({ bundle: `"${host('icons')}"` })), /not built with main's deploy.yml hosts.*leaf/s);
  const old = `${JSON.stringify(ALL)};"https://old.netlify.app/v4/";"${host('stale')}"`;
  await assert.rejects(check(site({ bundle: old })), /names asset hosts deploy.yml does not: old\.netlify\.app, stale\./);
});

test('fails on a missing file, an HTML fallback, missing CORS or short caching', async () => {
  await assert.rejects(check(site({ change: { 'a.glb': () => ({ status: 404, headers: { 'content-type': 'text/html' } }) } })),
    /models: HEAD .*a\.glb returned HTTP 404/);
  await assert.rejects(check(site({ change: { 'b_c.png': h => ({ headers: { ...h, 'content-type': 'text/html' } }) } })),
    /returned an HTML page/);
  await assert.rejects(check(site({ change: { 'a.webp': h => ({ headers: { ...h, 'access-control-allow-origin': '' } }) } })),
    /CORS/);
  await assert.rejects(check(site({ change: { 'control.the': h => ({ headers: { ...h, 'cache-control': 'max-age=60' } }) } })),
    /cached for 60 s/);
  await assert.rejects(check(site({ change: { 'items-x.json': () => ({ status: 404 }) } })), /catalogue file.*HTTP 404/);
});

test('fails when the animation host publishes no clips, which hides the animation controls', async () => {
  const empty = site({ change: { 'anim.the-finals-outfit-assets.pages.dev/manifest.json':
    h => ({ headers: h, body: JSON.stringify({ formatVersion: 1, clips: [] }) }) } });
  await assert.rejects(check(empty), /lists no clips/);
  const noAnimations = config(WORKFLOW.replace(/      ANIMATIONS_BASE.*\n/, ''));
  const report = await check(site({ bundle: JSON.stringify(ALL.filter(h => !h.includes('anim'))) }), noAnimations);
  assert.equal(report.animation, null);
});
