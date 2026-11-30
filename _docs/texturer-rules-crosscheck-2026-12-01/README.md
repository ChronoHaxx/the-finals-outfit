# Finals Texturer material rules vs the site (cross-check, 30 Nov 2026)

Read-only study. Source of the rules: the community Blender add-on Finals Texturer (GPL-3.0, JeremyHedgehog),
`docs/MATERIAL_RULES.md`, `SHADER_PIPELINE.md` and `ARCHITECTURE.md` at commit `743844c5` (18 Nov 2026). Only its
docs were read, never its code. Every site-side claim below is re-derived from our own compiled programs and data.

**Ground truth.** The site translates the game's compiled SM5 base passes into GLSL mechanically
(`scripts/shader-probe/sm5_slice.py`). For a compiled ("blue") item, the formulas therefore match the game by
construction. Real mismatches can only come from (a) inputs we feed the program (UVs, textures, parameters),
(b) hand-written runtime code that composites on top of it (`src/rig/BodyDecals.ts`), or (c) parts of the compiled
program the runtime does not evaluate yet (dither, clip, depth offset). Programs read:

- `scripts/generated/shader-probe/reference-skin-01/exports/shaders/M_Skin|M_Face.SP_PCD3D_SM5.basepass-pixel.dxbc.asm`
- `scripts/generated/shader-probe/body-paints-source-formula-v1/BodyTight_01.glsl`, `BodyTight_01_Head.glsl`
- `public/models/reconstructed-neck-v1/head-face-01.glsl` (live Face 01 head program)
- `public/models/reconstructed/casual-longcoat-leather-camo.glsl` (layered master)

(All of these are local and git-ignored: extracted game data never enters the repo.)

## Mismatches, ranked by items affected

| # | Mismatch | Items | When visible | Suggested fix (for approval) |
|---|---|---|---|---|
| 1 | Paint slot occupancy ignores the game's `EBodySlot` sets | 36 direct; up to 141 with partners | Full body paint worn with a makeup (or tattoo) | Add BodyPaint/FacePaint/Tattoos occupancy to `build-equipment-slots.mjs` (policy v3), so a two-slot paint displaces the other item, as Shoes already does |
| 2 | Tattoo vs body-paint composite order follows equip order | 42 tattoos x 48 body-layer paints | Tattoo equipped after a paint | Sort body-target layers in `BodyDecals.layersFor` by game branch: paint multiply, tattoo multiply, tattoo override, paint override last |
| 3 | M_Face neck fade alpha-hashes the raw fade, not the dithered clip's kept fraction | 30 faces (all `M_Face` heads) | Every render, neck band slightly more transparent | Route the `neck-fade` skin coverage through `masked_contract`'s kept fraction, as the 6 statue/LED/space heads already are |

### 1. Paint slot occupancy (rule: "one item per body slot")

The game slot of each item is its definition's `properties.Slots`
(`public/models/reconstructed-assembly-v2/items/<id>.json`):

| Site slot | Game slots | Items |
|---|---|---|
| bodyPaint | BodyPaint + FacePaint | 29 |
| bodyPaint | BodyPaint | 12 |
| bodyPaint | **Tattoos** | 1 (`bodycosmetics-bodypaint-techwearsymbols-01`) |
| blush | FacePaint | 63 |
| blush | BodyPaint + FacePaint | 6 (ancientwarrior-01, ancientwarrior-ivada-01, skull-01/04/05, engimotech-01) |
| tattoo | Tattoos | 42 |

The site keeps one item per *site* slot, but `src/data/source-equipment-slots.json` (policy
`source-full-body-occupancy-v2`) only models BodyUpper+BodyLower and Shoes. So a two-slot body paint and a
FacePaint makeup can be worn together, and `BodyDecals` stacks both head layers. In the game they share a slot, and
both set the same `BodyPaintColor` parameters on `shader_head_shader` (OverrideParameters), so only one can show.
The techwear-symbols paint sits in the game's Tattoos slot (its MI binds `TattooColor`), so on the site it can be
worn alongside a tattoo, which the game cannot do.

### 2. Tattoo / paint order

Our compiled M_Skin (asm:196-230) does, in this fixed order: paint multiply `sat(C.rgb + 1 - sat(a + G*NonMasked))`,
tattoo multiply `mix(1, T.rgb, G)`, lerp toward the tattoo by `G*T.a*TattooColorOverride` (asm:224-226), then lerp
toward the paint by `a*BodyColorOverride` (asm:227-230). The paint therefore always covers the tattoo where its
override is 1.

`BodyDecals.layersFor` (`src/rig/BodyDecals.ts:432`) composites layers in `Map` insertion order, and `set()`
re-inserts a slot at the end (`:326-327`). Equipping a tattoo after a paint draws the tattoo on top of the paint;
the other order also differs slightly where a tattoo override sits under a paint multiply. Each layer's own formula
matches (see the table below); only the order between slots is wrong.

### 3. M_Face neck fade

The live head program stops at `opacity = sat(R(T_Face_NeckFade) * FadeAmount)`
(`head-face-01.glsl:171-177`, FadeAmount 1.625128), and `ReconstructedMaterial.ts:736` alpha-hashes that value. Its
own policy string says "native dither/discard and depth offset pending".

The compiled M_Face continues (asm:504-578): it adds a dither `d = ((2y + x) mod 5 + blue noise) * 0.16665`
(0 to 0.833), subtracts 0.5, forces 1 where `floor(R) = 1`, subtracts 0.01 and discards when
`1.02 * x - 0.3333 < 0`. The kept fraction is therefore about `sat((f - 0.0035) / 0.8333)`, roughly `1.2 f`.

| fade f | site keeps | game keeps | Texturer's ramp keeps |
|---|---|---|---|
| 0.2 | 20% | 24% | 0% |
| 0.5 | 50% | 60% | 48% |
| 0.7 | 70% | 84% | 100% |

The site is closer to the game than the Texturer's `map_range(f, 0.333, 0.683)` (which our compiled M_Face does
not support), but it under-keeps the band by about 1/1.2. The 6 non-`M_Face` heads (Hardsurface 3, LEDScreen 2,
Space 1) already use `masked_contract` NECK_FADE policies with the dithered kept fraction; the 30 `M_Face` heads
(`skin-pairs.json` -> `skinCoverage: neck-fade`) do not. The pixel depth offset (asm:546-575) is also not applied.

## Every rule, classified

| Texturer rule | Site | Evidence |
|---|---|---|
| M_Skin: body vs arms by UV0 tile (U < 1 body) | Match (compiled) | `BodyTight_01.glsl:13-19`: `floor(uv0.x) > 0` selects the arm textures |
| M_Skin: SkinDesaturation before ColorMultiply | Match (compiled) | asm:203-207: lerp toward Rec.709 luma by 0.1, then x ColorMultiply |
| M_Skin: roughness x lerp(normal A, 0.8, Schlick) | Match (compiled) | `BodyTight_01.glsl:239-261`; note the game's term is `0.04 + 0.96 (1 - N.V)^3`, a cubic, not Schlick's fifth power |
| M_Face: normal B = roughness, RG normal only | Match (compiled) | `BodyTight_01_Head.glsl:41-47` rebuilds Z from RG; `:249-255` puts B in roughness |
| M_Face: lip / zone / cavity / stubble roughness | Match (compiled) | `BodyTight_01_Head.glsl:241-270`, then face shadow to 0.75 |
| M_Face: neck fade `map_range(0.333, 0.683)` | **Mismatch on both sides** | Finding 3 |
| Body paint tile/placement `x = u/Tiles + Placement.r, y = frac(v)`, inside gate | Match | `BodyDecals.ts:536-544`; compiled `BodyTight_01.glsl:83-102` |
| Paint colour: multiply, tattoo lerp, paint lerp | Match per layer; **order mismatch** across slots | Finding 2 |
| BodySurfaceOverride: roughness to data B, metal = data A | Match | `BodyDecals.ts:651-666`; compiled metal `sat(A * a)` (`BodyTight_01.glsl:402-405`) |
| Paint normals (their known gap) | Implemented here | `BodyDecals.ts:668-694` (w55-paint-normals) |
| UV channels >= 1 read swapped (x = v, y = u) on M_Skin | **Not applicable here**; contradicted by our data | See below |
| M_Face paint on UV0, no tiles | Match | `paint-contract-core.mjs` TRACE M_Face; `prepare-body-paints.mjs:54-55` |
| One item per body slot | **Mismatch** for multi-slot paints | Finding 1 |
| Eyes `M_EyeRefractive_2` (theirs approximate) | Compiled on 41 of 52 eye items | `face-cosmetics.json`; 11 use the hand-built `build-eye-decals.mjs` overlay (9 are custom eye masters outside this rule) |
| Glitter skin `M_Skin_Glitter` | Not checkable | No catalog item or June-dump body/head MI uses it; the glitter paints/makeups override M_Skin/M_Face |
| Layered masters: layer = round(OCM.B x 8) | Match (compiled) | `casual-longcoat-leather-camo.glsl:44-48` |
| Layered: roughness, colour mask, scheme, edge/crease, pattern, hue x 0.1, desaturation, no AO in colour, shade-as-cloth | Match (compiled) | Mechanical translation; AO is a separate output (`surface.ao`) |
| Detail arrays on UE TexCoord1 | Match (compiled, read straight) | See the UV note below |
| Garment decals (old/new gen placement, wrap) | Match (compiled programs); legacy runtime decals not compared | `README.md` of shader-probe: decal blending is in the camo/satin permutations |
| Attachment: B as AO never in colour, dithered opacity | Match (compiled + `masked_contract` kept fraction) | `masked_contract.py:376-381` |
| Nails `M_CharacterNails_Base` | Compiled on 121 of 132; 11 on the legacy tint | `supported-items.json` |
| Watch, glass, hair cards | Compiled / forward-glass programs; theirs approximate | Not a cross-check source |
| SRGB flag false = raw | Match | `build-materials.py` keeps each texture's sRGB flag; `BodyDecals` `colorLinear` |
| Heads made for Medium; Light/Heavy x0.85 / x1.15 | Match | Already in the archetype work |
| Weapons, objects, rank skins | Not applicable | The site has no weapons or props |

### The UV1 "swap" rule does not apply to our data

The slicer maps the interpolator straight: `v2.zw -> uv1.xy` (`sm5_slice.py:156-157`), and the runtime feeds glTF
`TEXCOORD_1` unchanged. Our exporter writes CUE4Parse's extra UVs as stored (`AssetExport.cs:130-131`).

Two independent checks agree that reading UV1 straight is correct for our meshes:

1. **Body paint atlas layout.** `SK_Body_M.glb` UV1 puts the body in U tile 0 and the arms/hands in U tile 1, with
   left and right in V tiles 0 and 1 (8944 vertices each). Rasterised as `(u/2, frac v)` (the site's reading), the
   body and the arms/hands fall on separate halves of the 2:1 atlas, left and right never overlap, and the
   BodyTight paint's uncovered holes land on the hands. Rasterised as `(v/2, frac u)` (the Texturer's swap), the
   arms overlap the torso. (Images left in the session notes folder, not committed: they are derived from game
   data.)
2. **Part-hide masks.** `T_BaseBody_Body_PartMask` is sampled at `(v2.z * 0.5, v2.w)` (M_Skin asm:451), and the
   w139 HideParts work hid the right regions reading it as `(u/2, frac v)`.

So their swap is specific to their import path or a misreading; the site must not adopt it.

## Not done

- No code changes. The three fixes above are proposals for the user to approve.
- Findings 1 and 2 come from data and the compiled order; neither was checked in the running app or in game.
- The 11 legacy eye items and 11 legacy nails were not compared formula by formula (they are approximations by design).
