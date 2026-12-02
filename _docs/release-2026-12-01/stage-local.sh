#!/usr/bin/env bash
# Release v21 (1 Dec 2026), LOCAL staging only: plan v21, diff against v20, gate, then stage leaves 1-2 by hard-linking
# v20's folders. No upload, nothing live. Git Bash, from the worktree root. Each step writes a new file or folder and
# refuses to overwrite, so a rerun after a failure starts from the failed step (delete nothing; use a -v2 name instead).
# Starts only after: 602's Heavy kit apply (active 3d495267...), the coordinator's check of it, the steward's disk slot.
set -u
export MSYS_NO_PATHCONV=1
WT='E:\Coding\the-finals-outfit\.claude\worktrees\jovial-fermat-65dc6d'
cd "E:/Coding/the-finals-outfit/.claude/worktrees/jovial-fermat-65dc6d" || exit 9
V=v1
G=scripts/generated/release-2026-12-01
D="$WT\\scripts\\generated\\release-2026-12-01"
T=_docs/release-2026-11-29/tools
SRC='E:\Coding\the-finals-outfit\public'
ROOT_GEN='E:\Coding\the-finals-outfit\scripts\generated'
U="$ROOT_GEN\\release-2026-12-01\\_assets-upload"
P="$ROOT_GEN\\release-2026-11-29\\_assets-upload\\v20-release-20261129-reconstruction-00"
V20_PLAN="$ROOT_GEN\\release-2026-11-29\\shard-plan-v1.json"
NAME=v21-release-20261201
mkdir -p $G
log() { echo "$(date -u +%H:%M:%SZ) $*" | tee -a $G/stage-local.log; }

# 0. The active index must be the post-kit one, and Heavy must be in it (it ships with #144).
ACTIVE=$(sha256sum "E:/Coding/the-finals-outfit/public/models/reconstructed-assemblies-v1/assets.json" | cut -c1-16)
[ "$ACTIVE" = "3d4952676d27c5d9" ] || { log "FAIL active is $ACTIVE, not 3d4952676d27c5d9 (the post-kit index)"; exit 2; }
log "active $ACTIVE ok"

# 1. Plan (reads ~16 GB of public/models).
if [ ! -e $G/shard-plan-$V.json ]; then
  log "plan start"
  ASSET_SOURCE_DIR="$SRC" ASSET_PLAN_OUT="$D\\shard-plan-$V.json" node scripts/stage-assets.mjs $NAME --reconstruction-only --auto-shard \
    > $G/plan-$V.log 2>&1 || { log "FAIL plan (see plan-$V.log)"; exit 3; }
  log "plan done $(sha256sum $G/shard-plan-$V.json | cut -c1-16)"
fi

# 2. Diff against v20 and gate.
[ -e $G/plan-diff-$V.json ] || node $T/diff-plans.mjs "$V20_PLAN" "$D\\shard-plan-$V.json" "$D\\plan-diff-$V.json" > $G/plan-diff-$V.log 2>&1 \
  || { log "FAIL diff"; exit 4; }
python -I _docs/release-2026-12-01/gate.py $G/shard-plan-$V.json $G/plan-diff-$V.json > $G/gate-$V.log 2>&1
GATE=$?; tail -n 25 $G/gate-$V.log >> $G/stage-local.log
[ $GATE -eq 0 ] || { log "GATE FAIL: nothing staged; report to the coordinator"; exit 5; }
log "gate pass"

# 3. Stage leaves 1 and 2 (shard 0, the control, needs the uploaded leaf hosts: run-upload.sh, after the user's yes).
for n in 1 2; do
  OUT="$U\\$NAME-reconstruction-00$n"
  [ -e $G/stage-$V-shard-00$n.json ] && { log "leaf $n already staged"; continue; }
  ASSET_SOURCE_DIR="$SRC" ASSET_SHARD_OUT="$OUT" node $T/stage-asset-shard-reuse.mjs "$WT" "$D\\shard-plan-$V.json" $n --gzip-meshes \
    --reuse "${P}0" --reuse "${P}1" --reuse "${P}2" > $G/stage-$V-shard-00$n.json 2> $G/stage-$V-shard-00$n.err \
    || { log "FAIL stage $n"; exit 6; }
  ASSET_SOURCE_DIR="$SRC" node $T/verify-staged-sample.mjs "$WT" "$D\\shard-plan-$V.json" "$D\\stage-$V-shard-00$n.json" 25 \
    "$D\\staged-sample-$V-shard-00$n.json" > $G/staged-sample-$V-shard-00$n.log 2>&1 || { log "FAIL verify staged $n"; exit 7; }
  log "staged leaf $n: $(node -e "const s=require('./$G/stage-$V-shard-00$n.json');console.log(s.linkedFromPrevious,'linked',s.encodedFresh,'fresh')")"
done
log "local staging done; the upload waits for the user's typed yes"
