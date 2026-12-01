#!/usr/bin/env bash
# Release v21 (1 Dec 2026): UPLOAD. Runs ONLY after the user's typed yes for the release (in the coordinator's chat,
# relayed with their words). Uploads leaves 1-2 (staged by stage-local.sh), stages and uploads shard 0 (the control,
# rewritten with the leaf hosts), then verifies every host. Live is untouched: the site changes only when #144 merges
# with the new RECONSTRUCTION_BASE and routes (written from settings-v1.json afterwards). Git Bash, from the worktree.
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
W='C:\Users\ChronoHax\AppData\Local\npm-cache\_npx\c4e09ea4da0c6ba2\node_modules\wrangler\bin\wrangler.js'
NAME=v21-release-20261201
log() { echo "$(date -u +%H:%M:%SZ) $*" | tee -a $G/run-upload.log; }
host() { tr '\r' '\n' < "$1" | grep -ao 'https://[0-9a-f]\{8\}\.the-finals-outfit-assets\.pages\.dev' | head -1; }
grep -q "local staging done" $G/stage-local.log || { log "FAIL stage-local.sh has not finished"; exit 1; }
# Shard 0 is staged from the live public/models, so it must still be the index v21 was planned from. 602 holds the v22
# applies (S12 C3, re-convert) until this script prints "done" (coordinator, 1 Dec); refuse if one landed early.
ACTIVE=$(sha256sum "E:/Coding/the-finals-outfit/public/models/reconstructed-assemblies-v1/assets.json" | cut -c1-16)
[ "$ACTIVE" = "3d4952676d27c5d9" ] || { log "FAIL active is $ACTIVE, not 3d4952676d27c5d9 (v21's index): stop, tell the coordinator"; exit 1; }
upload() { # shard
  [ -e $G/wrangler-$V-shard-00$1.log ] && [ -n "$(host $G/wrangler-$V-shard-00$1.log)" ] && { log "shard $1 already uploaded"; return; }
  node "$W" pages deploy "$U\\$NAME-reconstruction-00$1" --project-name the-finals-outfit-assets --branch rel-1201-shard-00$1 \
    --commit-dirty=true > $G/wrangler-$V-shard-00$1.log 2>&1 || { log "FAIL upload $1"; exit 6; }
  log "uploaded $1 $(host $G/wrangler-$V-shard-00$1.log) $(tr '\r' '\n' < $G/wrangler-$V-shard-00$1.log | grep -ao 'Uploaded [0-9]* files.*' | tail -1)"
}
for n in 1 2; do upload $n; done
H1="$(host $G/wrangler-$V-shard-001.log)/"; H2="$(host $G/wrangler-$V-shard-002.log)/"
[ ${#H1} -gt 20 ] && [ ${#H2} -gt 20 ] || { log "FAIL host parse"; exit 2; }
[ -e $G/hosts-leaves-$V.json ] || node -e "
const fs=require('fs'),p='$G/',{createHash}=require('crypto');
const plan=JSON.parse(fs.readFileSync(p+'shard-plan-$V.json','utf8'));
const m=n=>JSON.parse(fs.readFileSync(p+'stage-$V-shard-00'+n+'.json','utf8')).manifestSha256, at=new Date().toISOString();
fs.writeFileSync(p+'hosts-leaves-$V.json', JSON.stringify({planSha256:createHash('sha256').update(JSON.stringify(plan)).digest('hex'),shards:{
 'reconstruction-001':{immutable:true,baseUrl:'$H1',manifestSha256:m(1),recordedAt:at},
 'reconstruction-002':{immutable:true,baseUrl:'$H2',manifestSha256:m(2),recordedAt:at}}},null,2)+'\n');" || { log "FAIL leaves json"; exit 3; }
if [ ! -e $G/stage-$V-shard-000.json ]; then
  ASSET_SOURCE_DIR="$SRC" ASSET_SHARD_OUT="$U\\$NAME-reconstruction-000" node $T/stage-asset-shard-reuse.mjs "$WT" "$D\\shard-plan-$V.json" 0 \
    --gzip-meshes --hosts "$D\\hosts-leaves-$V.json" --reuse "${P}0" --reuse "${P}1" --reuse "${P}2" \
    > $G/stage-$V-shard-000.json 2> $G/stage-$V-shard-000.err || { log "FAIL stage 0"; exit 4; }
  ASSET_SOURCE_DIR="$SRC" node $T/verify-staged-sample.mjs "$WT" "$D\\shard-plan-$V.json" "$D\\stage-$V-shard-000.json" 25 \
    "$D\\staged-sample-$V-shard-000.json" > $G/staged-sample-$V-shard-000.log 2>&1 || { log "FAIL verify staged 0"; exit 5; }
  log "staged control 0"
fi
upload 0
H0="$(host $G/wrangler-$V-shard-000.log)/"; [ ${#H0} -gt 20 ] || { log "FAIL host parse 0"; exit 7; }
node -e "
const fs=require('fs'),p='$G/'; const h=JSON.parse(fs.readFileSync(p+'hosts-leaves-$V.json','utf8'));
const m=JSON.parse(fs.readFileSync(p+'stage-$V-shard-000.json','utf8')).manifestSha256;
h.shards={'reconstruction-000':{immutable:true,baseUrl:'$H0',manifestSha256:m,recordedAt:new Date().toISOString()},...h.shards};
fs.writeFileSync(p+'hosts-$V.json', JSON.stringify(h,null,2)+'\n');" || { log "FAIL hosts json"; exit 8; }
log "verify hosts"; sleep 20
# Every check below must pass. Any FAIL ends the script with exit 1 and NO "done" line, so nobody bumps
# RECONSTRUCTION_BASE onto hosts that don't serve every file (the steward's review, 1 Dec). The uploads stay; they are
# immutable preview deployments that nothing points at until the bump.
FAILED=""
fail() { log "FAIL $1"; FAILED="$FAILED $1;"; }
node scripts/validate-asset-shards.mjs "$D\\shard-plan-$V.json" "$D\\hosts-$V.json" "$D\\shard-validation-$V.json" > $G/shard-validation-$V.log 2>&1 && log "repo verifier PASS" || fail "repo verifier"
node -e "const d=require('./$G/plan-diff-$V.json'); console.log([...d.added,...d.changed].join('\n'))" > $G/verify-list-$V.txt || fail "verify list"
node $T/verify-hosted-files.mjs "$WT" "$D\\shard-plan-$V.json" "$D\\hosts-$V.json" "$D\\verify-list-$V.txt" "$D\\hosted-files-$V.json" > $G/hosted-files-$V.log 2>&1 && log "hosted files PASS" || fail "hosted files"
for n in 0 1 2; do b=$(node -e "console.log(require('./$G/hosts-$V.json').shards['reconstruction-00$n'].baseUrl)"); s=$(node -e "console.log(require('./$G/hosts-$V.json').shards['reconstruction-00$n'].manifestSha256)"); node $T/check-deployment.mjs "$b" "$s" > $G/check-deployment-$V-00$n.json 2>&1 && log "deployment $n PASS" || fail "deployment $n"; done
node scripts/asset-shard-config.mjs "$D\\shard-plan-$V.json" "$D\\hosts-$V.json" > $G/settings-$V.json 2> $G/settings-$V.err && log "settings ok" || fail "settings"
if [ -n "$FAILED" ]; then
  log "STOPPED: checks failed:$FAILED do NOT bump RECONSTRUCTION_BASE; #144 stays out (see the logs above)"
  exit 1
fi
log "done: every check passed. Next: (1) message 602 and the coordinator that v21 is uploaded (their v22 applies may start); (2) once #150 is on main, merge main into #144, then write settings build.VITE_RECONSTRUCTION_ROUTES into src/data/reconstruction-routes.json and the RECONSTRUCTION_BASE line in deploy.yml, and merge #144 only when CLEAN with green CI on that head"
