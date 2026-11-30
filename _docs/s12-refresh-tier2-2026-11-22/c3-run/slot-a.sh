#!/usr/bin/env bash
# C3 slot A waiter (1 Dec 2026, PC steward's chain rule). Launched DETACHED by the main-folder session after RUN.md
# steps 1-2 (this folder and drift/v1/extract are in the root): it waits for its turn, then runs RUN.md steps 3-4
# (cohort, then run-v1.sh source -> build -> gpu -> index) as the PC's only heavy job.
#  - Turn: slot/heavy-outfit.done newer than slot/heavy-outfit.started, and no other *.started without a newer .done
#    (a .started older than 6 h without one counts as crashed). Fallback: after 2026-12-01 18:30Z with no
#    heavy-outfit.started at all, it may go once nothing is open. Gives up (no marker) at 2026-12-02 06:00Z.
#  - Writes slot/s12-c3-run.started, re-checks after 10 s (another .started within 10 s of ours: ours is removed and
#    it queues behind), and always writes slot/s12-c3-run.done (result, exits, portsStillOpen) from an EXIT trap.
#  - serve-5174 starts only once the build stage passes (the gpu stage waits up to 10 minutes for it); at the end its
#    tree is killed, then any headless browser started since our .started.
set -u
cd /e/Coding/the-finals-outfit
S=/e/Coding/_ops/pc-steward/slot; C=_docs/s12-refresh-tier2-2026-11-22/c3-run; LOG=$C/slot-a.log
ME=s12-c3-run
now() { date -u +%Y-%m-%dT%H:%M:%SZ; }
say() { echo "$(now) $*" >> $LOG; }
test -f $C/prepare-cohort.mjs -a -d $C/drift/v1/extract || { say "RUN.md steps 1-2 not done"; exit 2; }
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
  if [ -f $S/heavy-outfit.started ]; then
    [ -f $S/heavy-outfit.done ] && [ $S/heavy-outfit.done -nt $S/heavy-outfit.started ] || return 1
  else
    [ "$(date -u +%Y%m%d%H%M)" -ge 202612011830 ] || return 1
  fi
  [ -z "$(open_others)" ]
}
say "waiting (pid $$)"
while :; do
  [ "$(date -u +%Y%m%d%H%M)" -ge 202612020600 ] && { say "GIVE UP: no turn by 2026-12-02 06:00Z"; exit 3; }
  if turn; then
    test ! -e $S/$ME.started || { say "$ME.started exists; not overwriting"; exit 4; }
    printf '{"startedAt":"%s","by":"main-folder session","run":"%s"}\n' "$(now)" "$C/run-v1.sh" > $S/$ME.started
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
    $result $COHORT $RUN "$(now)" $open "$C/run-v1.out" > $S/$ME.done
  say "DONE $result cohort=$COHORT run=$RUN ports=$open"
}
trap finish EXIT
node --import tsx $C/prepare-cohort.mjs > $C/prepare-cohort.out 2>&1; COHORT=$?
say "cohort exit $COHORT"; [ $COHORT = 0 ] || exit 5
OUT=$C/run-v1.out
( bash $C/run-v1.sh > $OUT 2>&1; echo "c3 v1 exit $?" >> $OUT ) &
JOB=$!
while kill -0 $JOB 2>/dev/null; do grep -q "^build exit" $OUT && break; sleep 5; done
if grep -q "^build exit 0" $OUT; then
  node _docs/claude-autonomous-2026-09-25/serve-5174.mjs > $C/serve-5174.log 2>&1 &
  SRV=$!; say "serve-5174 started"
fi
wait $JOB
RUN=$(sed -n 's/^c3 v1 exit //p' $OUT | tail -1); RUN=${RUN:-1}
