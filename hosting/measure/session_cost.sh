#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
#
# V6.1: what ONE hosted session costs: the coco-ros2 image's own entrypoint, run natively under the
# image's software rendering (Xvfb + Mesa llvmpipe, LIBGL_ALWAYS_SOFTWARE=1: a server has no GPU),
# inside a cgroup with a CPU quota, as `docker run --cpus` sets one. Records the time to READY,
# Gazebo's real-time factor idle and while one visitor drives Nav2 goals (visitor_load.mjs), the CPU
# the session used and its peak memory.
#
#   hosting/measure/session_cost.sh QUOTA_PERCENT OUTDIR      # 150 = 1.5 cores; 0 = no quota
#
# Needs (env): COCO_NATIVE (a dir holding opt_coco/ = the image's /opt/coco and opt_coco_ws/ = its
# overlay, built as docs/v6/HOSTING.md §Measurement says), XVFB_BIN (a user-space Xvfb), FXB_ROOT
# (user-space foxglove_bridge). Runs ONE simulator; refuses if another Gazebo is running.
set -o pipefail
QUOTA=${1:?quota percent (150 = 1.5 cores, 0 = none)}
OUT=${2:?outdir}
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
: "${COCO_NATIVE:?}" "${XVFB_BIN:?}" "${FXB_ROOT:?}"
IDLE_S=${IDLE_S:-60}
LOAD_S=${LOAD_S:-120}
DOMAIN=${ROS_DOMAIN_ID:-79}
mkdir -p "$OUT"
OUT=$(cd "$OUT" && pwd)

if pgrep -f 'gz sim' >/dev/null || pgrep -f 'gzserver' >/dev/null; then
  echo "another Gazebo is running; refusing (never two simulators)" >&2; exit 3
fi

# The measured entrypoint = the committed one with paths only substituted (diff kept as evidence).
ENTRY="$OUT/coco-ros2.measured"
sed -e "s|^COCO=/opt/coco$|COCO=$COCO_NATIVE/opt_coco|" \
    -e "s|source /opt/coco_ws/install/setup.bash|source $COCO_NATIVE/opt_coco_ws/install/setup.bash; export AMENT_PREFIX_PATH=$FXB_ROOT/opt/ros/jazzy:\$AMENT_PREFIX_PATH LD_LIBRARY_PATH=$FXB_ROOT/opt/ros/jazzy/lib:\$LD_LIBRARY_PATH|" \
    -e "s|start xvfb Xvfb |start xvfb $XVFB_BIN |" \
    ${RENDER_GPU:+-e "s|^  start xvfb .*|  : # RENDER_GPU: the host's display and GPU instead of Xvfb|" -e "s|^  export DISPLAY=:99|  export DISPLAY=$RENDER_GPU|" -e "s|^  wait_for \"Xvfb up\".*||"} \
    "$REPO/docker/coco-ros2/entrypoint.sh" > "$ENTRY"
chmod +x "$ENTRY"
diff "$REPO/docker/coco-ros2/entrypoint.sh" "$ENTRY" > "$OUT/entrypoint.diff"
[ -z "$RENDER_GPU" ] && test -e /tmp/.X11-unix/X99 && { echo "display :99 is in use" >&2; exit 3; }

UNIT="coco-session-q${QUOTA}-$$"
PROPS=(-p MemoryMax=8G -p MemorySwapMax=0)
[ "$QUOTA" != 0 ] && PROPS+=(-p "CPUQuota=${QUOTA}%")
export ROS_DOMAIN_ID=$DOMAIN RMW_IMPLEMENTATION=rmw_cyclonedds_cpp GZ_IP=127.0.0.1 GZ_VERSION=harmonic \
  COCO_LOG_DIR="$OUT/logs" \
  CYCLONEDDS_URI="<CycloneDDS><Domain><General><Interfaces><NetworkInterface name='lo' multicast='true'/></Interfaces></General></Domain></CycloneDDS>"
unset DISPLAY WAYLAND_DISPLAY
if [ -z "$RENDER_GPU" ]; then export LIBGL_ALWAYS_SOFTWARE=1 __GLX_VENDOR_LIBRARY_NAME=mesa; unset XAUTHORITY
else export XAUTHORITY=${XAUTHORITY_GPU:-/run/user/$(id -u)/gdm/Xauthority}; fi   # RENDER_GPU=:1 measures the GPU case
mkdir -p "$OUT/logs"
T0=$(date +%s.%N)
PIN=()
[ -n "${CPUSET:-}" ] && PIN=(taskset -c "$CPUSET")   # CPUSET=0-3 pins like docker --cpuset-cpus (no CFS quota)
systemd-run --user --scope -q --unit="$UNIT" "${PROPS[@]}" "${PIN[@]}" "$ENTRY" --level depot > "$OUT/stack.log" 2>&1 &
sleep 2
CG=/sys/fs/cgroup$(systemctl --user show -p ControlGroup --value "$UNIT.scope")
stop_all() {
  systemctl --user stop "$UNIT.scope" 2>/dev/null
  bash -c "source /opt/ros/jazzy/setup.bash; ROS_DOMAIN_ID=$DOMAIN ros2 daemon stop" >/dev/null 2>&1
}
trap stop_all EXIT

READY=null
for _ in $(seq 1 900); do
  [ -f "$OUT/logs/ready.json" ] && [ -s "$OUT/logs/control_code" ] && { READY=$(python3 -c "print(round($(date +%s.%N)-$T0,1))"); break; }
  systemctl --user is-active -q "$UNIT.scope" || break
  sleep 1
done
echo "ready_s=$READY"

# shellcheck disable=SC1091
source /opt/ros/jazzy/setup.bash
WORLD=$(python3 -c "import json;print(json.load(open('$OUT/logs/ready.json'))['id'])" 2>/dev/null)
stats_once() { timeout 15 gz topic -e -n 1 -t "/world/$WORLD/stats" 2>/dev/null; }
sample() {  # name seconds -> json line: rtf over the window (sim time / wall time), cpu cores, mem
  local name=$1 secs=$2 s0 s1 w0 w1 c0 c1
  w0=$(date +%s.%N); s0=$(stats_once); c0=$(awk '/usage_usec/{print $2}' "$CG/cpu.stat")
  sleep "$secs"
  w1=$(date +%s.%N); s1=$(stats_once); c1=$(awk '/usage_usec/{print $2}' "$CG/cpu.stat")
  python3 - "$name" "$w0" "$w1" "$c0" "$c1" "$CG" <<EOF
import json, re, sys
name, w0, w1, c0, c1, cg = sys.argv[1], *map(float, sys.argv[2:6]), sys.argv[6]
def simt(txt):
    m = re.search(r'sim_time\s*\{\s*(?:sec:\s*(\d+))?\s*(?:nsec:\s*(\d+))?', txt)
    return int(m.group(1) or 0) + int(m.group(2) or 0) / 1e9 if m else None
a, b = simt('''$s0'''), simt('''$s1''')
rtf = (b - a) / (w1 - w0) if a is not None and b is not None else None
mem = int(open(cg + '/memory.current').read())
print(json.dumps({'phase': name, 'wall_s': round(w1 - w0, 2), 'rtf': None if rtf is None else round(rtf, 3),
                  'cpu_cores': round((c1 - c0) / 1e6 / (w1 - w0), 2), 'mem_current_mb': mem // 2**20}))
EOF
}

{
  if [ "$READY" != null ]; then
    python3 "$HERE/cpu_breakdown.py" "$CG" 20 > "$OUT/cpu_breakdown_idle.json" 2>/dev/null &
    sample idle "$IDLE_S"
    CODE=$(cat "$OUT/logs/control_code")
    PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH \
      node "$HERE/visitor_load.mjs" "ws://127.0.0.1:8766/ws" "$CODE" "$OUT/visitor.json" --seconds "$LOAD_S" \
      > "$OUT/visitor.log" 2>&1 &
    VP=$!
    sleep 25          # past the claim and the latency trials, into the Nav2 goals
    python3 "$HERE/cpu_breakdown.py" "$CG" 20 > "$OUT/cpu_breakdown_drive.json" 2>/dev/null &
    sample drive $((LOAD_S - 10))
    wait $VP
  fi
} > "$OUT/samples.jsonl"
PEAK=$(cat "$CG/memory.peak" 2>/dev/null || echo null)
python3 - "$OUT" "$QUOTA" "$READY" "$PEAK" <<'EOF'
import json, os, sys
out, quota, ready, peak = sys.argv[1], int(sys.argv[2]), sys.argv[3], sys.argv[4]
samples = [json.loads(l) for l in open(out + '/samples.jsonl') if l.strip()]
try: visitor = json.load(open(out + '/visitor.json'))
except Exception: visitor = None
rec = {'schema': 'coco_hosting.session_cost', 'version': 1, 'quota_cores': quota / 100 or None,
       'cpuset': os.environ.get('CPUSET') or None, 'profile_root': os.environ.get('COCO_NATIVE'),
       'ready_s': None if ready == 'null' else float(ready),
       'memory_peak_mb': None if peak == 'null' else int(peak) // 2**20, 'samples': samples,
       'latency_ms': visitor and visitor['latency_ms'],
       'goals': visitor and [g['status'] for g in visitor['goals']]}
json.dump(rec, open(out + '/session_cost.json', 'w'), indent=1)
print(json.dumps(rec))
EOF
