#!/usr/bin/env bash
# Release v22, LOCAL staging only: copy what this release publishes to the NVMe, plan from there, diff against v21, gate,
# stage the new leaf. No upload, nothing live. Git Bash, from anywhere. What happens to v21's unchanged files:
#   bash _docs/release-2026-12-24/stage-local.sh
#       They stay on v21's hosts, and their names, sizes and dates on E: are checked. E: is read for the published files only.
#   UNCHANGED=read bash _docs/release-2026-12-24/stage-local.sh
#       The same release, but every file is read from E: and hashed (19 GB) instead of trusting sizes and dates.
#   UNCHANGED=upload bash _docs/release-2026-12-24/stage-local.sh
#       A full release: every file is read from E: and staged for new hosts of its own. README.md says when.
# Book the steward's slot first (README.md). A rerun continues from the step that failed; records are never overwritten.
# DRY_RUN=1 stops before anything is copied. COPY_ONLY=1 stops after the copy: everything that reads E: is done by then, and
# the next run plans and stages from C: alone (UNCHANGED=read is the exception: it plans from E:).
set -u
LOG=stage-local.log
. "$(dirname "$0")/env.sh"
UNCHANGED="${UNCHANGED:-listed}"
case "$UNCHANGED" in listed) NEED=5;; read) NEED=5;; upload) NEED=45;; *) echo "UNCHANGED is listed (default), read or upload. See README.md"; exit 1;; esac

# 0. Pinned index, room to work, and the marker C:\work's sweep needs.
# After the copy, a later index on E: no longer matters: the copy is what ships, and it is checked below.
if ! grep -q '"copied"' "$G/mirror-$V.log" 2>/dev/null; then
  MSG="$(check_controls "$SRC")" || { log "FAIL $MSG: the local index moved. Add the apply to release.json, or ask the coordinator"; exit 2; }
  log "$MSG"
fi
mkdir -p "$WORK" || exit 2
FREE=$(node -p "const s=require('fs').statfsSync('$WORK'); Math.floor(s.bavail*s.bsize/1e9)")
[ "$FREE" -ge $((200 + NEED)) ] || { log "FAIL $FREE GB free at $STAGING_ROOT; need $NEED for this and 200 left over"; exit 2; }
[ -e "$STAGING_ROOT/.workdir.json" ] || cat > "$STAGING_ROOT/.workdir.json" <<JSON
{"project": "the-finals-outfit", "purpose": "release staging: source copy and upload folders",
 "owner": "Finals outfit release session", "regenerable": true,
 "sourceOfTruth": "E:/Coding/the-finals-outfit/public (re-stage with _docs/release-2026-12-24/stage-local.sh)",
 "created": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"}
JSON
log "staging in $WORK ($FREE GB free), unchanged files: $UNCHANGED"

# 1. Predict the diff from the index alone and gate it, before anything is copied.
if [ ! -e "$G/predicted-diff-$V.json" ]; then
  node $R/tools/predict-diff.mjs "$PREV_PLAN" "$SRC" "$G/predicted-diff-$V.json" > "$G/predict-$V.log" 2>&1 || { log "FAIL predict (predict-$V.log)"; exit 3; }
fi
NEEDED="$G/predicted-diff-$V.paths.txt"
python -I $R/gate.py "$G/predicted-diff-$V.json" > "$G/gate-predicted-$V.log" 2>&1 || { tail -n 20 "$G/gate-predicted-$V.log"; log "GATE FAIL on the prediction: nothing copied"; exit 3; }
git diff --quiet -- $R/expected-lists.tsv || { log "FAIL a new file's size changed since expected-lists.tsv was committed (git diff $R)"; exit 3; }
log "prediction gate pass"

# 2. Unchanged files are not read, so their sizes and dates must say they are still v21's. A hard stop.
LISTING="$G/in-place-$V.json"
if [ "$UNCHANGED" = listed ]; then
  [ -e "$LISTING" ] || python -I scripts/check-in-place.py "$PREV_PLAN" "$SRC" "$(rel r.previous.hashedFrom)" "$LISTING" > "$G/in-place-$V.log" 2>&1 \
    || { log "FAIL listing (in-place-$V.log)"; exit 3; }
  python -I $R/gate.py --listing "$LISTING" > "$G/gate-listing-$V.log" 2>&1 || { tail -n 5 "$G/gate-listing-$V.log"; log "GATE FAIL on the listing"; exit 3; }
  MSG="$(node $R/tools/check-listing.mjs "$PREV_PLAN" "$LISTING" "$NEEDED" 2>&1)" || { log "FAIL edited in place: $MSG"; exit 3; }
  log "$MSG"
fi

# 3. Copy everything the new hosts will hold, in one go: one burst on the hard disk.
COPY="$G/predicted-diff-$V.publish.txt"; [ "$UNCHANGED" = upload ] && COPY="$NEEDED"
[ -z "${DRY_RUN:-}" ] || { log "dry run: would copy $(wc -l < "$COPY") files from E:. Nothing copied"; exit 0; }
if ! grep -q '"copied"' "$G/mirror-$V.log" 2>/dev/null; then
  log "copy from E: ($(wc -l < "$COPY") files)"
  node $R/tools/mirror-source.mjs "$COPY" "$SRC" "$MIRROR/public" > "$G/mirror-$V.log" 2>&1 || { log "FAIL copy (mirror-$V.log)"; exit 4; }
  log "copied $(tail -n 1 "$G/mirror-$V.log")"
fi
MSG="$(check_controls "$MIRROR/public")" || { log "FAIL in the copy: $MSG"; exit 4; }
[ -z "${COPY_ONLY:-}" ] || { log "copy only: E: is no longer needed. Run again without COPY_ONLY to plan and stage"; exit 0; }

# 4. The real plan, then the diff against v21 and the gate. "read" plans from E: itself, hashing every file there.
if [ ! -e "$PLAN" ]; then
  FROM="$MIRROR/public"; ARGS=(--previous "$PREV_PLAN" "$PREV_HOSTS")
  case "$UNCHANGED" in listed) ARGS+=(--unchanged "$LISTING");; read) FROM="$SRC";; upload) ARGS=();; esac
  ASSET_SOURCE_DIR="$FROM" ASSET_PLAN_OUT="$WT/$PLAN" node scripts/stage-assets.mjs "$NAME" --reconstruction-only --auto-shard ${ARGS[@]+"${ARGS[@]}"} \
    > "$G/plan-$V.log" 2>&1 || { log "FAIL plan (plan-$V.log)"; exit 5; }
  log "plan done $(sha256sum "$PLAN" | cut -c1-16)"
fi
[ -e "$G/plan-diff-$V.json" ] || node $OLD_TOOLS/diff-plans.mjs "$PREV_PLAN" "$PLAN" "$G/plan-diff-$V.json" > "$G/plan-diff-$V.log" 2>&1 || { log "FAIL diff"; exit 5; }
REPORT=(); [ "$UNCHANGED" = listed ] && REPORT=("$LISTING")
python -I $R/gate.py "$PLAN" "$G/plan-diff-$V.json" "$UNCHANGED" ${REPORT[@]+"${REPORT[@]}"} > "$G/gate-$V.log" 2>&1; GATE=$?
tail -n 25 "$G/gate-$V.log" | tee -a "$G/$LOG"
[ $GATE -eq 0 ] || { log "GATE FAIL: nothing staged; report to the coordinator"; exit 6; }
SHARDS="$(shards)"

# 5. Is all of it in the copy? A miss means the prediction and the plan disagree: stop, don't read the disk again unasked.
MSG="$(node $R/tools/check-copy.mjs "$PLAN" "$MIRROR/public" 2>&1)" || { log "FAIL $MSG"; exit 6; }
log "$MSG"

# 6. Stage the leaves. Shard 0 (the control) needs the uploaded leaf hosts: run-upload.sh, after the user's go.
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
  [ -e "$C.json" ] || ASSET_SOURCE_DIR="$MIRROR/public" node $R/tools/verify-staged-sample.mjs "$WT" "$PLAN" "$G/stage-$V-shard-00$n.json" 200 "$C.json" > "$C.log" 2>&1 \
    || { log "FAIL verify staged $n"; exit 8; }
done
LEAVES=(); for n in $(seq 1 $((SHARDS - 1))); do LEAVES+=("$(staged $n)"); done
node $R/tools/compare-encoding.mjs "$PREV_STAGED" 3 "${LEAVES[@]}" > "$G/encoding-$V.log" 2>&1 || { log "FAIL unchanged files encode differently from v21: $(cat "$G/encoding-$V.log")"; exit 8; }
log "leaves against v21: $(cat "$G/encoding-$V.log")"
log "local staging done; the upload waits for the user's typed go"
