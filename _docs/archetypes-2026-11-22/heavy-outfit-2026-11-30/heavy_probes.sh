#!/bin/bash
# Heavy wave probes on the active index (30 Nov): dry runs only, each into a new folder; nothing is applied.
S="C:/Users/CHRONO~1/AppData/Local/Temp/claude/f89317f16a2e3d9e/4217b5cb-7a05-49d4-b05b-aa1b7ff21239/scratchpad"
M=E:/Coding/the-finals-outfit/scripts/generated/archetypes
A=E:/Coding/the-finals-outfit/public/models/reconstructed-assemblies-v1/assets.json
B="$S/builder-main.py"
F="--models E:/Coding/the-finals-outfit/public/models --staging $M/light-bulk-v3 --staging $M/light-bulk-v2 --live-equal-medium --same-surface-permuted --proven $M/light-bulk-v2/inputs/nov17-proof-v1.json --publish-dir reconstructed-archetypes-v1"
N=$(cat "$S/heavy-refused.txt")
export MSYS_NO_PATHCONV=1
echo "$(date -u +%T) active $(sha256sum $A | cut -c1-16)"
for run in ow cuv reshaped; do
  K=$M/heavy-probe-$run-d429; mkdir -p $K && cp $A $K/reviewed-active.json
  case $run in
    ow) X=(--own-weights "$N");;
    cuv) X=(--class-uv-sets "$N");;
    reshaped) X=(--reshaped SK_Casual_BasicTshirt_H);;
  esac
  echo "$(date -u +%T) $run start"
  python -I "$B" --out $K $F "${X[@]}" --classes heavy > $K/build.log 2>&1; echo "$(date -u +%T) $run exit $? : $(tail -1 $K/build.log)"
done
echo "$(date -u +%T) all done"
