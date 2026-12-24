import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createImmersiveController, homeScreenTipDue, wantsHomeScreenTip, type FullscreenDocument } from '../src/lib/immersive-mode';
import { HINTS_KEY, readHintDismissed, writeHintDismissed } from '../src/lib/hints';
import { NUDGES } from '../src/data/feature-guide';

// A document stand-in: a real EventTarget, a fullscreen element that changes only when a "browser" says so, and
// requests the test settles by hand (they resolve later, as in browsers).
function fakeDocument({ supported = true, prefixed = false } = {}) {
  const events = new EventTarget();
  const root = {} as Element;
  const calls: string[] = [];
  let element: Element | null = null;
  const pending: { resolve: () => void; reject: (error: Error) => void }[] = [];
  const browser = {
    /** The browser enters or leaves fullscreen and fires the change event. */
    set(next: Element | null) { element = next; events.dispatchEvent(new Event(prefixed ? 'webkitfullscreenchange' : 'fullscreenchange')); },
    grant() { pending.shift()!.resolve(); browser.set(root); },
    refuse() { pending.shift()!.reject(new Error('refused')); },
    key(key: string, prevented = false) {
      const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
      if (prevented) event.preventDefault();
      events.dispatchEvent(event);
    },
  };
  const doc: FullscreenDocument = {
    get fullscreenElement() { return prefixed ? undefined : element; },
    get webkitFullscreenElement() { return prefixed ? element : undefined; },
    ...(prefixed ? { webkitFullscreenEnabled: supported } : { fullscreenEnabled: supported }),
    ...(prefixed
      ? { webkitExitFullscreen: () => { calls.push('exit'); queueMicrotask(() => browser.set(null)); } }
      : { exitFullscreen: async () => { calls.push('exit'); if (!element) throw new TypeError('not fullscreen'); queueMicrotask(() => browser.set(null)); } }),
    documentElement: prefixed
      ? { webkitRequestFullscreen: () => { calls.push('request'); pending.push({ resolve() {}, reject() {} }); } }
      : supported
        ? { requestFullscreen: () => { calls.push('request'); return new Promise<void>((resolve, reject) => pending.push({ resolve, reject })); } }
        : {},
    addEventListener: (type, listener) => events.addEventListener(type, listener),
    removeEventListener: (type, listener) => events.removeEventListener(type, listener),
  };
  return { doc, browser, calls, root };
}

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function mounted(doc: FullscreenDocument) {
  const controller = createImmersiveController(doc);
  const unsubscribe = controller.subscribe(() => {});
  return { controller, unsubscribe };
}

test('without the Fullscreen API (iPhone Safari) the layout alone goes immersive', () => {
  const { doc, calls } = fakeDocument({ supported: false });
  const { controller } = mounted(doc);
  controller.enter();
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: false });
  assert.deepEqual(calls, []);
  controller.exit();
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
});

test('with the API the whole document goes fullscreen, and the exit button leaves it', async () => {
  const { doc, browser, calls } = fakeDocument();
  const { controller } = mounted(doc);
  controller.toggle();
  assert.deepEqual(calls, ['request']);
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: false }, 'the layout does not wait for the browser');
  browser.grant();
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: true });
  controller.toggle();
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
  assert.deepEqual(calls, ['request', 'exit']);
  await settle();
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
});

test('leaving fullscreen through the browser (Esc, back gesture) restores the layout', () => {
  const { doc, browser, calls } = fakeDocument();
  const { controller } = mounted(doc);
  controller.enter();
  browser.grant();
  browser.set(null);
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
  assert.deepEqual(calls, ['request'], 'nothing left to exit');
});

test('a refused request keeps the CSS-only mode, and a later browser change is not mistaken for ours', async () => {
  const { doc, browser } = fakeDocument();
  const { controller } = mounted(doc);
  controller.enter();
  browser.refuse();
  await settle();
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: false });
  browser.set({} as Element); // some video goes fullscreen
  browser.set(null);
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: false });
});

test('Esc leaves the CSS-only mode unless something already handled it', () => {
  const { doc, browser } = fakeDocument({ supported: false });
  const { controller } = mounted(doc);
  controller.enter();
  browser.key('Escape', true); // e.g. the emote picker closing itself
  assert.equal(controller.getSnapshot().immersive, true);
  browser.key('Enter');
  assert.equal(controller.getSnapshot().immersive, true);
  browser.key('Escape');
  assert.equal(controller.getSnapshot().immersive, false);
});

test('exiting before the request lands undoes the fullscreen it brings', async () => {
  const { doc, browser, calls } = fakeDocument();
  const { controller } = mounted(doc);
  controller.enter();
  controller.exit();
  browser.grant(); // the browser goes fullscreen after the visitor already left
  assert.deepEqual(calls, ['request', 'exit']);
  await settle();
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
});

test('a fullscreen the page did not ask for is left alone', () => {
  const { doc, browser, calls } = fakeDocument();
  const { controller } = mounted(doc);
  browser.set({} as Element);
  controller.enter(); // already fullscreen: no second request
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: false });
  controller.exit();
  assert.deepEqual(calls, []);
});

test('WebKit-prefixed fullscreen (older Safari, iPadOS) works the same way', async () => {
  const { doc, browser, calls, root } = fakeDocument({ prefixed: true });
  const { controller } = mounted(doc);
  controller.enter();
  browser.set(root);
  assert.deepEqual(controller.getSnapshot(), { immersive: true, fullscreen: true });
  controller.exit();
  await settle();
  assert.deepEqual(calls, ['request', 'exit']);
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
});

test('the page unmounting leaves fullscreen and stops listening', async () => {
  const { doc, browser, calls } = fakeDocument();
  const { controller, unsubscribe } = mounted(doc);
  controller.enter();
  browser.grant();
  unsubscribe();
  assert.deepEqual(calls, ['request', 'exit']);
  await settle();
  assert.deepEqual(controller.getSnapshot(), { immersive: false, fullscreen: false });
  browser.key('Escape'); // no listener left: nothing throws or changes
});

test('listeners hear each change once, and only real changes', () => {
  const { doc, browser, root } = fakeDocument();
  const controller = createImmersiveController(doc);
  let heard = 0;
  controller.subscribe(() => heard++);
  controller.enter();
  controller.enter();
  browser.grant();
  browser.set(root); // Safari can fire both the prefixed and the standard change event
  assert.equal(heard, 2);
});

// (3 Dec 2026) The home-screen tip: only where full screen can be the layout alone and the address bar stays, which is an
// iPhone Safari tab. navigator.standalone is iOS Safari's own field (false in a tab, true from the home screen).
test('the home-screen tip shows only in an iPhone Safari tab', () => {
  const iphone = { fullscreenEnabled: undefined, webkitFullscreenEnabled: undefined };
  assert.equal(wantsHomeScreenTip(iphone, { standalone: false }, false), true, 'iPhone, Safari tab');
  assert.equal(wantsHomeScreenTip(iphone, { standalone: true }, true), false, 'iPhone, home-screen app');
  assert.equal(wantsHomeScreenTip(iphone, { standalone: false }, true), false, 'display-mode standalone wins');
  assert.equal(wantsHomeScreenTip({ fullscreenEnabled: false }, { standalone: false }, false), true, 'API present but off');
  assert.equal(wantsHomeScreenTip({ fullscreenEnabled: true }, { standalone: false }, false), false, 'iPad: real fullscreen');
  assert.equal(wantsHomeScreenTip({ webkitFullscreenEnabled: true }, { standalone: false }, false), false, 'older iPadOS');
  assert.equal(wantsHomeScreenTip({ fullscreenEnabled: true }, {}, false), false, 'Android or desktop');
  assert.equal(wantsHomeScreenTip({ fullscreenEnabled: false }, {}, false), false, 'not Safari: no home-screen tip to give');
});

// Review of PR #158: the tip was "once" per mounted builder (a useRef), so it came back on every load and every return
// from another page. It is a one-time hint now, recorded in the hints key like the other nudges.
test('the home-screen tip is a one-time hint: once had, a reload or a new visit does not bring it back', () => {
  const iphone = { fullscreenEnabled: undefined, webkitFullscreenEnabled: undefined };
  const data = new Map<string, string>();
  const storage = { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => { data.set(key, value); } };
  const fromStorage = (id: 'home-screen') => readHintDismissed(storage, id); // what a fresh page load reads
  assert.equal(homeScreenTipDue(iphone, { standalone: false }, false, fromStorage), true, 'never had: show it');
  assert.equal(writeHintDismissed(storage, 'home-screen', 1000), true, 'the nudge records it once shown');
  assert.equal(homeScreenTipDue(iphone, { standalone: false }, false, fromStorage), false, 'the next load does not');
  assert.deepEqual(JSON.parse(data.get(HINTS_KEY)!), { 'home-screen': 1000 });
  assert.equal(homeScreenTipDue(iphone, { standalone: false }, false, () => false), true, 'the device test still applies');
  assert.equal(homeScreenTipDue({ fullscreenEnabled: true }, { standalone: false }, false, () => false), false);
  // It is shown through the discovery layer, beside the full-screen button.
  assert.equal(NUDGES['home-screen'].feature, 'full-screen');
});

// Review of PR #158: on iOS a home-screen app has its own storage, not Safari's (WebKit bug 181849, "by design"; web.dev
// "Storage for the web"), so outfits saved in Safari are not in it, and removing its icon deletes what it saved. The tip
// that sends people there must say so before they follow it.
test('the home-screen tip says saved outfits do not carry over, and go with the icon', () => {
  const { text } = NUDGES['home-screen'];
  assert.match(text, /Add to Home Screen/);
  assert.match(text, /own saved outfits/, 'the app starts with its own');
  assert.match(text, /yours here stay in Safari/, 'what is saved now is not moved');
  assert.match(text, /removing its icon deletes what it saved/, 'the loss path is named');
});
