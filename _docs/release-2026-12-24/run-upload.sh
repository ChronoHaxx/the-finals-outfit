#!/usr/bin/env bash
# Release v22: UPLOAD. Runs ONLY after the user's own typed go for the release. Git Bash, from anywhere:
#   RELEASE_GO='<the typed words, chat and time>' bash _docs/release-2026-12-24/run-upload.sh
# Uploads the leaves, stages and uploads shard 0 (the control, rewritten with the leaf hosts), then checks every host,
# and every file that stays on v21's hosts (about 18 minutes of small requests: not while the user is playing online).
# The live site doesn't change: it moves only when the release PR merges with the new RECONSTRUCTION_BASE and routes.
# Everything is read from the NVMe copy, so a later local index change can't leak into this release.
# Unchanged files stay on v21's hosts, so this uploads two folders: the control and one leaf of new files.
# STAGING_ROOT and V must be the ones stage-local.sh used.
set -u
LOG=run-upload.log
. "$(dirname "$0")/env.sh"
W="${WRANGLER:-C:/Users/ChronoHax/AppData/Local/npm-cache/_npx/c4e09ea4da0c6ba2/node_modules/wrangler/bin/wrangler.js}"
[ -n "${RELEASE_GO:-}" ] || { echo "Refusing to upload: set RELEASE_GO to the user's typed words, where and when"; exit 1; }
BLOCKED="$(rel "r.blockedBy.join('; ')")"
[ -z "$BLOCKED" ] || { log "FAIL release.json still names a blocker: $BLOCKED"; exit 1; }
grep -q "local staging done" "$G/stage-local.log" 2>/dev/null || { log "FAIL stage-local.sh has not finished"; exit 1; }
[ -e "$W" ] || { log "FAIL no wrangler at $W"; exit 1; }
# npm's global folder has no drive letter here, and wrangler finds its login helper through it, so wrangler alone starts
# in a folder on E:. That folder is no git repository, so no commit is recorded with the upload.
WRANGLER_CWD="${WRANGLER_CWD:-E:/Coding}"
MSG="$(check_controls "$MIRROR/public")" || { log "FAIL in the copy: $MSG"; exit 1; }
log "go: $RELEASE_GO"
BRANCH="$(rel r.pagesBranch)"
SHARDS="$(shards)"; [ "$SHARDS" -ge 2 ] || { log "FAIL no plan at $PLAN"; exit 1; }
LEAF_IDS=$(seq -s, 1 $((SHARDS - 1)))
upload() { # shard
  local L="$G/wrangler-$V-shard-00$1.log"
  grep -aq 'Deployment complete' "$L" 2>/dev/null && { log "shard $1 already uploaded"; return; }
  (cd "$WRANGLER_CWD" && node "$W" pages deploy "$(staged $1)" --project-name the-finals-outfit-assets --branch "$BRANCH$1" --commit-dirty=true) > "$L" 2>&1 \
    || { log "FAIL upload $1 (${L##*/})"; exit 6; }
  log "uploaded $1 $(tr '\r' '\n' < "$L" | grep -ao 'Uploaded [0-9]* files.*' | tail -1)"
}
for n in ${LEAF_IDS//,/ }; do upload $n; done
[ -e "$G/hosts-leaves-$V.json" ] || node $R/tools/write-hosts.mjs "$PLAN" "$G" $V $LEAF_IDS "$G/hosts-leaves-$V.json" || { log "FAIL leaf hosts"; exit 3; }
J="$G/stage-$V-shard-000.json"
if [ ! -s "$J" ]; then
  [ -e "$(staged 0)" ] && { log "FAIL $(staged 0) is left from a stopped run: check it, delete that one folder, rerun"; exit 4; }
  ASSET_SOURCE_DIR="$MIRROR/public" ASSET_SHARD_OUT="$(staged 0)" node scripts/stage-asset-shard.mjs "$PLAN" 0 --gzip-meshes --hosts "$G/hosts-leaves-$V.json" \
    > "$J.part" 2> "$G/stage-$V-shard-000.err" || { log "FAIL stage 0"; exit 4; }
  mv "$J.part" "$J"
  log "staged control 0"
fi
C="$G/staged-sample-$V-shard-000"
[ -e "$C.json" ] || ASSET_SOURCE_DIR="$MIRROR/public" node $R/tools/verify-staged-sample.mjs "$WT" "$PLAN" "$J" 200 "$C.json" > "$C.log" 2>&1 || { log "FAIL verify staged 0"; exit 5; }
upload 0
[ -e "$G/hosts-$V.json" ] || node $R/tools/write-hosts.mjs "$PLAN" "$G" $V "0,$LEAF_IDS" "$G/hosts-$V.json" || { log "FAIL hosts"; exit 7; }

# Every check must pass. Any FAIL ends the script with exit 1 and no "done" line, so nobody points the site at hosts
# that don't serve every file. The uploads stay: immutable previews that nothing uses until the bump.
log "checking the hosts"; sleep 20
FAILED=""
fail() { log "FAIL $1"; FAILED="$FAILED $1;"; }
T="$(date -u +%H%M%S)" # each run of the checks keeps its own records
node scripts/validate-asset-shards.mjs "$PLAN" "$G/hosts-$V.json" "$G/shard-validation-$V-$T.json" --previous "$PREV_PLAN" > "$G/shard-validation-$V-$T.log" 2>&1 && log "repo verifier PASS" || fail "repo verifier"
node -e "const d=require('./$G/plan-diff-$V.json'); console.log([...d.added,...d.changed].join('\n'))" > "$G/verify-list-$V.txt" || fail "verify list"
node $OLD_TOOLS/verify-hosted-files.mjs "$WT" "$PLAN" "$G/hosts-$V.json" "$G/verify-list-$V.txt" "$G/hosted-files-$V-$T.json" > "$G/hosted-files-$V-$T.log" 2>&1 && log "hosted files PASS" || fail "hosted files"
for n in $(seq 0 $((SHARDS - 1))); do
  read -r b s < <(node -p "const h=require('./$G/hosts-$V.json').shards['reconstruction-00$n']; h.baseUrl+' '+h.manifestSha256")
  node $OLD_TOOLS/check-deployment.mjs "$b" "$s" > "$G/check-deployment-$V-00$n-$T.json" 2>&1 && log "deployment $n PASS" || fail "deployment $n"
done
node scripts/asset-shard-config.mjs "$PLAN" "$G/hosts-$V.json" > "$G/settings-$V.json" 2> "$G/settings-$V.err" && log "settings ok" || fail "settings"
# Last, because it is the long one: is every file this release leaves on an earlier host really there? A stopped run goes
# on where it was, so this record keeps its name between runs.
if [ -z "$FAILED" ]; then
  log "checking the reused files: $(node scripts/check-frozen-files.mjs "$PLAN" --estimate)"
  if [ -e "$G/frozen-files-$V.json" ]; then log "reused files already passed"
  else node scripts/check-frozen-files.mjs "$PLAN" "$G/frozen-files-$V.json" ${CHECKS_AT_ONCE:+--at-once $CHECKS_AT_ONCE} >> "$G/frozen-files-$V.log" 2>&1 \
    && log "reused files PASS: $(tail -n 1 "$G/frozen-files-$V.log")" || fail "reused files (rerun to go on; frozen-files-$V.log)"; fi
fi
if [ -n "$FAILED" ]; then
  log "STOPPED: checks failed:$FAILED do NOT bump RECONSTRUCTION_BASE (see the logs above)"
  exit 1
fi
log "done: every check passed. Next, README.md step 4: node scripts/release-hosts.mjs bump $PLAN $G/hosts-$V.json"
