#!/usr/bin/env bash
# V8 close item 5, second Codespace: baseline then the four cumulative variants, in Gautham's order, under a hard cap.
set -uo pipefail
S=/home/gautham/.claude/jobs/e3e836c2/tmp/speed
log() { echo "$(date -u +%T) $*" | tee -a $S/run2.log; }
date -u +%s > $S/c2_create_epoch
gh codespace create -R GauthamCodes/coco-labs -b v8/speed-real -m basicLinux32gb --idle-timeout 10m --retention-period 1h --default-permissions > $S/c2_create.log 2>&1
N=$(tail -1 $S/c2_create.log | tr -d '[:space:]'); echo "$N" > $S/c2_name; log "created $N"
# hard cap: delete 44 min after create, whatever happens
( sleep 2640; gh codespace delete -c "$N" --force > /dev/null 2>&1; echo "$(date -u +%T) CAP: deleted $N" >> $S/run2.log ) &
echo $! > $S/c2_guard_pid
avail() { for i in $(seq 1 60); do [ "$(gh codespace list --json name,state --jq ".[]|select(.name==\"$N\")|.state")" = Available ] && return 0; sleep 10; done; return 1; }
avail || { log "never Available"; exit 1; }
log "available"
i=0
for V in none rates rates,navlite rates,navlite,bridgelite2 rates,navlite,bridgelite2,pylite; do
  if [ "$V" != none ]; then
    gh codespace ssh -c "$N" -- "echo $V > /workspaces/coco_variant; rm -f /tmp/coco/control_code /tmp/coco/ready.json" 2>/dev/null || { log "ssh failed before $V"; break; }
    gh codespace stop -c "$N" > /dev/null 2>&1; log "stopped for $V"
    for k in $(seq 1 30); do [ "$(gh codespace list --json name,state --jq ".[]|select(.name==\"$N\")|.state")" = Shutdown ] && break; sleep 5; done
    gh api -X POST "/user/codespaces/$N/start" > /dev/null 2>&1; avail || { log "not Available after start ($V)"; break; }
    log "started with $V"
  fi
  $S/measure_one.sh "$N" "$S/c2_${i}_${V//,/+}" >> $S/run2.log 2>&1 || log "measure failed: $V"
  log "measured $V"
  i=$((i+1))
done
gh codespace delete -c "$N" --force > /dev/null 2>&1; log "deleted $N"
kill "$(cat $S/c2_guard_pid)" 2>/dev/null
date -u +%s > $S/c2_delete_epoch
