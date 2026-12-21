#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
# V8: where a running coco-ros2 container spends its time and CPU, idle and WHILE DRIVING.
#
#   docker/coco-ros2/profile_stack.sh CONTAINER CONTAINER_LOG OUT_DIR
#
# CONTAINER runs the image's own entrypoint and is READY (control_code written); CONTAINER_LOG is its
# `docker logs` so far. Writes OUT_DIR/profile.json with:
#   stages   - the entrypoint's own "<stage> after N s" lines (the stack's start, stage by stage)
#   idle     - Gazebo's real-time factor over 30 s windows of /stats, nobody connected; top's per-process CPU
#   nav      - the same while drive_load.mjs --round 1 drives a four-leg Nav2 route, first, from the start pose
#   teleop   - the same while drive_load.mjs --teleop drives through the gateway (10 Hz drive frames) and
#              ws_probe.mjs holds the bridge's topics, as a visitor's Play does
# RTF = (sim_time delta) / (real_time delta) between two /stats samples, as codespace-check has measured
# since V7.2. Evidence class: LIVE (COCO's ROS 2 stack in Gazebo), on whatever machine runs it.
set -uo pipefail
C="$1"; LOG="$2"; OUT="$3"
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT"

stats() {   # one /stats sample: "sim real"
  docker exec "$C" bash -c '. /opt/ros/jazzy/setup.bash >/dev/null 2>&1; GZ_IP=127.0.0.1 timeout 10 gz topic -e -t /stats -n 1' \
    | python3 -c "
import re,sys; t=sys.stdin.read()
def g(n):
    m=re.search(n+r' \{([^}]*)\}', t)
    if not m: return float('nan')
    b=m.group(1); s=re.search(r'sec: (\d+)', b); ns=re.search(r'nsec: (\d+)', b)
    return (int(s.group(1)) if s else 0)+(int(ns.group(1))/1e9 if ns else 0)
print(g('sim_time'), g('real_time'))"
}
window() {  # RTF over N seconds
  local s0 r0 s1 r1
  read -r s0 r0 < <(stats); sleep "$1"; read -r s1 r1 < <(stats)
  python3 -c "import sys; s0,r0,s1,r1=map(float,sys.argv[1:]); print(round((s1-s0)/(r1-r0),3) if r1>r0 else 'nan')" "$s0" "$r0" "$s1" "$r1"
}
top_snap() {  # the second of two top iterations, 10 s apart: CPU over those 10 s, per process (100 % = one core)
  docker exec "$C" top -b -n 2 -d 10 -w 512 -c 2>/dev/null | awk '/^top -/{n++} n==2' > "$OUT/top_$1.txt"
  docker stats --no-stream --format '{{.CPUPerc}} {{.MemUsage}}' "$C" > "$OUT/docker_stats_$1.txt"
}

# 0. the machine (GitHub's runners differ in CPU model; RTF is compared per model)
{ grep -m1 'model name' /proc/cpuinfo | cut -d: -f2- | sed 's/^ //'; nproc; } > "$OUT/cpu.txt"

# 1. stages
grep -E '\[coco-ros2\] .* after [0-9]+ s' "$LOG" > "$OUT/stages.txt" || true

# 2. idle (and rtf_remote.mjs over the bridge at the same time: the method a real Codespace is measured with)
node "$HERE/rtf_remote.mjs" ws://127.0.0.1:8765 "$OUT/rtf_remote_idle.json" --seconds 90 --window 30 > "$OUT/rtf_remote_idle.log" 2>&1 &
REMOTE=$!
: > "$OUT/rtf_idle.txt"
for k in 1 2 3; do window 30 >> "$OUT/rtf_idle.txt"; done
wait "$REMOTE"
top_snap idle

# 3. one Nav2 round FIRST, from the level's start pose (comparable across runs and variants); RTF windows of 15 s
node "$HERE/drive_load.mjs" ws://127.0.0.1:8766/ws "$OUT/drive_nav.json" --container "$C" --round 1 > "$OUT/drive_nav.log" 2>&1 &
NAV=$!
sleep 3
: > "$OUT/rtf_nav.txt"
top_done=0
while kill -0 "$NAV" 2>/dev/null; do
  window 15 >> "$OUT/rtf_nav.txt"
  if [ "$top_done" = 0 ] && kill -0 "$NAV" 2>/dev/null; then top_snap nav; top_done=1; fi
done
wait "$NAV"; NAV_RC=$?

# 4. teleop (and a bridge subscriber, as the site's LIVE view has)
node "$HERE/ws_probe.mjs" ws://127.0.0.1:8765 "$OUT/ws_probe_teleop.json" --seconds 80 --container "$C" > "$OUT/ws_probe_teleop.log" 2>&1 &
BRIDGE=$!
node "$HERE/drive_load.mjs" ws://127.0.0.1:8766/ws "$OUT/drive_teleop.json" --container "$C" --teleop 75 > "$OUT/drive_teleop.log" 2>&1 &
DRIVE=$!
sleep 8
: > "$OUT/rtf_teleop.txt"
window 25 >> "$OUT/rtf_teleop.txt"
top_snap teleop
window 15 >> "$OUT/rtf_teleop.txt"
wait "$DRIVE"; TELEOP_RC=$?
wait "$BRIDGE" 2>/dev/null

# 5. topic rates, after the RTF windows (ros2 topic hz costs CPU itself): what each part publishes. -k 3: on
# 2026-12-21 `ros2 topic hz /amcl_pose` (nothing published while the robot stands) ignored timeout's SIGTERM and the
# job sat until its 60 min limit (run 50819703570); SIGKILL 3 s later ends it
for t in /clock /scan /imu /tf /odom /diff_drive_controller/odom /amcl_pose /local_costmap/costmap /global_costmap/costmap /clock_lite; do
  hz=$(docker exec "$C" bash -c ". /opt/ros/jazzy/setup.bash >/dev/null 2>&1; . /opt/coco_ws/install/setup.bash >/dev/null 2>&1; timeout -k 3 9 ros2 topic hz --window 400 $t 2>/dev/null" \
       | grep -oE 'average rate: [0-9.]+' | tail -1 | grep -oE '[0-9.]+$')
  echo "$t ${hz:-none}"
done > "$OUT/topic_hz.txt"
docker exec "$C" cat /tmp/coco/variant.json > "$OUT/variant.json" 2>/dev/null || echo '{"variants": []}' > "$OUT/variant.json"

python3 - "$OUT" "$TELEOP_RC" "$NAV_RC" <<'PY'
import json, os, re, sys
out, teleop_rc, nav_rc = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
def nums(name):
    p = os.path.join(out, name)
    return [float(x) for x in open(p).read().split() if x != 'nan'] if os.path.exists(p) else []
def top(name):
    p = os.path.join(out, f'top_{name}.txt')
    if not os.path.exists(p): return None
    rows = []
    for line in open(p):
        f = line.split(None, 11)
        if len(f) == 12 and f[0].isdigit():
            try: rows.append({'cpu_pct': float(f[8]), 'mem_pct': float(f[9]), 'command': f[11].strip()[:160]})
            except ValueError: pass
    rows.sort(key=lambda r: -r['cpu_pct'])
    hdr = next((l.strip() for l in open(p) if l.startswith('%Cpu')), None)
    return {'cpu_header': hdr, 'total_process_cpu_pct': round(sum(r['cpu_pct'] for r in rows), 1), 'top': rows[:15]}
def js(name):
    p = os.path.join(out, name)
    try: return json.load(open(p))
    except Exception: return None
stages = []
for line in open(os.path.join(out, 'stages.txt')):
    m = re.search(r'\] (.*) after (\d+) s', line)
    if m: stages.append({'stage': m.group(1).strip(), 'seconds': int(m.group(2))})
mean = lambda v: round(sum(v) / len(v), 3) if v else None
teleop, nav = js('drive_teleop.json') or {}, js('drive_nav.json') or {}
hz = {}
for line in open(os.path.join(out, 'topic_hz.txt')):
    t, v = line.split()
    hz[t] = None if v == 'none' else float(v)
cpu = open(os.path.join(out, 'cpu.txt')).read().split('\n')
p = {'schema': 'coco_ros2.profile', 'version': 1, 'cpu_model': cpu[0], 'host_nproc': cpu[1] if len(cpu) > 1 else None,
     'stages': stages, 'topic_hz': hz,
     'variant': json.load(open(os.path.join(out, 'variant.json'))),
     'stages_total_s': sum(s['seconds'] for s in stages),
     'idle': {'rtf': nums('rtf_idle.txt'), 'rtf_mean': mean(nums('rtf_idle.txt')), 'cpu': top('idle'),
              'rtf_remote': js('rtf_remote_idle.json')},
     'teleop': {'rtf': nums('rtf_teleop.txt'), 'rtf_mean': mean(nums('rtf_teleop.txt')), 'cpu': top('teleop'),
                'drive': {k: teleop.get(k) for k in ('pass', 'teleop', 'telemetry_hz', 'errors')}, 'rc': teleop_rc},
     'nav': {'rtf': nums('rtf_nav.txt'), 'rtf_mean': mean(nums('rtf_nav.txt')), 'cpu': top('nav'),
             'drive': {k: nav.get(k) for k in ('pass', 'legs_succeeded', 'legs_total', 'legs', 'telemetry_hz', 'errors')}, 'rc': nav_rc}}
json.dump(p, open(os.path.join(out, 'profile.json'), 'w'), indent=1)
print(json.dumps({'cpu_model': p['cpu_model'], 'variant': p['variant'], 'topic_hz': hz, 'stages': stages, 'rtf_idle': p['idle']['rtf'], 'rtf_idle_remote': (p['idle']['rtf_remote'] or {}).get('rtf'), 'rtf_teleop': p['teleop']['rtf'], 'rtf_nav': p['nav']['rtf'],
                  'nav_legs': f"{nav.get('legs_succeeded')}/{nav.get('legs_total')}",
                  'cpu_teleop_top5': [(r['cpu_pct'], r['command'][:70]) for r in (p['teleop']['cpu'] or {}).get('top', [])[:5]]}, indent=1))
PY
