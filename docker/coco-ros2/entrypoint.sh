#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
#
# coco-ros2 -- R5.1: COCO's ROS 2 stack (Gazebo Harmonic headless, Nav2, cmd_vel_arbiter) on one
# COCO Lab level, with a WebSocket bridge, in one container. LIVE means this stack running now;
# it is a simulation (Gazebo), never hardware.
#
#   docker run --rm -p 8765:8765 -p 8766:8766 ghcr.io/gauthamcodes/coco-ros2 --level depot
#
#   coco-ros2 [--level NAME] [--port N]   start (default --level depot, port 8765)
#   coco-ros2 levels                      the levels this image carries
#   coco-ros2 check [--json]              the acceptance check against the running stack
#                                         (docker exec <container> coco-ros2 check)
#   coco-ros2 shell | <command...>        a shell, or any command, with ROS and COCO's overlay
#
# The bring-up is tools/m6/m6f8_run.sh's, the one every recorded Depot STACK run used: the
# simulator (full_world_robo.launch.py gui:=false world:=<level>), wait for /scan, teleport COCO
# to the level's start, re-spawn diff_drive_controller with the level's odometry calibration
# (derivation 5), cmd_vel_arbiter (initial_mode:=nav), Nav2 through the arbiter (nav.launch.py
# arbiter:=true with the level's map and parameters), wait until every Nav2 lifecycle node is
# active and AMCL publishes a pose. The image adds: Xvfb (software OpenGL for the GPU LiDAR and
# the camera; no GPU is assumed), /odom (docker/coco-ros2/odom_relay.py) and foxglove_bridge.
# Not started: tools/g2/actor_scenario.py -- the Depot's actors stand at their t = 0 poses.
#
# No `set -e`/`set -u` (ROS's setup scripts read unset variables; a failure must tear the rest
# down and say why, not vanish), as docker/entrypoint.sh.
set -o pipefail
ulimit -c 0

COCO=/opt/coco
INDEX="$COCO/levels/index.json"
LOGS="${COCO_LOG_DIR:-/tmp/coco}"
PORT="${COCO_BRIDGE_PORT:-8765}"
GW_PORT="${COCO_GATEWAY_PORT:-8766}"
# The browser origins the gateway accepts (tornado refuses any other Origin at the handshake);
# a non-browser client sends no Origin and is not affected.
GW_ORIGINS="${COCO_GATEWAY_ORIGINS:-https://gauthamcodes.github.io,http://localhost:*,http://127.0.0.1:*}"
LEVEL="${COCO_LEVEL:-depot}"
SCAN_TIMEOUT="${COCO_SCAN_TIMEOUT:-300}"
NAV_TIMEOUT="${COCO_NAV_TIMEOUT:-300}"
AMCL_TIMEOUT="${COCO_AMCL_TIMEOUT:-120}"

say() { echo "[coco-ros2] $* ($(date -u +%H:%M:%S) UTC)"; }
die() { echo "[coco-ros2] FATAL: $*" >&2; exit 1; }

ros_env() {
  # shellcheck disable=SC1091
  source /opt/ros/jazzy/setup.bash || die "no ROS 2 Jazzy in this image"
  # shellcheck disable=SC1091
  source /opt/coco_ws/install/setup.bash || die "no COCO overlay at /opt/coco_ws/install"
}

usage() { sed -n '9,15p' "$0" | sed 's/^# \{0,1\}//'; }

PGIDS=()
NAMES=()
CLEANED=
STATUS_PID=
STAGES=
T_START=$SECONDS
# V8: the stage the stack has reached, for the website (stack_status.py serves it on the gateway's port until
# the gateway itself starts). Holds no secret.
stage() {
  STAGES="${STAGES:+$STAGES, }{\"stage\": \"$1\", \"at_s\": $((SECONDS - T_START))}"
  printf '{"stage": "%s", "stages": [%s]}\n' "$1" "$STAGES" > "$LOGS/stage.json.tmp" && mv "$LOGS/stage.json.tmp" "$LOGS/stage.json"
}
stop_status() {
  [ -n "$STATUS_PID" ] || return 0
  kill -TERM -- "-$STATUS_PID" 2>/dev/null
  local i; for i in 1 2 3 4 5 6 7 8 9 10; do kill -0 "$STATUS_PID" 2>/dev/null || break; sleep 0.3; done
  kill -KILL -- "-$STATUS_PID" 2>/dev/null
  STATUS_PID=
}
cleanup() {
  [ -n "$CLEANED" ] && return
  CLEANED=1
  say "shutting down"
  stop_status
  local g
  for g in "${PGIDS[@]}"; do kill -INT -- "-$g" 2>/dev/null; done
  sleep 5
  for g in "${PGIDS[@]}"; do kill -TERM -- "-$g" 2>/dev/null; done
  sleep 2
  for g in "${PGIDS[@]}"; do kill -KILL -- "-$g" 2>/dev/null; done
  rm -f "$LOGS/ready.json"
}

# Each part in its own session, so a whole launch tree is signalled at once (docker/entrypoint.sh's
# reason: killing only a launcher leaves its nodes publishing).
start() {
  local name="$1"; shift
  setsid "$@" > "$LOGS/$name.log" 2>&1 &
  PGIDS+=("$!")
  NAMES+=("$name")
}

wait_for() {
  local label="$1" budget="$2"; shift 2
  local deadline=$((SECONDS + budget))
  while [ "$SECONDS" -lt "$deadline" ]; do
    "$@" && { say "$label after $((SECONDS + budget - deadline)) s"; return 0; }
    sleep 3
  done
  say "$label NOT reached in ${budget} s"
  return 1
}

fail() {
  local what="$1" log="$2"
  say "FAILED: $what; the last lines of $log:"
  tail -n 40 "$LOGS/$log" >&2 2>/dev/null
  exit 4
}

# V8 close (2026-12-22): every timeout here has -k 3: a ros2/gz CLI waiting on a silent topic can ignore SIGTERM
# (seen 2026-12-21 in CI, `ros2 topic hz /amcl_pose`), which would leave a visitor's start stuck; SIGKILL 3 s later.
scan_up() { timeout -k 3 8 ros2 topic echo /scan --once --field header.stamp.sec > /dev/null 2>&1; }
listeners() {   # LISTEN sockets on a TCP port (both the status page and the gateway while they hand over)
  python3 -c "import sys
p = '%04X' % int(sys.argv[1]); n = 0
for f in ('/proc/net/tcp', '/proc/net/tcp6'):
    try:
        for line in open(f).read().splitlines()[1:]:
            c = line.split()
            n += c[1].endswith(':' + p) and c[3] == '0A'
    except OSError: pass
print(n)" "$1"
}
two_on_gw_port() { [ "$(listeners "$GW_PORT")" -ge 2 ]; }
gateway_up() {
  python3 -c "import sys, urllib.request
try: urllib.request.urlopen('http://127.0.0.1:${GW_PORT}/healthz', timeout=2)
except urllib.error.HTTPError: sys.exit(0)
except Exception: sys.exit(1)" 2>/dev/null
}
amcl_up() { timeout -k 3 8 ros2 topic echo /amcl_pose --once --field header.stamp.sec > /dev/null 2>&1; }
NAV_NODES=(/bt_navigator /controller_server /planner_server /amcl /map_server
           /local_costmap/local_costmap /global_costmap/global_costmap
           /velocity_smoother /collision_monitor /behavior_server)
nav_active() {
  local n s
  for n in "${NAV_NODES[@]}"; do
    s=$(timeout -k 3 8 ros2 lifecycle get "$n" 2>/dev/null)
    case "$s" in active*) ;; *) return 1 ;; esac
  done
}

run_stack() {
  mkdir -p "$LOGS"
  rm -f "$LOGS/ready.json" "$LOGS/stage.json" "$LOGS/first_code" "$LOGS/control_code"
  [ -f "$INDEX" ] || die "no level index at $INDEX -- the image did not build its levels"
  local env_out
  env_out=$(python3 "$COCO/bin/level_env.py" "$INDEX" "$LEVEL") || {
    python3 "$COCO/bin/level_env.py" "$INDEX" --list >&2; exit 2; }
  eval "$env_out"
  ros_env
  trap 'cleanup; exit 0' TERM INT
  trap cleanup EXIT

  say "COCO's ROS 2 stack (LIVE when running: a simulation in Gazebo, never hardware)"
  say "  level ${LEVEL_ALIAS} = ${LEVEL_ID} (${LEVEL_KIND}; files ${LEVEL_VERIFIED})"
  say "  bridge ws://0.0.0.0:${PORT} (foxglove_bridge, read-only); RMW ${RMW_IMPLEMENTATION}"
  say "  control ws://0.0.0.0:${GW_PORT}/ws (coco.v1, coco_web platform_server, remote mode)"

  # 0. V8: the first session's control code now (the gateway's own CSPRNG, coco_web.control.new_code; the
  # gateway reads it once with code_file:= and makes a fresh code for any later session), so a Codespace can
  # print its link while the stack starts. Until the gateway is up, stack_status.py holds the gateway's port
  # and tells the website the stage (no control, nothing read from a client; the gateway's origin allowlist).
  ( umask 077; python3 -c "import sys; sys.path.insert(0, '/opt/coco_ws/install/coco_web/lib/python3.12/site-packages'); \
from coco_web.control import new_code; print(new_code())" > "$LOGS/first_code.tmp" ) \
    && mv "$LOGS/first_code.tmp" "$LOGS/first_code" || die "could not make a control code"
  stage container
  if [ -f "$COCO/bin/stack_status.py" ]; then
    setsid python3 "$COCO/bin/stack_status.py" "$GW_PORT" "$LOGS/stage.json" "$GW_ORIGINS" > "$LOGS/status.log" 2>&1 &
    STATUS_PID=$!
  fi

  # 1. software OpenGL for Gazebo's sensors (gpu_lidar, rgbd_camera): no GPU is assumed
  start xvfb Xvfb :99 -screen 0 1280x1024x24 +extension GLX +render -noreset -nolisten tcp
  export DISPLAY=:99
  wait_for "Xvfb up" 30 test -e /tmp/.X11-unix/X99 || fail "Xvfb did not start" xvfb.log

  # V8.2: a candidate change under measurement (codespace-check's variant input); empty = the image as shipped
  CLOCK_REMAP=()
  if [ -n "${COCO_VARIANT:-}" ]; then
    python3 "$COCO/bin/variant.py" "$COCO_VARIANT" "$LEVEL_WORLD" "$LEVEL_PARAMS" \
      /opt/coco_ws/install/gazebo_models/share/gazebo_models "$LOGS/variant.json" > "$LOGS/variant.log" 2>&1 \
      || { cat "$LOGS/variant.log" >&2; die "variant ${COCO_VARIANT} did not apply"; }
    say "V8 variant ${COCO_VARIANT}: $(cat "$LOGS/variant.log")"
    case ",${COCO_VARIANT}," in *,clock50,*|*,pylite,*)
      if ! ros2 pkg prefix topic_tools >/dev/null 2>&1; then
        say "  ${COCO_VARIANT}: installing topic_tools (measurement only)"
        { apt-get update -qq && apt-get install -y -qq --no-install-recommends ros-jazzy-topic-tools; } > "$LOGS/apt.log" 2>&1 \
          || die "${COCO_VARIANT}: could not install topic_tools"
      fi ;;
    esac
    case ",${COCO_VARIANT}," in *,clock50,*) CLOCK_REMAP=(-r /clock:=/clock_lite) ;; esac
    case ",${COCO_VARIANT}," in *,pylite,*) ODOM_RELAY=cpp ;; esac
  fi

  # 2. the simulator, headless (server only; never --fast)
  stage gazebo
  if [ -n "$LEVEL_WORLD" ]; then
    start sim ros2 launch gazebo_models full_world_robo.launch.py gui:=false world:="$LEVEL_WORLD"
  else
    start sim ros2 launch gazebo_models full_world_robo.launch.py gui:=false
  fi
  wait_for "the simulator publishing /scan" "$SCAN_TIMEOUT" scan_up \
    || fail "no /scan from the simulator" sim.log

  # 3. the bridge (early, so a browser sees the stack come up), and /odom
  stage robot
  start bridge ros2 run foxglove_bridge foxglove_bridge --ros-args \
    --params-file "$COCO/config/foxglove_bridge.yaml" -p "port:=${PORT}"
  if [ "${ODOM_RELAY:-}" = cpp ]; then      # V8 close pylite: the same /odom, from a C++ relay
    start odom_relay ros2 run topic_tools relay /diff_drive_controller/odom /odom --ros-args -r __node:=odom_relay \
      -p use_sim_time:=true
  else
    start odom_relay python3 "$COCO/bin/odom_relay.py" --ros-args -p use_sim_time:=true "${CLOCK_REMAP[@]}"
  fi
  if [ ${#CLOCK_REMAP[@]} -gt 0 ]; then       # V8.2 clock50: one C++ throttle reads the 1/step /clock
    start clock_lite ros2 run topic_tools throttle messages /clock 50.0 /clock_lite
  fi

  # 4. COCO to the level's start (Gazebo's world frame), as m6f8_run.sh
  if [ "$LEVEL_TELEPORT" = true ]; then
    say "teleport COCO to (${START_X}, ${START_Y}, ${START_THETA})"
    timeout -k 3 20 gz service -s "/world/${LEVEL_ID}/set_pose" --reqtype gz.msgs.Pose \
      --reptype gz.msgs.Boolean --timeout 5000 \
      --req "name: 'coco', position: {x: ${START_X}, y: ${START_Y}, z: 0.05}, orientation: {x: 0, y: 0, z: ${START_QZ}, w: ${START_QW}}" \
      > "$LOGS/teleport.log" 2>&1
    say "  gz answered: $(tr '\n' ' ' < "$LOGS/teleport.log" | head -c 200)"
    sleep 3
    # Gazebo's truth after the teleport, kept beside the logs (m6f8_run.sh's truth_after_teleport);
    # `coco-ros2 check` compares AMCL's pose with the truth
    timeout -k 3 8 ros2 topic echo /model/coco/odometry --once --field pose.pose.position \
      > "$LOGS/truth_after_teleport.log" 2>&1
  fi

  # 5. the level's odometry calibration (derivation 5), as m6f8_run.sh: re-spawn the controller
  if [ -n "$LEVEL_CALIBRATION" ]; then
    say "odometry calibration: diff_drive_controller re-spawned with wheel_separation_multiplier ${LEVEL_MULTIPLIER}"
    {
      timeout -k 3 30 ros2 control set_controller_state diff_drive_controller inactive
      timeout -k 3 30 ros2 control unload_controller diff_drive_controller
      timeout -k 3 90 ros2 run controller_manager spawner diff_drive_controller -c /controller_manager -p "$LEVEL_CALIBRATION"
      timeout -k 3 15 ros2 control list_controllers
    } > "$LOGS/calibration.log" 2>&1
    local got
    got=$(timeout -k 3 15 ros2 param get /diff_drive_controller wheel_separation_multiplier 2>&1 \
          | tee -a "$LOGS/calibration.log" | grep -oE '[0-9.]+$')
    python3 -c "import sys; sys.exit(0 if abs(float(sys.argv[1]) - float(sys.argv[2])) < 1e-9 else 1)" \
      "${got:-nan}" "$LEVEL_MULTIPLIER" 2>/dev/null \
      || fail "wheel_separation_multiplier is '${got}', not ${LEVEL_MULTIPLIER}" calibration.log
    grep -q 'diff_drive_controller.*active' "$LOGS/calibration.log" \
      || fail "diff_drive_controller not active after the re-spawn" calibration.log
  fi

  # 6. the arbiter (the only wheel publisher), then Nav2 through it
  start arbiter ros2 launch custom_teleop arbiter.launch.py initial_mode:=nav use_sim_time:=true
  stage nav2
  if [ -n "$LEVEL_MAP" ]; then
    start nav ros2 launch gazebo_models nav.launch.py arbiter:=true use_sim_time:=true \
      map:="$LEVEL_MAP" params_file:="$LEVEL_PARAMS"
  else
    start nav ros2 launch gazebo_models nav.launch.py arbiter:=true use_sim_time:=true
  fi
  wait_for "every Nav2 lifecycle node active" "$NAV_TIMEOUT" nav_active \
    || fail "Nav2 did not reach active" nav.log
  wait_for "AMCL publishing a pose" "$AMCL_TIMEOUT" amcl_up || fail "no AMCL pose" nav.log

  # 6b. V8: the gateway starts once Nav2 and AMCL are up (until then stack_status.py told the website the
  # stage), so the page switches to LIVE only when a Nav2 goal can work.
  stage gateway
  # The control gateway: COCO's own coco.v1 server. It publishes only its allowlist (the arbiter's
  # teleop input and mode, /goal_pose, the arm and gripper trajectories): never the wheels.
  # Remote mode needs code access (platform_server refuses an open remote session): `docker -p`
  # publishes the port on every interface, so without a code anyone on the same network could drive.
  # The code (a CSPRNG, coco_web/control.py) is printed below. With code access only the DRIVER's STOP is
  # honoured (owner decision 3: a watcher's STOP is refused; coco_web/test/test_control.py); Ctrl+C stops all.
  # Idle 30 min (coco_web's default 60 s is for shared remote demos: in a visitor's OWN container a minute
  # without input ended the session and latched STOP, measured on the laptop 2026-11-27); STOP still ends it.
  # R6.A3: the level's world_to_map, so robot.truth is in THIS level's map frame (the gateway's default is the
  # arena's SPAWN_XY, which put the Depot's truth 2.0 m off in x)
  start gateway ros2 run coco_web platform_server --ros-args -p use_sim_time:=true \
    -p "http_port:=${GW_PORT}" -p remote:=true -p access:=code -p "origins:=${GW_ORIGINS}" \
    -p session_cap_s:=86400.0 -p session_idle_s:=1800.0 \
    -p "map_offset_x:=${LEVEL_W2M_X}" -p "map_offset_y:=${LEVEL_W2M_Y}" -p "gz_world:=${LEVEL_ID}" \
    -p "code_file:=${LOGS}/first_code" -p reuse_port:=true "${CLOCK_REMAP[@]}"
  # V8: the port must never close (a real Codespace dropped its forward when it did): the gateway binds beside
  # the status page (SO_REUSEPORT), and only then does the status page stop
  if [ -n "$STATUS_PID" ]; then
    wait_for "the gateway listening beside the status page" 90 two_on_gw_port \
      || fail "the control gateway did not bind port ${GW_PORT}" gateway.log
  fi
  stop_status

  # R6.A4: the level's actors move by G2.9's scenario rule (they stop for COCO), as in the R3 gate and the
  # browser: the unchanged driver, tools/g2/actor_scenario.py, with coco_lab beside it. NOT tracked by the hold
  # loop below: if the driver stops (its watchdog, or SIGINT to write its summary), the stack keeps running.
  if [ -n "$LEVEL_ACTORS" ] && grep -q '"scenario_rule"' "$LEVEL_ACTORS" 2>/dev/null; then
    setsid env PYTHONPATH="$COCO/lib${PYTHONPATH:+:$PYTHONPATH}" python3 "$COCO/bin/actor_scenario.py" \
      "$LEVEL_ID" "$LEVEL_ACTORS" "$LOGS/actors.jsonl" --summary "$LOGS/actor_scenario.json" \
      > "$LOGS/actors.log" 2>&1 &
    echo "$!" > "$LOGS/actors.pid"
    say "actors: driven by the G2.9 scenario rule (they stop for COCO); log $LOGS/actors.jsonl"
  fi

  printf '{"level": "%s", "id": "%s", "bridge_port": %s, "ready_utc": "%s", "nav2": "active"}\n' \
    "$LEVEL_ALIAS" "$LEVEL_ID" "$PORT" "$(date -u +%FT%TZ)" > "$LOGS/ready.json.tmp"
  python3 -c "import json,sys; r=json.load(open(sys.argv[1])); r['gateway_port']=int(sys.argv[2]); print(json.dumps(r))" \
    "$LOGS/ready.json.tmp" "$GW_PORT" > "$LOGS/ready.json" && rm -f "$LOGS/ready.json.tmp"
  local code_msg
  wait_for "the control gateway" 60 gateway_up || fail "the control gateway did not start" gateway.log
  code_msg=$(timeout -k 3 15 ros2 service call /coco_web_platform/session_code std_srvs/srv/Trigger 2>/dev/null \
             | grep -oE "control code [0-9A-Z]{8}" | head -1)
  [ -n "$code_msg" ] || fail "the control gateway gave no control code" gateway.log
  [ "${code_msg#control code }" = "$(cat "$LOGS/first_code")" ] \
    || fail "the gateway's code is not the one the link carries" gateway.log
  echo "${code_msg#control code }" > "$LOGS/control_code"
  chmod 0600 "$LOGS/control_code"
  say "CONTROL CODE: ${code_msg#control code } -- type it on the website to drive; the driver's STOP always works (Ctrl+C here stops everything)"
  say "READY: Nav2 active on ${LEVEL_ID}; connect to ws://localhost:${PORT} (topics) and ws://localhost:${GW_PORT}/ws (control)"

  # Hold the container on the stack: if any part exits, say which and stop the rest.
  while :; do
    wait -n
    local k
    for k in "${!PGIDS[@]}"; do
      if ! kill -0 "${PGIDS[$k]}" 2>/dev/null; then
        say "${NAMES[$k]} exited; stopping (see $LOGS/${NAMES[$k]}.log)"
        tail -n 20 "$LOGS/${NAMES[$k]}.log" >&2 2>/dev/null
        exit 5
      fi
    done
  done
}

case "${1:-}" in
  levels) python3 "$COCO/bin/level_env.py" "$INDEX" --list ;;
  check) shift; ros_env; exec python3 "$COCO/bin/check.py" "$@" ;;
  shell) ros_env; exec /bin/bash ;;
  -h|--help|help) usage ;;
  ''|--*)
    while [ $# -gt 0 ]; do
      case "$1" in
        --level) LEVEL="${2:?--level needs a name}"; shift 2 ;;
        --level=*) LEVEL="${1#*=}"; shift ;;
        --port) PORT="${2:?--port needs a number}"; shift 2 ;;
        --port=*) PORT="${1#*=}"; shift ;;
        *) usage >&2; die "unknown option $1" ;;
      esac
    done
    run_stack ;;
  *) ros_env; exec "$@" ;;
esac
