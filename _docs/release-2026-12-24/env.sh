# Shared by stage-local.sh and run-upload.sh (sourced; Git Bash). Release facts come from release.json.
#   STAGING_ROOT  where the working set goes. Default: the NVMe (C:\work\README.md: regenerable, never the only copy).
#   V             suffix of this attempt's records. A new attempt takes a new one; nothing is ever overwritten.
export MSYS_NO_PATHCONV=1
STAGING_ROOT="${STAGING_ROOT:-C:/work/the-finals-outfit/release-staging}"
STAGING_ROOT="${STAGING_ROOT//\\//}"; STAGING_ROOT="${STAGING_ROOT%/}"
V="${V:-v1}"
R="${RELEASE_RECORD:-_docs/release-2026-12-24}"               # RELEASE_RECORD and RELEASE_OUT: rehearsals only
G="${RELEASE_OUT:-scripts/generated/release-2026-12-24}"
OLD_TOOLS=_docs/release-2026-11-29/tools
WT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -W)"
cd "$WT" || exit 9
mkdir -p "$G"
rel() { node -p "const r=require('./$R/release.json'); $1"; }
NAME="$(rel r.name)"; SRC="$(rel r.source)"
PREV_PLAN="$(rel r.previous.plan)"; PREV_HOSTS="$(rel r.previous.hostsFile)"; PREV_STAGED="$(rel r.previous.stagedManifests)"
WORK="$STAGING_ROOT/$NAME"; MIRROR="$WORK/source"
PLAN="$G/shard-plan-$V.json"
[ -n "$NAME" ] && [ -n "$SRC" ] && [ -n "$PREV_HOSTS" ] || { echo "release.json did not load"; exit 9; }
shards() { node -p "require('./$PLAN').shards.length"; } # new hosts only; the frozen ones are never staged or uploaded
# Nothing uses the last release's plan before its sha256 is checked. A missing one comes back from a kept copy.
MSG="$(node scripts/release-hosts.mjs fetch "$(rel r.previous.name)" "$PREV_PLAN" "$PREV_HOSTS" 2>&1)" || { echo "$MSG" | grep -m1 Error; exit 9; }
log() { echo "$(date -u +%H:%M:%SZ) $*" | tee -a "$G/$LOG"; }
staged() { echo "$WORK/$NAME-reconstruction-00$1"; }
# Do the four index files under $1 have the shas this release is pinned to?
check_controls() {
  node -e "
  const fs=require('fs'),r=require('./$R/release.json'),{createHash}=require('crypto');
  for (const [p,want] of Object.entries(r.controls)) {
    const got=createHash('sha256').update(fs.readFileSync('$1/'+p)).digest('hex');
    if (got!==want) { console.log(p.split('/').pop()+' is '+got.slice(0,16)+', not '+want.slice(0,16)); process.exit(1); }
  } console.log('all four index files match release.json');"
}
