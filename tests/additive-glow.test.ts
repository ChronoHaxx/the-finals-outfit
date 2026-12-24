import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { displayColor, GLOW_FUNCTIONS, GLOW_SAVED, withGlow } from "../src/rig/AdditiveGlow";
import { StableFrameAccumulator } from "../src/rig/StableFrameAccumulator";
import { compositeOver } from "../src/rig/ViewerScreenshot";
import { BACKDROP_PRESETS, backdropPaint } from "../src/lib/stage-lighting";

// The shader's own text, run as JavaScript: only the types differ.
const { glowOver, glowCover, glowSaved } = new Function("pow", "min", "max", `${(GLOW_FUNCTIONS + GLOW_SAVED).replace(/float (\w+)\(([^)]*)\)/g,
  (_, name, args) => `function ${name}(${args.replace(/float /g, "")})`)}; return { glowOver, glowCover, glowSaved };`)(Math.pow, Math.min, Math.max) as
  { glowOver(glow: number, backdrop: number): number; glowCover(weakest: number): number; glowSaved(p: number, a: number, b: number): number };

// Written apart from the shader: the sRGB curve, and light added in linear values.
const decode = (c: number) => c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92;
const encode = (c: number) => c > 0.0031308 ? 1.055 * c ** (1 / 2.4) - 0.055 : 12.92 * c;
const right = (backdrop: number, glow: number) => encode(Math.min(1, decode(backdrop) + glow));
const byte = (c: number) => Math.round(Math.min(1, Math.max(0, c)) * 255);
/** What the browser shows for a canvas pixel over the page: 8-bit premultiplied, added in display values. */
const browser = (p: number, alpha: number, backdrop: number) => Math.min(255, byte(p) + Math.round((255 - byte(alpha)) * byte(backdrop) / 255));

const BACKDROPS = { pale: "#d3d8df", mid: "#8c9199", dark: "#121316", white: "#ffffff", black: "#000000", green: "#00b140" };
const GLOWS = { faint: [0.003, 0.003, 0.003], white: [0.03, 0.03, 0.03], strong: [0.3, 0.3, 0.3], red: [0.1, 0, 0], cyan: [0.005, 0.08, 0.12] };

test("plain adding turned a faint white panel solid white on the pale backdrop", () => {
  const [r] = displayColor(BACKDROPS.pale);
  assert.equal(browser(encode(0.03), 0, r), 255);
  assert.equal(byte(right(r, 0.03)), 215);
});

test("on a known backdrop the browser's sum is the right one in every channel, to a level", () => {
  for (const [name, hex] of Object.entries(BACKDROPS)) for (const [glowName, glow] of Object.entries(GLOWS))
    displayColor(hex).forEach((b, i) => {
      const p = glowOver(encode(glow[i]), b), shown = browser(p, 0, b), wanted = byte(right(b, glow[i]));
      assert.ok(p >= -1e-9, "never takes light away");
      assert.ok(Math.abs(shown - wanted) <= 1, `${glowName} on ${name}, channel ${i}: ${shown}, wanted ${wanted}`);
    });
});

test("a saved picture shows what the screen shows for the same glow and backdrop", () => {
  for (const [name, hex] of Object.entries(BACKDROPS)) for (const [glowName, glow] of Object.entries(GLOWS)) {
    const behind = displayColor(hex), shown = glow.map(encode);
    const screen = behind.map((b, i) => browser(glowOver(shown[i], b), 0, b));
    const saved = behind.map((b, i) => byte(encode(glowSaved(shown[i], 0, b))));
    const reference = compositeOver(Uint8Array.from([...shown.map(byte), 0]), Uint8Array.from([...behind.map(byte), 255]));
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(saved[i] - screen[i]) <= 1, `${glowName} on ${name}, channel ${i}: saved ${saved[i]}, screen ${screen[i]}`);
      assert.ok(Math.abs(reference[i] - screen[i]) <= 1, `reference, ${glowName} on ${name}, channel ${i}`);
    }
  }
});

test("a saved picture is unchanged where the character covers, and where nothing glows", () => {
  for (const b of [0, 0.3, 211 / 255, 1]) {
    assert.ok(Math.abs(glowSaved(0, 0, b) - decode(b)) < 1e-12, "bare backdrop");
    for (const a of [0.002, 0.25, 0.5, 1]) for (const p of [0, a * 0.4, a])
      assert.ok(Math.abs(glowSaved(p, a, b) - decode(Math.min(1, p + (1 - a) * b))) < 1e-12, "the browser's own sum");
  }
});

test("on an unknown backdrop the result lies between the right sum and plain adding, whatever is behind", () => {
  let gained = 0;
  for (const glow of [...Object.values(GLOWS), [0.9, 0.4, 0.02], [1, 1, 1], [0, 0, 0]]) {
    const shown = glow.map(encode), alpha = glowCover(Math.min(...shown));
    assert.ok(alpha >= 0 && alpha <= Math.min(...shown) + 1e-9, "a valid premultiplied pixel");
    for (let b = 0; b <= 1; b += 1 / 255) glow.forEach((g, i) => {
      const result = Math.min(1, shown[i] + (1 - alpha) * b), plain = Math.min(1, shown[i] + b);
      assert.ok(result >= right(b, g) - 0.15 / 255, `glow ${g} on ${b}: ${result} is under the right ${right(b, g)}`);
      assert.ok(result <= plain + 1e-9 && result >= b - 1e-9, "never brighter than before, never darker than the backdrop");
      gained = Math.max(gained, plain - result);
    });
  }
  assert.ok(gained > 0.1);
  // The faint white panel over a pale picture: 255 before, within a few levels of right now.
  const c = encode(0.03), b = 211 / 255, now = browser(c, glowCover(c), b);
  assert.ok(now < 225 && now >= byte(right(b, 0.03)) - 1, String(now));
  assert.equal(glowCover(0), 0, "a glow with an empty channel covers nothing");
  // Up to full white, without a division by nothing on the way.
  for (let i = 0; i <= 4000; i++) { const a = glowCover(1 - i * i * 1e-9); assert.ok(a >= 0.9 && a <= 1, String(a)); }
});

test("the rule is added only to the accumulator's shader, and only by asking", () => {
  const accumulator = new StableFrameAccumulator();
  const { output } = accumulator as unknown as { output: THREE.RawShaderMaterial };
  const plain = output.fragmentShader;
  assert.equal(accumulator.backdrop, undefined);
  assert.ok(!/glow/i.test(plain), "a caller that names no backdrop keeps the plain program");
  const glow = withGlow(plain);
  assert.ok(glow.indexOf("float glowOver") < glow.indexOf("void main()"));
  assert.ok(glow.lastIndexOf("glowOver(glow.r") > glow.lastIndexOf("sRGBTransferOETF"), "after the display transform");
  assert.equal(glow.split("{").length, glow.split("}").length);
  assert.throws(() => withGlow("void main() { gl_FragColor = vec4(1.0); }"), /output shader/);
  accumulator.dispose();
});

test("every backdrop the panel offers can be read", () => {
  for (const { id, backdrop } of BACKDROP_PRESETS) for (const color of backdropPaint(backdrop).colors)
    assert.ok(displayColor(color).every(c => c >= 0 && c <= 1), id);
});
