// Ordinary visitor (no arview): which controls wear the "not tried yet" corner once everything reachable was seen.
const data = new Map<string, string>();
const g = globalThis as any;
g.localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
g.window = Object.assign(g.window ?? {}, { localStorage: g.localStorage, addEventListener() {}, removeEventListener() {}, location: { search: "", hash: "", href: "https://x/" }, matchMedia: () => ({ matches: false }) });
const { FEATURES, GUIDE_FEATURE, TOUR } = await import("../../../../src/data/feature-guide");
const { markedFeatures, markSeen } = await import("../../../../src/lib/discovery");
const { AR_OFFERED } = await import("../../../../src/lib/ar-flag");
console.log("AR offered:", AR_OFFERED, "tour:", TOUR.join(","));
// On a phone held upright: the Sun slider needs a 28rem view, MOV a computer; View in AR is not offered.
const unreachable = new Set(["sun", "video-mov", "ar-view", "graphics", "guide"]);
for (const f of FEATURES) if (!unreachable.has(f.id)) markSeen(f.id);
console.log("phone, all else seen, Graphics and Guide not yet:", [...markedFeatures()]);
markSeen("ar-view");
console.log("same without ar-view in the list:                ", [...markedFeatures()]);
