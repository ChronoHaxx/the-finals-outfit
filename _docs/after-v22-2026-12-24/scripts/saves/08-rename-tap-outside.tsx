// Type a new name, then press somewhere outside the panel: is the rename kept?
import { doc, El, find, fire, settle, state, type N } from './fake-dom';
import '../../../../tests/helpers/load-catalog';
const React = await import('react'); (globalThis as Record<string, unknown>).React = React; const { createElement } = React; const { createRoot } = await import('react-dom/client');
const { MemoryBackend } = await import('../../../../src/lib/outfit-storage');
const store = await import('../../../../src/store/useSavedOutfits');
const { OutfitSwitcher } = await import('../../../../src/components/SavedOutfits');
await store.startSavedOutfits({ library: { backend: new MemoryBackend(true) } }); store.openFromUrl('https://x.test/');
const names = () => store.useSavedOutfits.getState().library!.outfits.map(o => o.name);
const body = doc.body as N; const host = body.appendChild((doc.createElement as (n: string) => N)('div')); const elsewhere = body.appendChild((doc.createElement as (n: string) => N)('main'));
createRoot(host as never, { onUncaughtError: (e: unknown) => console.log('REACT', e) }).render(createElement(OutfitSwitcher)); await settle();
const click = async (e: N) => { fire(e, 'pointerdown'); await settle(); fire(e, 'click'); await settle(); };
const type = async (v: string) => { await click(find(host, e => (e.attrs['aria-label'] ?? '').startsWith('Rename '))!); const i = find(host, e => e.attrs['aria-label'] === 'Outfit name')!; i.focus(); i._v = v; fire(i, 'input'); await settle(); };
const press = async (target: N) => { fire(target, 'pointerdown'); await settle(); // listeners run, then React renders in a microtask, before mousedown moves focus
  const a = state.active; if (a) { state.active = null; fire(a, 'focusout'); } await settle(); };
await click(find(host, e => (e.attrs['aria-label'] ?? '').startsWith('Saved outfits:'))!);
await type('Renamed inside'); await press(find(host, e => e.attrs.role === 'dialog')!); console.log('control, press inside the panel:', names());
await type('Renamed then tapped the viewer'); await press(elsewhere); console.log('press outside the panel:', names(), 'panel open:', !!find(host, e => e.attrs.role === 'dialog'), state.log);
process.exit(0);
