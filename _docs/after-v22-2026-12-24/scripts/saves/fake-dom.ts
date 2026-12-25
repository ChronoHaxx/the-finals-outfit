// A tiny DOM: tree, bubbling/capturing events, focus. Enough for react-dom to run OutfitSwitcher.
type L = { type: string; fn: (e: Ev) => void; capture: boolean };
export class Ev { target!: N; currentTarget!: N | null; cancelBubble = false; defaultPrevented = false; timeStamp = Date.now(); eventPhase = 0; relatedTarget = null; key = '';
  constructor(public type: string, public bubbles = true) {} preventDefault() { this.defaultPrevented = true; } stopPropagation() { this.cancelBubble = true; } }
export class N { parentNode: N | null = null; childNodes: N[] = []; listeners: L[] = []; ownerDocument!: N; nodeName = ''; nodeType = 1; nodeValue: string | null = null;
  constructor(name: string, type: number, doc?: N) { this.nodeName = name; this.nodeType = type; this.ownerDocument = doc as N; }
  get firstChild() { return this.childNodes[0] ?? null; } get lastChild() { return this.childNodes.at(-1) ?? null; }
  get nextSibling(): N | null { const c = this.parentNode?.childNodes; return c ? c[c.indexOf(this) + 1] ?? null : null; }
  get parentElement() { return this.parentNode; }
  contains(o: N | null): boolean { for (let n = o; n; n = n.parentNode) if (n === this) return true; return false; }
  insertBefore(c: N, b: N | null) { c.parentNode?.removeChild(c); const i = b ? this.childNodes.indexOf(b) : this.childNodes.length; this.childNodes.splice(i, 0, c); c.parentNode = this; return c; }
  appendChild(c: N) { return this.insertBefore(c, null); }
  removeChild(c: N) { const a = state.active; if (a && c.contains(a)) { state.log.push('browser: focused field removed from the page'); state.active = null; fire(a, 'focusout'); }
    this.childNodes.splice(this.childNodes.indexOf(c), 1); c.parentNode = null; return c; }
  addEventListener(type: string, fn: never, o?: boolean | { capture?: boolean }) { this.listeners.push({ type, fn, capture: typeof o === 'object' ? !!o.capture : !!o }); }
  removeEventListener(type: string, fn: never, o?: boolean) { this.listeners = this.listeners.filter(l => !(l.type === type && l.fn === fn && l.capture === !!o)); }
  set textContent(t: string) { this.childNodes = []; if (t) this.appendChild(new N('#text', 3, this.ownerDocument)).nodeValue = t; }
  get textContent(): string { return this.nodeType === 3 ? this.nodeValue! : this.childNodes.map(c => c.textContent).join(''); } }
export class El extends N { attrs: Record<string, string> = {}; style: Record<string, unknown> = { setProperty() {} }; namespaceURI = 'http://www.w3.org/1999/xhtml'; defaultValue = ''; type = 'text'; name = ''; checked = false; _v = '';
  get tagName() { return this.nodeName; } get value() { return this._v; } set value(v: string) { this._v = v; }
  setAttribute(k: string, v: string) { this.attrs[k] = String(v); } removeAttribute(k: string) { delete this.attrs[k]; } hasAttribute(k: string) { return k in this.attrs; } getAttribute(k: string) { return this.attrs[k] ?? null; }
  focus() { state.active = this; fire(this, 'focusin'); } select() { this.focus(); } }
export const state = { active: null as N | null, log: [] as string[] };
export const doc = new N('#document', 9) as N & Record<string, unknown>;
const mk = (n: string) => { const e = new El(n.toUpperCase(), 1, doc); return e; };
Object.assign(doc, { createElement: mk, createElementNS: (_: string, n: string) => mk(n), createTextNode: (t: string) => { const n = new N('#text', 3, doc); n.nodeValue = t; return n; }, createComment: () => new N('#comment', 8, doc), hasFocus: () => true, visibilityState: 'visible', oninput: null });
Object.defineProperty(doc, 'activeElement', { get: () => state.active ?? doc.body });
doc.documentElement = doc.appendChild(mk('html')); doc.body = (doc.documentElement as N).appendChild(mk('body'));
const g = globalThis as Record<string, unknown>;
export const win = g; Object.assign(g, { window: g, document: doc, HTMLIFrameElement: class {}, Node: N, addEventListener() {}, removeEventListener() {}, getSelection: () => null, location: { href: 'https://x.test/', hash: '', search: '' } }); doc.defaultView = g;
export function fire(target: N, type: string, init: Partial<Ev> = {}) {
  const e = Object.assign(new Ev(type), init); e.target = target; const path: N[] = []; for (let n: N | null = target; n; n = n.parentNode) path.push(n);
  const before = g.event; g.event = e; const run = (n: N, cap: boolean) => { e.currentTarget = n; for (const l of [...n.listeners]) if (l.type === type && l.capture === cap) l.fn(e); };
  for (const n of [...path].reverse()) { if (e.cancelBubble) break; run(n, true); } for (const n of path) { if (e.cancelBubble) break; run(n, false); } g.event = before; return e; }
export function find(n: N, ok: (e: El) => boolean): El | undefined { if (n instanceof El && ok(n)) return n; for (const c of n.childNodes) { const r = find(c, ok); if (r) return r; } return undefined; }
export const settle = () => new Promise(r => setTimeout(r, 20));
