#!/usr/bin/env bash
# Release v22, LOCAL staging only: gather the needed files on the NVMe, plan from there, diff against v21, gate, stage
# the leaves. No upload, nothing live. Git Bash, from anywhere. The user picks where the unchanged files come from:
#   COPY_FROM=hosts [DOWNLOAD_LIMIT=5] bash _docs/release-2026-12-24/stage-local.sh
#       E: is read for 0.66 GB of new files; the other 16.9 GB is downloaded from v21's live hosts, at most
#       DOWNLOAD_LIMIT megabytes per second if given. The download needs the user's own yes.
#   COPY_FROM=disk bash _docs/release-2026-12-24/stage-local.sh
#       Everything is read from E: once (19.2 GB). No download.
# Either way ~37 GB is written to the staging root (STAGING_ROOT). Book the steward's slot first (README.md).
# A rerun continues from the step that failed. Records are never overwritten. DRY_RUN=1 stops before anything is copied.
set -u
LOG=stage-local.log
. "$(dirname "$0")/env.sh"

case "${COPY_FROM:-}" in hosts|disk) ;; *) echo "Say where unchanged files come from: COPY_FROM=hosts (download) or COPY_FROM=disk (read E:). See README.md"; exit 1;; esac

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
INPLACE=()
if [ "$COPY_FROM" = hosts ]; then
  # Files reused from v21 must still be v21's on this PC, or the site would show other bytes than were checked here.
  [ -e "$G/in-place-$V.json" ] || python -I $R/tools/check-in-place.py "$PREV_PLAN" "$G/predicted-diff-$V.paths.txt" "$SRC" "$(rel r.previous.hashedFrom)" \
    "$G/in-place-$V.json" > "$G/in-place-$V.log" 2>&1 || { log "FAIL in-place check (in-place-$V.log)"; exit 3; }
  log "in-place check $(head -n 1 "$G/in-place-$V.log")"
  INPLACE=(--in-place "$G/in-place-$V.json")
fi
python -I $R/gate.py "$G/predicted-diff-$V.json" "${INPLACE[@]}" > "$G/gate-predicted-$V.log" 2>&1 || { tail -n 20 "$G/gate-predicted-$V.log"; log "GATE FAIL on the prediction: nothing copied"; exit 3; }
git diff --quiet -- $R/expected-lists.tsv || { log "FAIL a new file's size changed since expected-lists.tsv was committed (git diff $R)"; exit 3; }
log "prediction gate pass"

# 2. Gather the files: from E: (all of them, or only what v21's hosts can't give), then the download.
LIST="$G/predicted-diff-$V.paths.txt"
if [ "$COPY_FROM" = hosts ]; then
  node -e "
  const fs=require('fs'),plan=require('./$PREV_PLAN'),all=fs.readFileSync('$LIST','utf8').split(/\r?\n/).filter(Boolean),old=p=>plan.nodes[p]&&!plan.controls.includes(p);
  fs.writeFileSync('$G/from-disk-$V.txt',all.filter(p=>!old(p)).join('\n')+'\n'); fs.writeFileSync('$G/from-hosts-$V.txt',all.filter(old).join('\n')+'\n');" || { log "FAIL lists"; exit 4; }
  LIST="$G/from-disk-$V.txt"
fi
[ -z "${DRY_RUN:-}" ] || { log "dry run: would read $(wc -l < "$LIST") files from E:$([ "$COPY_FROM" = hosts ] && echo " and download $(wc -l < "$G/from-hosts-$V.txt")"). Nothing copied"; exit 0; }
log "copy from E: start ($(wc -l < "$LIST") files)"
node $R/tools/mirror-source.mjs "$LIST" "$SRC" "$MIRROR/public" > "$G/mirror-$V.log" 2>&1 || { log "FAIL copy (mirror-$V.log)"; exit 4; }
log "copy from E: done $(tail -n 1 "$G/mirror-$V.log")"
if [ "$COPY_FROM" = hosts ]; then
  log "download start ($(wc -l < "$G/from-hosts-$V.txt") files, limit ${DOWNLOAD_LIMIT:-none} MB/s); progress in fill-$V.log"
  node $R/tools/fill-from-hosts.mjs "$PREV_PLAN" "$(rel "Object.values(r.previous.hosts).join(',')")" "$G/from-hosts-$V.txt" "$MIRROR/public" \
    ${DOWNLOAD_LIMIT:+--limit $DOWNLOAD_LIMIT} >> "$G/fill-$V.log" 2>&1 || { log "FAIL download, rerun to go on: $(tail -n 1 "$G/fill-$V.log")"; exit 4; }
  log "download done $(tail -n 1 "$G/fill-$V.log")"
fi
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
