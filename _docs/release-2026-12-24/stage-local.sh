#!/usr/bin/env bash
# Release v22, LOCAL staging only: copy the needed files to the NVMe once, plan from the copy, diff against v21, gate,
# stage the leaves. No upload, nothing live. Git Bash, from anywhere:
#   [STAGING_ROOT=D:/somewhere] bash _docs/release-2026-12-24/stage-local.sh
# Heavy: reads ~18 GB from E: once and writes ~37 GB to the staging root. Book the steward's slot first (README.md).
# Each step writes new files and refuses to overwrite, so a rerun continues from the step that failed.
set -u
LOG=stage-local.log
. "$(dirname "$0")/env.sh"

# 0. Pinned index, room to work, and the marker C:\work's sweep needs.
MSG="$(check_controls "$SRC")" || { log "FAIL $MSG: the local index moved. Add the apply to release.json, or ask the coordinator"; exit 2; }
log "$MSG"
mkdir -p "$WORK" || exit 2
FREE=$(node -p "const s=require('fs').statfsSync('$WORK'); Math.floor(s.bavail*s.bsize/1e9)")
[ "$FREE" -ge 240 ] || { log "FAIL $FREE GB free at $STAGING_ROOT; need 40 for this and 200 left over"; exit 2; }
[ -e "$STAGING_ROOT/.workdir.json" ] || cat > "$STAGING_ROOT/.workdir.json" <<JSON
{"project": "the-finals-outfit", "purpose": "release staging: source copy and upload folders",
 "owner": "Finals outfit release session", "regenerable": true,
 "sourceOfTruth": "E:/Coding/the-finals-outfit/public (re-stage with _docs/release-2026-12-24/stage-local.sh)",
 "created": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
JSON
log "staging in $WORK ($FREE GB free)"

# 1. Predict the diff from the index alone and gate it, before any heavy read.
if [ ! -e "$G/predicted-diff-$V.json" ]; then
  node $R/tools/predict-diff.mjs "$PREV_PLAN" "$SRC" "$G/predicted-diff-$V.json" > "$G/predict-$V.log" 2>&1 || { log "FAIL predict (predict-$V.log)"; exit 3; }
fi
python -I $R/gate.py "$G/predicted-diff-$V.json" > "$G/gate-predicted-$V.log" 2>&1 || { tail -n 20 "$G/gate-predicted-$V.log"; log "GATE FAIL on the prediction: nothing copied"; exit 3; }
git diff --quiet -- $R/expected-lists.tsv || { log "FAIL a new file's size changed since expected-lists.tsv was committed (git diff $R)"; exit 3; }
log "prediction gate pass"

# 2. The one read of the hard disk.
log "copy start"
node $R/tools/mirror-source.mjs "$G/predicted-diff-$V.paths.txt" "$SRC" "$MIRROR/public" > "$G/mirror-$V.log" 2>&1 || { log "FAIL copy (mirror-$V.log)"; exit 4; }
log "copy done $(tail -n 1 "$G/mirror-$V.log")"
MSG="$(check_controls "$MIRROR/public")" || { log "FAIL in the copy: $MSG"; exit 4; }

# 3. The real plan, from the copy: every file hashed. Then the diff against v21 and the gate.
if [ ! -e "$PLAN" ]; then
  ASSET_SOURCE_DIR="$MIRROR/public" ASSET_PLAN_OUT="$WT/$PLAN" node scripts/stage-assets.mjs "$NAME" --reconstruction-only --auto-shard \
    > "$G/plan-$V.log" 2>&1 || { log "FAIL plan (plan-$V.log)"; exit 5; }
  log "plan done $(sha256sum "$PLAN" | cut -c1-16)"
fi
[ -e "$G/plan-diff-$V.json" ] || node $OLD_TOOLS/diff-plans.mjs "$PREV_PLAN" "$PLAN" "$G/plan-diff-$V.json" > "$G/plan-diff-$V.log" 2>&1 || { log "FAIL diff"; exit 5; }
python -I $R/gate.py "$PLAN" "$G/plan-diff-$V.json" > "$G/gate-$V.log" 2>&1; GATE=$?
tail -n 25 "$G/gate-$V.log" | tee -a "$G/$LOG"
[ $GATE -eq 0 ] || { log "GATE FAIL: nothing staged; report to the coordinator"; exit 6; }
N=$(node -p "require('./$PLAN').shards.length")
[ "$N" = "$SHARDS" ] || { log "FAIL the plan has $N shards, release.json says $SHARDS"; exit 6; }

# 4. Stage the leaves. Shard 0 (the control) needs the uploaded leaf hosts: run-upload.sh, after the user's go.
for n in $(seq 1 $((SHARDS - 1))); do
  J="$G/stage-$V-shard-00$n.json"; OUT="$(staged $n)"
  [ -s "$J" ] && { log "leaf $n already staged"; continue; }
  [ -e "$OUT" ] && { log "FAIL $OUT is left from a stopped run: check it, delete that one folder, rerun"; exit 7; }
  ASSET_SOURCE_DIR="$MIRROR/public" ASSET_SHARD_OUT="$OUT" node scripts/stage-asset-shard.mjs "$PLAN" $n --gzip-meshes > "$J.part" 2> "$G/stage-$V-shard-00$n.err" \
    || { log "FAIL stage $n"; exit 7; }
  mv "$J.part" "$J"
  log "staged leaf $n"
done
for n in $(seq 1 $((SHARDS - 1))); do
  C="$G/staged-sample-$V-shard-00$n"
  [ -e "$C.json" ] || ASSET_SOURCE_DIR="$MIRROR/public" node $OLD_TOOLS/verify-staged-sample.mjs "$WT" "$PLAN" "$G/stage-$V-shard-00$n.json" 200 "$C.json" > "$C.log" 2>&1 \
    || { log "FAIL verify staged $n"; exit 8; }
done
LEAVES=(); for n in $(seq 1 $((SHARDS - 1))); do LEAVES+=("$(staged $n)"); done
node $R/tools/compare-encoding.mjs "$PREV_STAGED" 3 "${LEAVES[@]}" > "$G/encoding-$V.log" 2>&1 || { log "FAIL unchanged files encode differently from v21: $(cat "$G/encoding-$V.log")"; exit 8; }
log "leaves against v21: $(cat "$G/encoding-$V.log")"
log "local staging done; the upload waits for the user's typed go"
