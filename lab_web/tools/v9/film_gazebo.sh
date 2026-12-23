#!/usr/bin/env bash
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
#
# V9: the second clip on Home (src/home/Home.tsx), STACK: COCO's own ROS 2 software picks up the red can in Gazebo.
#
#   lab_web/tools/v9/film_gazebo.sh [OUT_DIR [WORK_DIR]]     -> public/home/gazebo.mp4 and gazebo.webp, in a minute and a half
#
# It starts the simulator without a window (gazebo_models: full_world_robo.launch.py, its usual world, COCO where it always
# starts) and MoveIt, runs the pick this repository has had since July (coco_moveit_config: pick_place.py) once, and films
# it (film_gazebo.py beside this file). Robot, world and software are used as they are; the one thing added to the world is
# a camera without a body. It does not start while another simulator runs, and stops everything it started, also if it fails.
#
# Needs the built workspace (scripts/build_overlay.sh), python3-gz-transport13, and ffmpeg with libx264 and libwebp.
# WORK_DIR, if given, keeps the logs and the uncut film.
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
repo=$(cd "$here/../../.." && pwd)
out=$(realpath -m "${1:-$repo/lab_web/public/home}")

# once more, in a shell that ~/.bashrc has put nothing into
if [ -z "$FILMING" ]; then
  exec env -i FILMING=1 HOME="$HOME" PATH=/usr/local/bin:/usr/bin:/bin ${DISPLAY:+DISPLAY="$DISPLAY"} ${XAUTHORITY:+XAUTHORITY="$XAUTHORITY"} \
    bash --noprofile --norc "$here/film_gazebo.sh" "$out" ${2:+"$(realpath -m "$2")"}
fi

if ps -eo pid,args | grep -Ei 'gz sim|gazebo|isaac|/kit/|franka|fr3|ros2 launch' | grep -v -e grep -e film_gazebo; then
  echo 'That looks like another simulator, so nothing was started.' >&2
  exit 1
fi

work=${2:-$(mktemp -d)}
mkdir -p "$work" "$out"
sessions=()
start() { setsid "$@" < /dev/null & sessions+=($!); }
running() { pgrep -s "$(IFS=,; echo "${sessions[*]}")" > /dev/null; }
stop() {
  for signal in INT TERM KILL; do
    for s in "${sessions[@]}"; do pkill "-$signal" -s "$s"; done
    for _ in {1..10}; do running || break 2; sleep 1; done
  done
  [ -n "$2" ] || rm -rf "$work"
}
trap 'stop "$@"' EXIT

ulimit -c 0
export ROS_DOMAIN_ID=83 GZ_PARTITION=coco_film ROS_LOG_DIR="$work/ros"
# shellcheck disable=SC1091
source "$repo/setup_env.sh"

start ros2 launch gazebo_models full_world_robo.launch.py gui:=false > "$work/gazebo.log" 2>&1
start ros2 launch coco_moveit_config move_group.launch.py > "$work/moveit.log" 2>&1
ready() {
  grep -q 'activated arm_controller' "$work/gazebo.log" && grep -q 'activated gripper_controller' "$work/gazebo.log" &&
    grep -q 'You can start planning now' "$work/moveit.log"
}
for _ in {1..90}; do ready && break; sleep 1; done
if ! ready; then
  tail -n 15 "$work/gazebo.log" "$work/moveit.log" >&2
  echo 'The simulator or MoveIt did not come up.' >&2
  exit 1
fi

start timeout 240 python3 "$here/film_gazebo.py" "$work" "$out"
wait $!
