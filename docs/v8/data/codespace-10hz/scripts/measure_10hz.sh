#!/usr/bin/env bash
# V8 close (2026-12-22): one self-contained real-Codespace measurement of the LiDAR 10 Hz image (PR #119), so a paused
# agent session can neither lose the run nor leave a Codespace running. Gautham's cap: 30 min, about 1 core-hour.
#
#   setsid nohup measure_10hz.sh BRANCH OUT_DIR > OUT_DIR/run.log 2>&1 &
#
# BRANCH = main + only the sshd devcontainer feature (gh codespace ssh needs it; main's image has no SSH server).
# 1. creates the Codespace (2-core), and at once a detached guard that deletes it 28 min after the create request;
# 2. waits for COCO's stack (READY), makes 8765/8766 public;
# 3. idle RTF 30 s; the Nav2 round from the start pose with RTF during it; teleop 55 s (0.25 m/s, gentle left turn)
#    with RTF and one top snapshot during it; RTF over the read-only bridge, as a visitor's browser sees it;
# 4. reads the collision monitor's "invalid source" stops from Nav2's log and the LiDAR rate the image runs;
# 5. deletes the Codespace and checks the account's total is 0.
# The control code is read into an environment variable only, never written; every output is checked for it.
set -uo pipefail
BRANCH="$1"; OUT="$2"; mkdir -p "$OUT"
W="$(cd "$(dirname "$0")/../../../../.." && pwd)/docker/coco-ros2"
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
CAP_S=1680                                  # 28 min after the create request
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
  gh codespace delete -c "$N" --force > /dev/null 2>&1 && log "deleted $N"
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
sshc 'ls /opt/coco/v8_*.json; grep -A20 gpu_lidar /opt/coco_ws/install/gazebo_models/share/gazebo_models/urdf/coco_robo2.xacro | grep -m1 -o "<update_rate>[0-9.]*"; grep -o "source_timeout: [0-9.]*" /opt/coco/levels/gen/coco_depot_v1/nav2/nav2_params.yaml | sort | uniq -c' > "$OUT/image_config.txt"
gh codespace ports visibility 8765:public 8766:public -c "$N" > /dev/null 2>&1; sleep 8
COCO_CODE="$(sshc 'cat /tmp/coco/control_code' | tr -d '[:space:]')"; export COCO_CODE
B="wss://${N}-8765.app.github.dev"; G="wss://${N}-8766.app.github.dev/ws"
log "idle"
timeout -k 3 90 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_idle.json" --seconds 30 --window 15 > /dev/null 2>&1
log "Nav2 round from the start pose"
timeout -k 3 150 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_nav.json" --seconds 75 --window 15 > /dev/null 2>&1 & R=$!
timeout -k 3 "$(( $(left) < 360 ? $(left) : 360 ))" node "$W/drive_load.mjs" "$G" "$OUT/drive_nav.json" --code-env COCO_CODE --round 1 > "$OUT/drive_nav.log" 2>&1
wait $R
log "teleop"
timeout -k 3 120 node "$W/rtf_remote.mjs" "$B" "$OUT/rtf_teleop.json" --seconds 45 --window 15 > /dev/null 2>&1 & R=$!
( sleep 15; sshc 'top -b -n 2 -d 10 -w 512 -c' | awk '/^top -/{n++} n==2' > "$OUT/top_teleop.txt" ) & P=$!
timeout -k 3 150 node "$W/drive_load.mjs" "$G" "$OUT/drive_teleop.json" --code-env COCO_CODE --teleop 55 > "$OUT/drive_teleop.log" 2>&1
wait $R $P
unset COCO_CODE
sshc "grep -c 'Robot to stop due to invalid source' /tmp/coco/nav.log || true" > "$OUT/cm_stops.txt"
sshc "grep -c 'Failed to make progress' /tmp/coco/nav.log || true" > "$OUT/progress_failures.txt"
log "measured"
python3 - "$OUT" <<'PY'
import json, os, sys
o = sys.argv[1]
def j(f):
    try: return json.load(open(os.path.join(o, f)))
    except Exception: return None
def w(f): d = j(f); return [x['rtf'] for x in d['windows']] if d and 'windows' in d else None
def t(f):
    p = os.path.join(o, f); return open(p).read().strip() if os.path.exists(p) else None
nav, tel = j('drive_nav.json') or {}, j('drive_teleop.json') or {}
s = {'rtf_idle': w('rtf_idle.json'), 'rtf_nav': w('rtf_nav.json'), 'rtf_teleop': w('rtf_teleop.json'),
     'nav_legs': f"{nav.get('legs_succeeded')}/{nav.get('legs_total')}", 'nav_leg_status': [l.get('status') for l in nav.get('legs', [])],
     'teleop_path_m': (tel.get('teleop') or {}).get('path_m'), 'collision_monitor_stops': t('cm_stops.txt'),
     'progress_failures': t('progress_failures.txt'), 'image_config': t('image_config.txt'), 'cpu': t('cpu.txt')}
json.dump(s, open(os.path.join(o, 'summary.json'), 'w'), indent=1); print(json.dumps(s))
PY
