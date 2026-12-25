import type { BackdropPaint } from "../lib/stage-lighting";

// Additive light where nothing covers the pixel (24 Dec 2026): a hologram panel or a glow reaching past the character, in
// front of the page's own backdrop.
//
// The canvas is transparent there, so the browser finishes the sum: out = P + (1 - A) * B, on display (sRGB-encoded)
// values. Light adds in linear values, not encoded ones. Written as plain colour with alpha 0, a glow of 0.03 on the
// Studio grey came out as 255 where the right sum is about 220: faint hologram panels turned solid white off the body.
//
// Two rules, by what the page shows behind the canvas:
// - A known backdrop (one colour or the gradient): P is chosen so that the browser's own sum lands on the right one,
//   P = encode(decode(B) + glow) - B in each channel, with alpha 0. Exact, to 8 bits.
// - An unknown one (a scene picture): the glow keeps its colour, and the backdrop under it is dimmed by one alpha. That
//   alpha comes from the glow's WEAKEST channel and is the largest that never falls below the right sum (to a tenth of an
//   8-bit level), whatever the backdrop. So the result always lies between the right sum and what plain adding gave, and no channel gets darker
//   than the backdrop. A pure red glow has nothing in green and blue, so it keeps alpha 0 and looks as before.
//
// A saved picture or video on the backdrop (ViewerScreenshot.ts) has the backdrop's pixels at hand: it adds the glow to them as
// light (glowSaved), so it matches the screen. A transparent one cannot: a file with straight alpha can only cover what is
// behind it, not add light to it. It is exact over black and too dark over anything lighter.
//
// The functions below are written so that the test runs this very text as JavaScript (tests/additive-glow.test.ts).

/** What the page shows behind the canvas: its gradient, or a picture whose pixels the canvas does not know. */
export type GlowBackdrop = BackdropPaint | "unknown";

/** Display values in, display values out. `glow` is the additive light after tone mapping and encoding. */
export const GLOW_FUNCTIONS = `
float glowDecode(float c) { return c <= 0.04045 ? c / 12.92 : pow((c + 0.055) / 1.055, 2.4); }
float glowEncode(float c) { return c <= 0.0031308 ? c * 12.92 : 1.055 * pow(c, 1.0 / 2.4) - 0.055; }
float glowOver(float glow, float backdrop) { return glowEncode(min(1.0, glowDecode(backdrop) + glowDecode(glow))) - backdrop; }
float glowCover(float weakest) { return weakest < 0.9999 ? max(0.0, 1.0 - (1.0 - weakest) / glowEncode(1.0 - glowDecode(weakest))) : 1.0; }
`;

/** One channel of a saved picture, as linear light: the capture's output `p` at coverage `a`, over the backdrop `b`. Covered
 *  or partly covered: the browser's own sum of display values. Uncovered: the glow and the backdrop added as light. */
export const GLOW_SAVED = `
float glowSaved(float p, float a, float b) {
  return a > 0.000001 ? glowDecode(min(1.0, max(0.0, p + (1.0 - min(1.0, a)) * b))) : min(1.0, glowDecode(max(0.0, p)) + glowDecode(b));
}
`;

const PARS = `${GLOW_FUNCTIONS}
#ifdef GLOW_ON_BACKDROP
uniform vec3 glowColors[3];  // the gradient's colours, display values
uniform vec3 glowStops;
uniform vec4 glowEllipse;    // centre and radii, fractions of the image (y down)
uniform vec4 glowWindow;     // the part of the image this target draws: origin and size, fractions (y down)
vec3 glowBackdrop() {
  vec2 at = glowWindow.xy + vec2(vUv.x, 1.0 - vUv.y) * glowWindow.zw;
  float t = length((at - glowEllipse.xy) / glowEllipse.zw);
  float first = clamp((t - glowStops.x) / max(glowStops.y - glowStops.x, 1e-6), 0.0, 1.0);
  float second = clamp((t - glowStops.y) / max(glowStops.z - glowStops.y, 1e-6), 0.0, 1.0);
  return mix(mix(glowColors[0], glowColors[1], first), glowColors[2], second);
}
#endif
`;

// The last step, for an uncovered pixel: gl_FragColor.rgb holds the encoded glow and alpha is still 0.
const OUTPUT = `
if (additivePassThrough) {
  vec3 glow = clamp(gl_FragColor.rgb, 0.0, 1.0);
  #ifdef GLOW_ON_BACKDROP
  vec3 behind = glowBackdrop();
  gl_FragColor = vec4(glowOver(glow.r, behind.r), glowOver(glow.g, behind.g), glowOver(glow.b, behind.b), 0.0);
  #else
  gl_FragColor = vec4(glow, glowCover(min(glow.r, min(glow.g, glow.b))));
  #endif
}
`;

/** The accumulator's output shader (StableFrameAccumulator.ts, compiled with ADDITIVE_PASS_THROUGH) with the rule for a
 *  known backdrop (GLOW_ON_BACKDROP) or, without that define, an unknown one. Used only while additive light is in view
 *  over a page backdrop: every other draw keeps the plain text. */
export function withGlow(fragmentShader: string): string {
  if (!/void main\(\) \{/.test(fragmentShader) || !fragmentShader.includes("bool additivePassThrough")) throw new Error("Not the accumulator's output shader");
  return fragmentShader.replace("void main() {", `${PARS}void main() {`).replace(/}\s*$/, `${OUTPUT}}`);
}

/** "#d3d8df" as three display values, 0 to 1. */
export function displayColor(hex: string): [number, number, number] {
  const m = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim());
  if (!m) throw new Error(`Backdrop colours are #rrggbb: ${hex}`);
  return [parseInt(m[1], 16) / 255, parseInt(m[2], 16) / 255, parseInt(m[3], 16) / 255];
}
