#!/usr/bin/env bash
# The Heavy kit (1 Dec 2026): all 19 rows S1-S4, the user's board choice A on top of their earlier S1/S2 yes.
# Git Bash, from any folder. Builds into a NEW folder ($1) with main's builder at 9f80feb (sha256 a8ce7513...).
# Built once as $M/heavy-kit-on-0382 on active 03822381: assets 3d495267..., publish list efa92b05..., equal to the
# reviewed slot build $M/heavy-outfit-final-03822381.
# If the active index moved before the apply, rebuild with this into a new folder and accept the result only when
#   python -I compare-apply-delta.py $M/heavy-outfit-final-03822381/reviewed-active.json \
#     $M/heavy-outfit-final-03822381/assets.json <new>/reviewed-active.json <new>/assets.json
# prints "ok": true (+136/0/0, 19 meshes). Anything else: stop and tell the Light/Heavy session.
set -euo pipefail
OUT="${1:?usage: build-kit.sh <new output folder>}"
MAIN="E:/Coding/the-finals-outfit"
M="$MAIN/scripts/generated/archetypes"
BUILDER="$(mktemp -d)/build-archetype-index.py"
git -C "$MAIN" show 9f80feb:scripts/archetypes/build-archetype-index.py > "$BUILDER"
test ! -e "$OUT" || { echo "$OUT exists; a kit never reuses a folder" >&2; exit 1; }
mkdir -p "$OUT"
cp "$MAIN/public/models/reconstructed-assemblies-v1/assets.json" "$OUT/reviewed-active.json"
OW="SK_Sneakers_H,SK_StarterSet_TShirt_H,SK_Casual_Sweater_H,SK_Casual_Tshirt_H,SK_Halloween_VampireCapelet_H,SK_Medieval_KnightCape_H,SK_Military_WaistPouches_H,SK_SciFi_PantswithStraps_H,SK_Space_SpacePilotHipRadioUltimate_H,SK_Space_SpaceSoldierBandolier_H,SK_Streetwear_BoilerSuitTorso_H,SK_Streetwear_TechBoots_H,SK_Streetwear_TechPants_H"
CUV="SK_Socks_Quarter_H,SK_Ballerina_TutuSkirt_H,SK_Medieval_DemonFishnet_H,SK_Samurai_SwatVestSamurai_H"
python -I "$BUILDER" --out "$OUT" --models "$MAIN/public/models" \
  --staging "$M/light-bulk-v3" --staging "$M/light-bulk-v2" \
  --live-equal-medium --same-surface-permuted --proven "$M/light-bulk-v2/inputs/nov17-proof-v1.json" \
  --publish-dir reconstructed-archetypes-v1 --classes heavy --own-weights "$OW" --class-uv-sets "$CUV" \
  --tangent-split SK_Casual_TallSneakers_H --reshaped SK_Casual_BasicTshirt_H \
  --reshaped-masks "$M/heavy-tshirt-masks-03822381/heavy/derived-coverage.json" \
  --reshaped-mask-check "$M/heavy-tshirt-masks-03822381/medium-check/derived-coverage.json"
sha256sum "$OUT/assets.json" "$OUT/publish-list.tsv" | cut -c1-16
