#!/usr/bin/env bash
# The steward's order (29 Nov, 16:0x UTC): tiger, then the G1 apply (602), then the G2 captures, then the Heavy apply.
# 1. Wait for s12-tiger.done, newer than s12-tiger.started. None by 17:00 UTC: exit 3, start nothing (ask the steward).
# 2. Wait for the G1 apply to end: g1-apply.done newer than s12-tiger.done, or (the README's quiet rule) the active
#    index no longer b5327514 and neither it nor the publish folders touched for 3 minutes. Not ended by 18:30 UTC:
#    exit 4, start nothing (ask the steward).
# 3. Run the G2 slot (run_captures.mjs MODE=g2: its own 2-minute quiet guard, markers archetypes-g2.*, self-stop).
SLOT=E:/Coding/_ops/pc-steward/slot
A=E:/Coding/the-finals-outfit/public/models/reconstructed-assemblies-v1/assets.json
PUB=E:/Coding/the-finals-outfit/public/models/reconstructed-archetypes-v1
HERE="$(cd "$(dirname "$0")" && pwd)"
now() { date -u +%H:%M:%S; }
mt() { stat -c %Y "$1" 2>/dev/null || echo 0; }
t17=$(date -u -d "17:00" +%s); t1830=$(date -u -d "18:30" +%s)
TS=$(mt $SLOT/s12-tiger.started)
echo "$(now) step 1: waiting for s12-tiger.done newer than s12-tiger.started ($TS); deadline 17:00 UTC"
while :; do
  [ -f $SLOT/s12-tiger.done ] && [ "$(mt $SLOT/s12-tiger.done)" -ge "$TS" ] && break
  [ "$(date +%s)" -ge "$t17" ] && { echo "$(now) DEADLINE: no s12-tiger.done by 17:00 UTC; G2 not started"; exit 3; }
  sleep 30
done
TD=$(mt $SLOT/s12-tiger.done)
echo "$(now) s12-tiger.done seen; step 2: waiting for the G1 apply (g1-apply.done, or index moved + 3 quiet min); hard stop 18:30 UTC"
while :; do
  if [ -f $SLOT/g1-apply.done ] && [ "$(mt $SLOT/g1-apply.done)" -ge "$TD" ]; then echo "$(now) g1-apply.done seen"; break; fi
  sha=$(sha256sum "$A" | cut -c1-16)
  last=$(stat -c %Y "$A" $PUB $PUB/meshes $PUB/coverage | sort -n | tail -1)
  if [ "$sha" != "b5327514c0100e51" ] && [ $(( $(date +%s) - last )) -ge 180 ]; then
    # A fresh g1-apply.started with no .done is an apply that may have stopped half-way: don't capture over it.
    if [ ! -f $SLOT/g1-apply.started ] || [ "$(mt $SLOT/g1-apply.started)" -lt "$TD" ]; then
      echo "$(now) active index $sha, untouched for 3 minutes; G1 apply taken as ended"; break
    fi
  fi
  [ "$(date +%s)" -ge "$t1830" ] && { echo "$(now) HARD STOP: G1 apply not ended by 18:30 UTC (index $sha); G2 not started"; exit 4; }
  sleep 30
done
echo "$(now) active index $(sha256sum "$A" | cut -c1-16); starting the G2 slot"
cd "$HERE" && MODE=g2 node run-slot.mjs 2>&1 | grep -vE "^\s+\[(g2|overlay|vite)\]"
