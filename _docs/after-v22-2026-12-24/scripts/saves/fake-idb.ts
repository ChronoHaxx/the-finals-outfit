// Just enough IndexedDB for outfit-storage.ts: one database, serial transactions, commit after the last request.
export function fakeIndexedDB() {
  const stores = new Map<string, Map<string, unknown>>(); const control = { hang: false };
  const later = (f: () => void) => setTimeout(f, 0);
  const db = { objectStoreNames: { contains: (n: string) => stores.has(n) }, createObjectStore: (n: string) => { stores.set(n, new Map()); }, close() {},
    transaction(name: string) {
      const tx: Record<string, unknown> = { error: null }; let pending = 0;
      const done = () => later(() => { if (!pending) (tx.oncomplete as (() => void) | undefined)?.(); });
      const req = (run: () => unknown) => { const r: Record<string, unknown> = {}; pending++; later(() => { r.result = run(); (r.onsuccess as (() => void) | undefined)?.(); pending--; done(); }); return r; };
      tx.objectStore = () => { const s = stores.get(name)!; return {
        get: (k: string) => req(() => structuredClone(s.get(k))), getAll: () => req(() => [...s.values()].map(v => structuredClone(v))),
        put: (v: { id: string }, k?: string) => req(() => { s.set(k ?? v.id, structuredClone(v)); }) }; };
      return tx;
    } };
  const factory = { open() { const r: Record<string, unknown> = { result: db }; if (!control.hang) later(() => { if (!stores.size) (r.onupgradeneeded as () => void)(); (r.onsuccess as () => void)(); }); return r; } };
  return { factory: factory as unknown as IDBFactory, control, stores };
}
