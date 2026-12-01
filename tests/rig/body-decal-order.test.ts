import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BodyDecalManager, orderLayers, type RigDecalLayer } from '../../src/rig/BodyDecals';

// Texturer cross-check finding 2 (1 Dec 2026). The compiled M_Skin (asm:196-230) applies the body-paint multiply and the
// tattoo multiply, lerps toward the tattoo, then lerps toward the body paint last:
//
//   P = sat(Cp.rgb + 1 - sat(ap + G*nonMasked)),  T = mix(1, Ct.rgb, G)
//   rgb = mix( mix(base*P*T, T, G*Ct.a*TattooColorOverride), Cp.rgb, ap*BodyColorOverride )
//
// so the result must not depend on which item was equipped first. The emitted GLSL is executed per colour channel.

const loader = {
  load: (url: string, onLoad: (t: THREE.Texture) => void) => { const t = new THREE.Texture(); t.name = url; onLoad(t); return t; },
} as unknown as THREE.TextureLoader;

// Both on body UV1 with the traced paint transform; the sample point is inside both gates.
const tattoo: RigDecalLayer = { target: 'body', colorUrl: 'tattoo.png', uv: 1, uvScale: [1, 1], uvOffsetX: -1,
  uvLayout: 'sourceBodyPaint', colorOverride: 0.4, colorMultiply: 'nonMasked', branch: 'tattoo' };
const paint: RigDecalLayer = { target: 'body', colorUrl: 'paint.png', uv: 1, uvScale: [1, 1], uvOffsetX: -1,
  uvLayout: 'sourceBodyPaint', colorOverride: 1, colorMultiply: 'masked' };
const BASE = [0.2, 0.4, 0.6];
const TEXELS: Record<string, { rgb: number[]; a: number }> = {
  'tattoo.png': { rgb: [0.9, 0.1, 0.2], a: 0.8 },
  'paint.png': { rgb: [0.1, 0.7, 0.3], a: 0.5 },
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (x: number, lo: number, hi: number) => Math.min(Math.max(x, lo), hi);

async function render(slots: [string, RigDecalLayer][]) {
  const decals = new BodyDecalManager(loader, 'models/decals/_shared/nailmask.webp');
  const material = new THREE.MeshStandardMaterial();
  material.map = new THREE.Texture();
  decals.registerTarget('body', [material]);
  for (const [slot, layer] of slots) await decals.set(slot as 'tattoo', { layers: [layer] });
  const shader = {
    uniforms: {} as Record<string, { value: THREE.Texture }>,
    vertexShader: THREE.ShaderLib.physical.vertexShader,
    fragmentShader: THREE.ShaderLib.physical.fragmentShader,
  };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
  const fragment = shader.fragmentShader;
  const start = fragment.indexOf('#include <map_fragment>') + '#include <map_fragment>'.length;
  const glsl = fragment.slice(start, start + fragment.slice(start).indexOf('#include <'));
  const js = glsl
    .replace(/\b(?:vec2|vec3|vec4|float)\s+(\w+)\s*=/g, 'var $1 =')
    .replace(/\.rgb\b/g, '.c')
    .replace(/\b(uDecalC\d+)\b/g, "'$1'");
  const rgb = [0, 1, 2].map((k) => {
    const texture2D = (sampler: string) => {
      const t = TEXELS[shader.uniforms[sampler].value.name];
      return { c: t.rgb[k], a: t.a };
    };
    const run = new Function('vDecalUv1', 'vMapUv', 'diffuseColor', 'texture2D', 'vec2', 'vec3', 'fract', 'clamp', 'ceil', 'mix',
      `${js}\nreturn diffuseColor.c;`);
    return run({ x: 1.5, y: 1.5 }, null, { c: BASE[k] }, texture2D, (x: number, y: number) => ({ x, y }),
      (x: number) => x, (x: number) => x - Math.floor(x), clamp, Math.ceil, mix) as number;
  });
  return { rgb, glsl };
}

test('a tattoo and a body paint composite in the compiled order whichever was equipped first', async () => {
  const t = TEXELS['tattoo.png'], p = TEXELS['paint.png'];
  const want = BASE.map((base, k) => {
    const P = clamp(p.rgb[k] + 1 - p.a, 0, 1), T = t.rgb[k];
    return mix(mix(base * P * T, T, t.a * 0.4), p.rgb[k], p.a * 1);
  });
  const paintFirst = await render([['bodyPaint', paint], ['tattoo', tattoo]]);
  const tattooFirst = await render([['tattoo', tattoo], ['bodyPaint', paint]]);
  for (const got of [paintFirst, tattooFirst])
    got.rgb.forEach((v, k) => assert.ok(Math.abs(v - want[k]) < 1e-9, `rgb[${k}] ${v} != ${want[k]}`));
  // The old per-layer order (tattoo multiply and blend after the paint) puts the tattoo over the paint.
  const old = BASE.map((base, k) => {
    const P = clamp(p.rgb[k] + 1 - p.a, 0, 1), T = t.rgb[k];
    return mix(mix(base * P, p.rgb[k], p.a) * T, T, t.a * 0.4);
  });
  assert.ok(Math.abs(paintFirst.rgb[0] - old[0]) > 1e-3, 'the fixture must tell the two orders apart');
});

test('a single layer emits exactly multiply then blend', async () => {
  const { rgb } = await render([['bodyPaint', paint]]);
  const p = TEXELS['paint.png'];
  rgb.forEach((v, k) => assert.ok(Math.abs(v - mix(BASE[k] * clamp(p.rgb[k] + 1 - p.a, 0, 1), p.rgb[k], p.a)) < 1e-9));
});

test('orderLayers puts tattoo blends first and face shadows last, keeping equip order within each group', () => {
  const layer = (name: string, branch: 'tattoo' | 'paint', shadow = false) => ({ name, branch, faceShadowRoughness: shadow ? 0.75 : null });
  const order = orderLayers([layer('shadow', 'paint', true), layer('paint1', 'paint'), layer('tattoo1', 'tattoo'),
    layer('paint2', 'paint'), layer('tattoo2', 'tattoo')]).map((l) => l.name);
  assert.deepEqual(order, ['tattoo1', 'tattoo2', 'paint1', 'paint2', 'shadow']);
});
