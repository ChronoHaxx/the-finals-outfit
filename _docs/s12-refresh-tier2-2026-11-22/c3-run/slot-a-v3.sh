#!/usr/bin/env bash
# C3 v3 slot A waiter (1 Dec 2026, PC steward's chain rule). slot-a-v2.sh with v3 names (marker s12-c3-v3, folder v3/,
# prepare-cohort-v3.mjs, held-v3.json, run-v3.sh); same body as slot-a.sh (v1), queue position given at launch:
#   bash /e/Coding/the-finals-outfit/_docs/s12-refresh-tier2-2026-11-22/c3-run/slot-a-v3.sh <after-marker> <give-up>
#   <after-marker>  the slot marker name C3 v3 goes after (for example wuwa-measure): its .done must be newer than its
#                   .started, and no other .started may be open (a .started older than 6 h without a newer .done counts
#                   as crashed). It waits while <after-marker>.started does not exist yet.
#   <give-up>       UTC YYYYmmddHHMM; at that time it exits without writing any marker.
#  - Writes slot/s12-c3-v3.started, re-checks after 10 s (another .started within 10 s of ours: ours is removed and it
#    queues behind), and always writes slot/s12-c3-v3.done (result, exits, portsStillOpen) from an EXIT trap.
#  - Runs prepare-cohort-v3.mjs, then run-v3.sh (source, build, gpu, index into the s12-c3-v3 folders). serve-5174 starts
#    only once the build stage passes; at the end its tree is killed, then any headless browser started since our .started.
#  - Logs: v3/slot-a.log, v3/prepare-cohort.out, v3/run-v3.out.
set -u
AFTER=${1:?after-marker}; GIVEUP=${2:?give-up YYYYmmddHHMM}
cd /e/Coding/the-finals-outfit
S=/e/Coding/_ops/pc-steward/slot; C=_docs/s12-refresh-tier2-2026-11-22/c3-run; V=$C/v3
mkdir -p $V; LOG=$V/slot-a.log
ME=s12-c3-v3
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
say() { echo "$(now) $*" >> $LOG; }
test -f $C/prepare-cohort-v3.mjs -a -f $C/held-v3.json -a -f $C/run-v3.sh -a -d $C/drift/v1/extract \
  || { say "v3 files or drift/v1/extract missing (RUN.md steps 1-2 and the v3 section)"; exit 2; }
test ! -e $V/cohort-v3.json || { say "v3/cohort-v3.json exists: v3 already ran"; exit 2; }
open_others() {  # names of other open .started markers (younger than 6 h, no newer .done)
  local s n d
  for s in $S/*.started; do
    [ -e "$s" ] || continue; n=$(basename "$s" .started); [ "$n" = $ME ] && continue
    d=$S/$n.done; [ -f "$d" ] && [ "$d" -nt "$s" ] && continue
    [ $(( $(date +%s) - $(stat -c %Y "$s") )) -gt 21600 ] && continue
    echo "$n"
  done
}
turn() {
  [ -f $S/$AFTER.started ] && [ -f $S/$AFTER.done ] && [ $S/$AFTER.done -nt $S/$AFTER.started ] || return 1
  [ -z "$(open_others)" ]
}
say "waiting (pid $$) after $AFTER, give-up $GIVEUP"
while :; do
  [ "$(date -u +%Y%m%d%H%M)" -ge $GIVEUP ] && { say "GIVE UP: no turn by $GIVEUP"; exit 3; }
  if turn; then
    test ! -e $S/$ME.started || { say "$ME.started exists; not overwriting"; exit 4; }
    printf '{"startedAt":"%s","by":"main-folder session","run":"%s"}\n' "$(now)" "$C/run-v3.sh" > $S/$ME.started
    sleep 10
    rival=$(for n in $(open_others); do [ $(( $(stat -c %Y $S/$n.started) - $(stat -c %Y $S/$ME.started) )) -ge -10 ] && echo $n; done)
    [ -z "$rival" ] && break
    say "rival $rival started within 10 s; queuing behind it"; rm -f $S/$ME.started
  fi
  sleep 60
done
STARTED=$(now); say "STARTED"
COHORT=-1; RUN=-1; SRV=
finish() {
  if [ -n "$SRV" ]; then W=$(cat /proc/$SRV/winpid 2>/dev/null); [ -n "$W" ] && taskkill //PID $W //T //F > /dev/null 2>&1; kill $SRV 2>/dev/null; fi
  powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { \$_.CommandLine -match '--headless' -and \$_.CreationDate -gt [datetime]'$STARTED' } | ForEach-Object { taskkill /PID \$_.ProcessId /T /F | Out-Null }" > /dev/null 2>&1
  sleep 2
  local open; open=$(netstat -ano | grep -cE ":5174 .*LISTENING")
  local result=failed; [ $COHORT = 0 ] && [ $RUN = 0 ] && result=ok
  printf '{"result":"%s","cohortExit":%s,"runExit":%s,"finishedAt":"%s","portsStillOpen":%s,"out":"%s"}\n' \
    $result $COHORT $RUN "$(now)" $open "$V/run-v3.out" > $S/$ME.done
  say "DONE $result cohort=$COHORT run=$RUN ports=$open"
}
trap finish EXIT
node --import tsx $C/prepare-cohort-v3.mjs > $V/prepare-cohort.out 2>&1; COHORT=$?
say "cohort exit $COHORT"; [ $COHORT = 0 ] || exit 5
OUT=$V/run-v3.out
( bash $C/run-v3.sh > $OUT 2>&1; echo "c3 v3 exit $?" >> $OUT ) &
JOB=$!
while kill -0 $JOB 2>/dev/null; do grep -q "^build exit" $OUT && break; sleep 5; done
if grep -q "^build exit 0" $OUT; then
  node _docs/claude-autonomous-2026-09-25/serve-5174.mjs > $V/serve-5174.log 2>&1 &
  SRV=$!; say "serve-5174 started"
fi
wait $JOB
RUN=$(sed -n 's/^c3 v3 exit //p' $OUT | tail -1); RUN=${RUN:-1}
