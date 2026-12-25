// The agent's run of functional-review.md, steps 1 to 7, in a real browser on the review server (serve-review.mjs).
//   node browser-check.mjs OUT_DIR [PORT]     from the repo root, with the server already running
//   BUILD=DIR node browser-check.mjs OUT_DIR   the production build instead, at the site's own address: DIR/dist is the site,
//       DIR/control and LEAF=DIR the two packages v22 uploads, under made-up host names; every other file comes from the live
//       hosts. Nothing is sent to the site: the browser answers those requests itself. This also runs the two parts that
//       compare with today's live site: outfits saved there and opened here, and the badge picture.
// The browser says it is a person's, so the welcome page, the tips and the idle play as for a visitor; the usage counter
// is blocked, so no visit is counted.
// It clicks what a visitor clicks, writes a full-size picture of every state for a person or an agent to look at, and
// records what can be read: errors, failed requests, what is worn, and the notices. A picture is never judged here.
// The export's download is caught inside the page, so no file is saved. ONLY=1,3 runs some steps; STOP=FILE ends the run
// as soon as that file exists (a game was opened). SOFT=1 draws on the processor at a quarter size, to try the script.
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const [out, port = '5186'] = process.argv.slice(2);
if (!out) throw new Error('usage: browser-check.mjs OUT_DIR [PORT]');
fs.mkdirSync(out, { recursive: true });
const BUILD = process.env.BUILD, LEAF = process.env.LEAF;
const SITE = BUILD ? 'https://chronohaxx.github.io/the-finals-outfit/' : `http://127.0.0.1:${port}/`, HOME = BUILD ? SITE : `${SITE}?reconstructed=1`, SOFT = process.env.SOFT === '1', LOAD = SOFT ? 600_000 : 240_000;
const OLD = `${HOME}#/?o=2.12gh.36o.52hb.62hf.82ha.a2hc.b2hd.c2he.h0.l1m&ar=l&lt=studio`;
const only = process.env.ONLY?.split(','), report = [], started = Date.now();
const browser = await chromium.launch({ channel: 'msedge', headless: true,
  args: SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-compositing'] : [] });
setInterval(() => { if (process.env.STOP && fs.existsSync(process.env.STOP)) { console.log('STOPPED: a game opened'); save(); browser.close().finally(() => process.exit(3)); } }, 1000).unref();
const save = () => fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify({ site: SITE, seconds: Math.round((Date.now() - started) / 1000), steps: report }, null, 1) + '\n');

let page, log, live = false; // live: show today's site instead of the build
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg',
  webp: 'image/webp', txt: 'text/plain; charset=utf-8', glb: 'model/gltf-binary', webmanifest: 'application/manifest+json', woff2: 'font/woff2' };
async function serveBuild(context) {
  const files = (dir, prefix, fallback) => route => {
    const rel = decodeURIComponent(new URL(route.request().url()).pathname.slice(prefix.length)) || 'index.html', file = path.join(dir, rel);
    const found = !path.relative(dir, file).startsWith('..') && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!found && !fallback) return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: 'not found' });
    const at = found ? file : path.join(dir, fallback);
    return route.fulfill({ status: found ? 200 : 404, headers: { 'access-control-allow-origin': '*', 'content-type': TYPES[at.split('.').pop()] ?? 'application/octet-stream' }, body: fs.readFileSync(at) });
  };
  const site = files(path.join(BUILD, 'dist'), '/the-finals-outfit/', '404.html');
  await context.route(url => url.href.startsWith(SITE), route => live ? route.continue() : site(route));
  await context.route('https://control.v22-check.invalid/**', files(path.join(BUILD, 'control'), '/'));
  await context.route('https://leaf.v22-check.invalid/**', files(LEAF, '/'));
}
/** A visitor's fresh browser: empty storage. */
async function visitor(options = {}) {
  await page?.context().close();
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: SOFT ? 0.25 : 1, ...options });
  await context.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  await context.route('https://usage-counter.chronohaxx.workers.dev/**', route => route.abort());
  if (BUILD) await serveBuild(context);
  page = await context.newPage(); log = { errors: [], http: [] };
  page.on('console', m => { if (m.type() === 'error') log.errors.push(m.text().split('\n')[0].slice(0, 220)); });
  page.on('pageerror', e => log.errors.push(String(e).split('\n')[0]));
  page.on('response', r => { if (r.status() >= 400) log.http.push(`${r.status()} ${r.url().slice(0, 200)}`); });
  page.on('requestfailed', r => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '') && !r.url().includes('usage-counter')) log.http.push(`${r.failure()?.errorText} ${r.url().slice(0, 200)}`); });
}
/** Waits until the character on screen is the whole outfit, twice in a row. */
async function settled() {
  for (let calm = 0; calm < 2;) { await page.waitForFunction(() => window.__rigIdle === true, undefined, { timeout: LOAD }); await page.waitForTimeout(700); calm = await page.evaluate(() => window.__rigIdle) ? calm + 1 : 0; }
  await page.waitForTimeout(SOFT ? 0 : 1200); // the picture sharpens over a few frames
}
async function open(url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: LOAD });
  const enter = page.getByRole('button', { name: /enter builder|view shared outfit/i }).first();
  await enter.waitFor({ timeout: 20_000 }).then(() => enter.click(), () => {});
  await settled();
}
const slot = name => page.getByRole('navigation', { name: 'Cosmetic slots' }).getByRole('button', { name: new RegExp(`^${name}\\b`, 'i') }).click();
/** Opens a category, searches, and wears the match (the nth). Returns the names the search found. */
async function wear(category, query, nth = 0) {
  await slot(category);
  await page.getByRole('searchbox', { name: `Search ${category}` }).fill(query);
  const tiles = page.getByLabel('Cosmetic results').getByRole('button').filter({ hasNotText: 'Clear filters' });
  await tiles.first().waitFor({ timeout: 10_000 });
  const found = await tiles.evaluateAll(all => all.map(b => b.title));
  await tiles.nth(nth).click(); await page.waitForTimeout(300); await settled();
  if (await tiles.nth(nth).getAttribute('aria-pressed') !== 'true') throw new Error(`${query}: the item is not worn after the click`);
  return found;
}
const viewer = () => page.locator('[data-viewer]').first();
/** Turns the view as a mouse drag does: OrbitControls turns once round per viewer height. */
async function turn(degrees) {
  const box = await viewer().boundingBox(), x = box.x + box.width / 2, y = box.y + box.height * 0.45, dx = -degrees / 360 * box.height;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y, { steps: 12 }); await page.mouse.up();
  await page.mouse.move(box.x + 4, box.y + box.height - 4); await page.waitForTimeout(SOFT ? 0 : 1500);
}
const zoom = async clicks => { const box = await viewer().boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.35); for (let i = 0; i < Math.abs(clicks); i++) { await page.mouse.wheel(0, clicks > 0 ? -100 : 100); await page.waitForTimeout(80); } await page.waitForTimeout(SOFT ? 0 : 1200); };
const shot = async (name, whole = false) => { await (whole ? page : viewer()).screenshot({ path: path.join(out, `${name}.png`), timeout: 120_000 }); };
const notices = () => page.evaluate(() => [...document.querySelectorAll('[role=status],[role=alert]')].filter(e => e.offsetParent && e.textContent.trim()).map(e => `${e.getAttribute('role')}: ${e.textContent.trim().slice(0, 240)}`));
const radio = (group, name) => page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: new RegExp(`^${name}$`, 'i') });
/** Picks a class, then moves the mouse off it: its hint would cover the saved-outfits button. */
const wearClass = async name => { await radio('Archetype', name).click(); const box = await viewer().boundingBox(); await page.mouse.move(box.x + 4, box.y + box.height - 4); await page.waitForTimeout(500); await settled(); };

async function step(id, title, run) {
  if (only && !only.includes(id)) return;
  const row = { step: id, title, at: new Date().toISOString() }; report.push(row);
  if (log) { log.errors.length = 0; log.http.length = 0; }
  try { Object.assign(row, await run()); row.notices = await notices(); row.ran = true; }
  catch (error) { row.ran = false; row.failed = String(error).split('\n')[0]; await shot(`${id}-failed`, true).catch(() => {}); }
  row.errors = [...new Set(log.errors)]; row.http = [...new Set(log.http)]; save();
  console.log(JSON.stringify(row));
}
const need = async () => { if (!page) { await visitor(); await open(HOME); } }; // a later step on its own

await step('1', 'Start', async () => { await visitor(); await open(HOME); await shot('1-start', true); return { arButton: await page.locator('[data-feature="ar-view"]').count() }; });
await step('2', 'New back item', async () => { await need(); const found = await wear('Upper Back', 'Wicked Echoes'); await turn(180); await shot('2-katanas-back'); await turn(45); await shot('2-katanas-side'); await turn(135); return { found }; });
await step('3', 'Chest pin on a top', async () => {
  await need(); const shirt = await wear('Upper Body', 'Quarter-Zip Shirt'), pin = await wear('Upper Back', 'Bronze Sporty Spirit');
  await zoom(5); await shot('3-pin-front'); await turn(-40); await shot('3-pin-side'); await turn(40);
  await page.locator('[data-feature="emotes"]').first().click(); const emotes = page.getByRole('dialog', { name: 'Emotes' });
  const first = emotes.locator('button:has(img)').nth(3), emote = (await first.textContent())?.trim(); await first.click();
  await page.keyboard.press('Escape'); await page.waitForTimeout(SOFT ? 0 : 2500); for (const n of [1, 2, 3]) { await shot(`3-pin-emote-${n}`); await page.waitForTimeout(900); }
  await page.getByRole('button', { name: 'Animate' }).click(); await page.waitForTimeout(800); return { shirt, pin, emote };
});
await step('4', 'Pin and hologram on jackets', async () => {
  await need(); const puffer = await wear('Upper Body', 'ISEUL-T ELEVATE'); await shot('4-puffer-pin-front'); await turn(-35); await shot('4-puffer-pin-side'); await turn(35);
  const jacket = await wear('Upper Body', 'Crop Rotation Top'); await zoom(-3); await turn(35); await shot('4-hologram-right'); await turn(-70); await shot('4-hologram-left'); await turn(35); return { puffer, jacket };
});
await step('5', 'Heavy and the scene', async () => {
  await need(); await zoom(-5); const back = await wear('Upper Back', 'Wicked Echoes');
  await wearClass('Heavy'); await shot('5-heavy-front'); await turn(180); await shot('5-heavy-back'); await turn(180);
  await page.getByRole('button', { name: /^Lighting/ }).first().click(); await radio('Scenes', 'Season 12 menu').click(); await settled(); await page.waitForTimeout(1500); await shot('5-heavy-scene', true);
  await wearClass('Medium'); await shot('5-medium-scene', true);
  await page.getByRole('button', { name: /^Lighting/ }).first().click(); // picking a class closed it
  await page.getByRole('radiogroup', { name: 'Backdrop presets' }).getByRole('radio').first().click(); await page.waitForTimeout(800); await shot('5-medium-after'); await page.keyboard.press('Escape'); return { back };
});
await step('6', 'An old link', async () => {
  await visitor(); await open(OLD); await shot('6-old-link', true);
  return { worn: await page.locator('nav[aria-label="Cosmetic slots"] button[title^="Wearing"]').evaluateAll(all => all.map(b => b.title.slice(8))), light: await radio('Archetype', 'Light').getAttribute('aria-checked') };
});
await step('7', 'Outfits in a file', async () => {
  await visitor(); await open(HOME); await wear('Upper Body', 'Quarter-Zip Shirt');
  const list = page.getByRole('button', { name: /^Saved outfits/ }), dialog = page.getByRole('dialog', { name: 'Saved outfits' }), panel = page.getByRole('region', { name: 'Import' });
  const catchFile = () => page.evaluate(() => { const click = HTMLAnchorElement.prototype.click; // catch the file instead of downloading it
    HTMLAnchorElement.prototype.click = function () { if (!this.download) return click.call(this); window.__file = { name: this.download, text: fetch(this.href).then(r => r.text()) }; }; });
  const exported = async () => { await page.evaluate(() => { delete window.__file; }); await dialog.getByRole('button', { name: 'Export outfits' }).click(); await page.waitForFunction(() => window.__file, undefined, { timeout: 15_000 });
    return page.evaluate(async () => ({ name: window.__file.name, text: await window.__file.text })); };
  const pick = async file => { await dialog.locator('input[type=file]').setInputFiles({ name: file.name, mimeType: 'application/json', buffer: Buffer.from(file.text) }); await panel.waitFor({ timeout: 15_000 }); return panel.innerText(); };
  const names = () => dialog.getByRole('button', { name: /^Rename / }).evaluateAll(all => all.map(b => b.getAttribute('aria-label').slice(7)).sort());
  const press = async () => { await panel.getByRole('button', { name: 'Import', exact: true }).click(); await panel.waitFor({ state: 'detached' }); await page.waitForTimeout(500); };
  const expect = async (want, when) => { const now = await names(); if (JSON.stringify(now) !== JSON.stringify([...want].sort())) throw new Error(`${when}: ${now}, not ${want}`); };
  await catchFile(); await list.click(); await dialog.waitFor(); await shot('7-list', true);
  // An older file never takes back a new name.
  const old = await exported(), first = (await names())[0];
  await dialog.getByRole('button', { name: /^Rename/ }).first().click(); const box = page.getByLabel('Outfit name'); await box.fill('Renamed after export'); await box.press('Enter'); await page.waitForTimeout(500);
  const says = await pick(old); await shot('7-import-preview', true); if (await panel.getByRole('button', { name: 'Import', exact: true }).count()) await press(); else await panel.getByRole('button', { name: 'Close' }).click();
  await expect(['Renamed after export'], 'after importing the older file');
  // A backup brings a deleted outfit back only when ticked; Undo takes it out again; the same file offers it again.
  await dialog.getByRole('button', { name: 'Duplicate Renamed after export' }).click(); await page.waitForTimeout(800); if (!await dialog.isVisible()) await list.click(); await dialog.waitFor();
  const both = await names(), copy = both.find(n => n !== 'Renamed after export'), backup = await exported();
  await dialog.getByRole('button', { name: `Delete ${copy}`, exact: true }).click(); await page.waitForTimeout(500); if (!await dialog.isVisible()) await list.click(); await expect(['Renamed after export'], 'after deleting');
  const offer = await pick(backup), tick = panel.getByRole('checkbox'); if (await tick.isChecked()) throw new Error('ticked by itself'); await shot('7-offer', true);
  if (await panel.getByRole('button', { name: 'Import', exact: true }).count()) throw new Error('something to import without the tick');
  await tick.check(); const ticked = await panel.innerText(); await shot('7-ticked', true); await press(); await expect(both, 'after bringing it back'); await shot('7-back', true);
  await dialog.getByRole('button', { name: 'Undo import' }).click(); await page.waitForTimeout(600); await expect(['Renamed after export'], 'after Undo import'); await shot('7-undone', true);
  await pick(backup); if (await panel.getByRole('checkbox').isChecked()) throw new Error('ticked by itself after the Undo'); await panel.getByRole('checkbox').check(); await press(); await expect(both, 'brought back again');
  await page.reload({ waitUntil: 'domcontentloaded' }); await settled(); await list.click(); await dialog.waitFor(); await expect(both, 'after a reload'); await shot('7-after-reload', true);
  return { file: { name: old.name, bytes: old.text.length }, first, says, offer, ticked, both };
});
if (BUILD) {
  /** Everything the site keeps in this browser. */
  const stored = () => page.evaluate(async () => { const all = { local: { ...localStorage }, databases: {} };
    for (const { name } of await indexedDB.databases()) { const db = await new Promise((ok, no) => { const q = indexedDB.open(name); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
      all.databases[name] = {}; for (const store of db.objectStoreNames) all.databases[name][store] = await new Promise((ok, no) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); db.close(); }
    return all; });
  const list = () => page.getByRole('button', { name: /^Saved outfits/ }), dialog = () => page.getByRole('dialog', { name: 'Saved outfits' });
  const names = async () => { await list().click(); await dialog().waitFor(); const found = await dialog().getByRole('button', { name: /^Rename / }).evaluateAll(all => all.map(b => b.getAttribute('aria-label').slice(7))); await page.keyboard.press('Escape'); return found.sort(); };
  const rename = async name => { await list().click(); await dialog().waitFor(); await dialog().getByRole('button', { name: /^Rename / }).first().click(); const box = page.getByLabel('Outfit name'); await box.fill(name); await box.press('Enter'); await page.waitForTimeout(400); };
  await step('saved', 'Outfits saved on the live site, opened in v22, and back', async () => {
    live = true; await visitor(); await open(SITE); await wear('Upper Body', 'Quarter-Zip Shirt'); await rename('Made before v22 A');
    await dialog().getByRole('button', { name: /^Duplicate / }).first().click(); await page.waitForTimeout(600); await page.keyboard.press('Escape'); await settled();
    await rename('Made before v22 B'); await page.keyboard.press('Escape'); await wear('Upper Body', 'Crop Rotation Top'); await wearClass('Heavy');
    const before = await names(); fs.writeFileSync(path.join(out, 'stored-1-live.json'), JSON.stringify(await stored(), null, 1)); await shot('s-1-live', true);
    live = false; await open(SITE); const after = await names(); fs.writeFileSync(path.join(out, 'stored-2-v22.json'), JSON.stringify(await stored(), null, 1)); await shot('s-2-v22', true);
    const worn = await page.locator('nav[aria-label="Cosmetic slots"] button[title^="Wearing"]').evaluateAll(all => all.map(b => b.title.slice(8))), heavy = await radio('Archetype', 'Heavy').getAttribute('aria-checked');
    await rename('Renamed in v22'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    live = true; await open(SITE); const back = await names(); await shot('s-3-live-again', true); live = false;
    if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error(`outfits differ: ${before} / ${after}`);
    return { before, after, worn, heavy, backOnLive: back };
  });
  await step('badge', 'The badge: live beside v22', async () => {
    for (const [name, on] of [['live', true], ['v22', false]]) { live = on; await visitor({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: SOFT ? 0.25 : 2 }); await open(process.env.BADGE_LINK); await page.waitForTimeout(1500); await shot(`b-${name}`); }
    live = false; return { link: process.env.BADGE_LINK };
  });
}
// Not on the list for the PC, but quick here: a phone's screen, upright and on its side, in and out of full screen.
await step('phone', 'A phone screen', async () => {
  await visitor({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: SOFT ? 0.5 : 2 }); await open(HOME); await shot('p-upright', true);
  await page.locator('[data-feature="full-screen"]').first().tap(); await page.waitForTimeout(1200); await shot('p-full-screen', true);
  await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(1200); await shot('p-full-screen-side', true);
  await page.locator('[data-feature="full-screen"]').first().tap(); await page.waitForTimeout(800); await shot('p-side', true);
  await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(800); await shot('p-smallest', true);
  return { sideways: await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), arButton: await page.locator('[data-feature="ar-view"]').count() };
});
await browser.close(); save();
const bad = report.filter(r => !r.ran); console.log(`${report.length - bad.length} of ${report.length} steps ran in ${Math.round((Date.now() - started) / 1000)} s; now look at every picture in ${out}`);
process.exitCode = bad.length ? 1 : 0;
