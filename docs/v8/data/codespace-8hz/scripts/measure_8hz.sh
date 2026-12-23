#!/usr/bin/env bash
# V8 close, the last speed measurement (2026-12-22): LiDAR 8 Hz with a 0.25 s collision-monitor scan limit, in one real
# 2-core Codespace. Adapted from ../../codespace-10hz/scripts/measure_10hz.sh. Gautham's cap: 1 core-hour, self-deleting.
#
#   setsid nohup measure_8hz.sh BRANCH OUT_DIR > OUT_DIR/run.log 2>&1 &
#
# BRANCH = main with `costrates,lidar8` in .devcontainer/Dockerfile, plus only the sshd devcontainer feature (gh
# codespace ssh needs it). Never merged.
#
# The rule, written before the run (Gautham, 2026-12-22). 8 Hz is adopted when all of these hold, with no second run:
#   CI     0 leg-3 aborts in 50 rounds
#   speed  at least 0.60 while driving: teleop and the Nav2 round, each on its own
#   stops  fewer than 84 "invalid source" stops in this Codespace (84 = the 10 Hz run, same steps in the same order)
#
# Three differences from the 10 Hz script; the workload is the same:
#   - speed = simulated seconds / real seconds over the windows that lie FULLY inside the drive (the 10 Hz averages
#     included windows after the robot had parked: PR #120's review). Windows are 5 s instead of 15 s, so more fit.
#   - Nav2's log is read once, with retries (the 10 Hz script's second read came back empty).
#   - it stops at once, and deletes the Codespace, if the image is not running 8 Hz and 0.25 s.
# The control code is read into an environment variable only, never written.
# Exit: 1 not created, 2 never Available, 3 stack never READY, 4 not an 8 Hz image, 5 not reachable from outside.
set -uo pipefail
BRANCH="$1"; OUT="$2"; mkdir -p "$OUT"
W="$(cd "$(dirname "$0")/../../../../.." && pwd)/docker/coco-ros2"
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
CAP_S=1680                                  # 28 min after the create request: 2 cores x 28 min = 0.93 core-hours
log() { echo "$(date -u +%FT%TZ) $*" | tee -a "$OUT/timeline.txt"; }
T0=$(date +%s); log "create request (branch $BRANCH)"
gh codespace create -R GauthamCodes/coco-labs -b "$BRANCH" -m basicLinux32gb --location SouthEastAsia \
  --idle-timeout 10m --retention-period 1h --default-permissions > "$OUT/create.log" 2>&1
N=$(tail -1 "$OUT/create.log" | tr -d '[:space:]')
case "$N" in *[!a-z0-9-]*|'') log "create failed: $(tail -2 "$OUT/create.log" | tr '\n' ' ')"; exit 1;; esac
echo "$N" > "$OUT/name"; log "created $N"
# the guard: its own session, so neither this script nor the agent can stop it
DEADLINE=$((T0 + CAP_S))
# wall-clock loop, not one long sleep: sleep does not count time while the laptop is suspended
setsid bash -c "while [ \$(date +%s) -lt $DEADLINE ]; do sleep 15; done; gh codespace delete -c '$N' --force >/dev/null 2>&1 \
  && echo \"\$(date -u +%FT%TZ) GUARD deleted $N\" >> '$OUT/timeline.txt'" < /dev/null > /dev/null 2>&1 &
echo $! > "$OUT/guard.pid"
left() { echo $((CAP_S - 120 - ($(date +%s) - T0))); }     # stop measuring 2 min before the guard
finish() {
  unset COCO_CODE
  for i in 1 2 3; do gh codespace delete -c "$N" --force > /dev/null 2>&1 && { log "deleted $N"; break; }; sleep 5; done
  sleep 5; log "codespaces total after: $(gh api user/codespaces --jq .total_count 2>/dev/null)"
  log "core-hours upper bound: $(python3 -c "print(round(2*($(date +%s)-$T0)/3600,3))")"
}
trap finish EXIT
sshc() { timeout -k 3 60 gh codespace ssh -c "$N" -- "$@" 2>/dev/null; }
st=""; while [ "$(left)" -gt 0 ]; do
  s=$(gh api "user/codespaces/$N" --jq .state 2>/dev/null); [ "$s" != "$st" ] && { log "state $s"; st=$s; }
  [ "$s" = Available ] && break; sleep 5; done
[ "$st" = Available ] || { log "never Available"; exit 2; }
until sshc 'test -f /tmp/coco/ready.json && test -f /tmp/coco/control_code'; do
  [ "$(left)" -gt 0 ] || { log "stack never READY"; exit 3; }; sleep 10; done
log "stack READY"
sshc 'cat /tmp/coco/stage.json' > "$OUT/stage.json"
sshc 'nproc; grep -m1 "model name" /proc/cpuinfo' > "$OUT/cpu.txt"
for i in 1 2 3; do
  sshc 'ls /opt/coco/v8_*.json; grep -A20 gpu_lidar /opt/coco_ws/install/gazebo_models/share/gazebo_models/urdf/coco_robo2.xacro | grep -m1 -o "<update_rate>[0-9.]*"; grep -o "source_timeout: [0-9.]*" /opt/coco/levels/gen/coco_depot_v1/nav2/nav2_params.yaml | sort | uniq -c' > "$OUT/image_config.txt"
  [ -s "$OUT/image_config.txt" ] && break; sleep 5
done
grep -q '<update_rate>8$' "$OUT/image_config.txt" && grep -q 'source_timeout: 0.25$' "$OUT/image_config.txt" \
  || { log "the image is not 8 Hz / 0.25 s: $(tr '\n' ' ' < "$OUT/image_config.txt")"; exit 4; }
B="wss://${N}-8765.app.github.dev"; G="wss://${N}-8766.app.github.dev/ws"
# The run of 2026-12-22 measured nothing: every connection from outside was refused at once ("could not open"), and the
# output of this command had been thrown away. So now its words are kept, and a real /clock message has to arrive
# through the forwarded port before anything is timed.
ok=""
for i in $(seq 1 12); do
  v=$(gh codespace ports visibility 8765:public 8766:public -c "$N" 2>&1); log "ports public, try $i: ${v:-ok}"
  sleep 8
  timeout -k 3 30 node "$W/rtf_remote.mjs" "$B" "$OUT/probe.json" --seconds 5 --window 5 > /dev/null 2>&1
  grep -qE '"clock_msgs": [1-9]' "$OUT/probe.json" && { ok=1; break; }
  gh codespace ports -c "$N" --json sourcePort,visibility > "$OUT/ports.json" 2>&1
  [ "$(left)" -gt 300 ] || break
done
[ -n "$ok" ] || { log "the ports never opened from outside"; exit 5; }
log "connected from outside"
COCO_CODE="$(sshc 'cat /tmp/coco/control_code' | tr -d '[:space:]')"; export COCO_CODE
log "idle"
timeout -k 3 90 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_idle.json" --seconds 30 --window 5 > /dev/null 2>&1
log "Nav2 round from the start pose"
timeout -k 3 150 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_nav.json" --seconds 75 --window 5 > /dev/null 2>&1 & R=$!
timeout -k 3 "$(( $(left) < 360 ? $(left) : 360 ))" node "$W/drive_load.mjs" "$G" "$OUT/drive_nav.json" --code-env COCO_CODE --round 1 > "$OUT/drive_nav.log" 2>&1
wait $R
log "teleop"
timeout -k 3 120 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_teleop.json" --seconds 45 --window 5 > /dev/null 2>&1 & R=$!
( sleep 15; sshc 'top -b -n 2 -d 10 -w 512 -c' | awk '/^top -/{n++} n==2' > "$OUT/top_teleop.txt" ) & P=$!
timeout -k 3 150 node "$W/drive_load.mjs" "$G" "$OUT/drive_teleop.json" --code-env COCO_CODE --teleop 55 > "$OUT/drive_teleop.log" 2>&1
wait $R $P
unset COCO_CODE
for i in 1 2 3; do
  sshc 'l=/tmp/coco/nav.log; echo "invalid_source_stops $(grep -c "Robot to stop due to invalid source" $l)"; echo "progress_failures $(grep -c "Failed to make progress" $l)"; echo "nav_log_lines $(wc -l < $l)"; date -u +"read_at %FT%TZ"' > "$OUT/nav_log_counts.txt"
  grep -q '^nav_log_lines [1-9]' "$OUT/nav_log_counts.txt" && break; sleep 5
done
log "measured"
python3 - "$OUT" <<'PY'
import datetime as D, json, os, sys
o = sys.argv[1]
def j(f):
    try: return json.load(open(os.path.join(o, f)))
    except Exception: return None
def t(f):
    p = os.path.join(o, f); return open(p).read().strip() if os.path.exists(p) else None
utc = lambda s: D.datetime.fromisoformat(s.replace('Z', '+00:00'))
def speed(rtf, drive):
    """simulated / real seconds over the windows fully inside the drive"""
    if not rtf or not drive or not drive.get('drive_ended_utc'): return None
    a, b = utc(drive['drive_started_utc']), utc(drive['drive_ended_utc'])
    w = [x for x in rtf['windows'] if x['rtf'] is not None and utc(x['end_utc']) <= b
         and utc(x['end_utc']) - D.timedelta(seconds=rtf['window_s']) >= a]
    return {'speed': round(sum(x['sim_s'] for x in w) / sum(x['wall_s'] for x in w), 3) if w else None,
            'windows_used': [x['rtf'] for x in w], 'windows_all': rtf['rtf'], 'drive_s': round((b - a).total_seconds(), 1)}
idle, nav, tel = j('rtf_idle.json'), j('drive_nav.json') or {}, j('drive_teleop.json') or {}
counts = dict(l.split(' ', 1) for l in (t('nav_log_counts.txt') or '').splitlines() if ' ' in l)
s = {'rtf_idle': idle and idle['rtf'], 'nav': speed(j('rtf_nav.json'), nav), 'teleop': speed(j('rtf_teleop.json'), tel),
     'nav_legs': f"{nav.get('legs_succeeded')}/{nav.get('legs_total')}",
     'nav_leg_status': [l.get('status') for l in nav.get('legs', [])], 'nav_leg_s': [l.get('seconds') for l in nav.get('legs', [])],
     'teleop_path_m': (tel.get('teleop') or {}).get('path_m'), 'nav_log': counts,
     'image_config': t('image_config.txt'), 'cpu': t('cpu.txt')}
json.dump(s, open(os.path.join(o, 'summary.json'), 'w'), indent=1); print(json.dumps(s))
PY
