#!/usr/bin/env bash
# finals-release-stage, the steward's GPU-queue slot (1 Dec 2026): runs stage-local.sh (plan v21, the gate, leaves 1-2
# staged by hard-link). Local only: no upload, nothing live. Queue position 5 (the steward, after the 05:17Z shutdown).
# Written in bash so slot\pause-all.ps1 can record it and resume-all.ps1 relaunch it (slot\RESUME.md, "Writing a new
# waiter"). Launch detached:
#   Invoke-CimMethod Win32_Process Create: "C:\Program Files\Git\bin\bash.exe" -lc "bash <this script> >> <log> 2>&1"
# Start condition (all must hold):
#   1. heavy-kit-apply.done at least as new as heavy-kit-apply.started, and slot/heavy-kit-apply.checked (written by
#      the coordinator after its check of the apply) newer than that .done;
#   2. wuwa-design-measure.done at least as new as its .started, OR past 16:00Z (this session's chosen give-up);
#   3. no other open .started (no .done at least as new; older than 6 h counts as crashed). This also honours the pause:
#      pause-all writes slot/pause.started dated 7 days ahead (negative age, never stale).
# Then the marker, 10 s, and a BACKED OFF .done if a rival claimed meanwhile. The job runs under a 150 min hard stop
# (its process tree is killed), and .done is always written once claimed (EXIT trap). Gives up 2 Dec 09:00Z unclaimed.
S=/e/Coding/_ops/pc-steward/slot
ME=finals-release-stage
WT=/e/Coding/the-finals-outfit/.claude/worktrees/jovial-fermat-65dc6d
GEN=$WT/scripts/generated/release-2026-12-01
STAGE=$WT/_docs/release-2026-12-01/stage-local.sh
WUWA_GIVE_UP=$(date -d 2026-12-01T16:00:00Z +%s)
GIVE_UP=$(date -d 2026-12-02T09:00:00Z +%s)
HARD_STOP_S=$((150 * 60)); POLL=30; TIEBREAK=10; WD_POLL=15
if [ "${TEST:-}" = 1 ]; then   # a dry test against a fake slot folder and a fake job
  S=$TEST_SLOT; GEN=$TEST_SLOT; STAGE=$TEST_STAGE; POLL=0.2; TIEBREAK=0.3; WD_POLL=0.2
  HARD_STOP_S=${TEST_HARD_STOP_S:-60}; GIVE_UP=${TEST_GIVE_UP:-$GIVE_UP}; WUWA_GIVE_UP=${TEST_WUWA_GIVE_UP:-$WUWA_GIVE_UP}
fi
LOG=$GEN/slot-runner.log
mkdir -p "$GEN"
log() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >> "$LOG"; }
now() { date +%s; }
done_after_start() { [ -f "$S/$1.done" ] && [ -f "$S/$1.started" ] && [ ! "$S/$1.done" -ot "$S/$1.started" ]; }
open_others() {
  for s in "$S"/*.started; do
    [ -e "$s" ] || continue
    n=$(basename "$s" .started); [ "$n" = "$ME" ] && continue
    d="$S/$n.done"; [ -f "$d" ] && [ ! "$d" -ot "$s" ] && continue
    [ $(( $(now) - $(stat -c %Y "$s") )) -gt 21600 ] && continue
    echo "$n"
  done
}
blockers() {
  local b=""
  done_after_start heavy-kit-apply || b+="heavy-kit-apply not done; "
  { [ -f "$S/heavy-kit-apply.checked" ] && [ -f "$S/heavy-kit-apply.done" ] && [ "$S/heavy-kit-apply.checked" -nt "$S/heavy-kit-apply.done" ]; } \
    || b+="no coordinator check of the apply yet; "
  done_after_start wuwa-design-measure || [ "$(now)" -ge "$WUWA_GIVE_UP" ] \
    || b+="wuwa-design-measure not done (gives up $(date -u -d @"$WUWA_GIVE_UP" +%H:%M)Z); "
  local o; o=$(open_others | tr '\n' ' '); [ -n "$o" ] && b+="open: $o"
  printf '%s' "$b"
}

log "armed (bash waiter): wuwa give-up $(date -u -d @"$WUWA_GIVE_UP" +%FT%TZ), gives up $(date -u -d @"$GIVE_UP" +%FT%TZ), hard stop ${HARD_STOP_S}s"
said=""
while :; do
  b=$(blockers)
  if [ -n "$b" ]; then
    [ "$b" != "$said" ] && { log "waiting: $b"; said=$b; }
    [ "$(now)" -gt "$GIVE_UP" ] && { log "gave up waiting; nothing started, no marker written"; exit 3; }
    sleep "$POLL"; continue
  fi
  echo "{\"startedAt\":\"$(date -u +%FT%TZ)\",\"by\":\"Finals Light/Heavy session\",\"job\":\"stage-local.sh (plan v21, gate, leaves 1-2)\",\"hardStopMinutes\":$((HARD_STOP_S / 60))}" > "$S/$ME.started"
  sleep "$TIEBREAK"
  r=$(open_others | tr '\n' ' ')
  [ -z "$r" ] && break
  echo "{\"job\":\"$ME\",\"status\":\"BACKED OFF\",\"rivals\":\"$r\",\"finishedAt\":\"$(date -u +%FT%TZ)\"}" > "$S/$ME.done"
  log "backed off for: $r"; said=""
done
log "started"

STATUS=killed; RC=""; T0=$(now); CPID=""; WINPID=""
HS="$GEN/.hardstop-$$"
finish() {
  echo "{\"job\":\"$ME\",\"status\":\"$STATUS\",\"exitCode\":\"$RC\",\"minutes\":$(( ($(now) - T0) / 60 )),\"finishedAt\":\"$(date -u +%FT%TZ)\"}" > "$S/$ME.done"
  log "done marker: $STATUS (exit $RC)"
}
kill_tree() { [ -n "$WINPID" ] && taskkill //PID "$WINPID" //T //F > /dev/null 2>&1; }
trap finish EXIT
trap 'STATUS=killed; kill_tree; exit 1' INT TERM HUP
bash "$STAGE" >> "$LOG" 2>&1 &
CPID=$!
WINPID=$(cat /proc/$CPID/winpid 2> /dev/null)
( end=$(( $(now) + HARD_STOP_S ))
  while kill -0 "$CPID" 2> /dev/null; do
    if [ "$(now)" -ge "$end" ]; then : > "$HS"; taskkill //PID "$WINPID" //T //F > /dev/null 2>&1; break; fi
    sleep "$WD_POLL"
  done ) &
WD=$!
wait "$CPID"; RC=$?
wait "$WD" 2> /dev/null
if [ -e "$HS" ]; then STATUS="hard stop"; rm -f "$HS"; elif [ "$RC" -eq 0 ]; then STATUS=ok; else STATUS=fail; fi
exit 0
