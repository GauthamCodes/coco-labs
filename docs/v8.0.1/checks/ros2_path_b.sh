#!/bin/bash
# Path B of the README that a downloaded ROS 2 package carries ("On your own ROS 2 Jazzy install"), as its reader would do it: the level's launch file with
# one's own package, then the level's goals. One fresh simulator without a window, and everything stopped again afterwards.
#
#   scripts/build_overlay.sh COCO_WS          (COCO's packages)
#   (unpack the downloaded packages into USER_WS/src; source setup_env.sh; cd USER_WS; colcon build --symlink-install)
#   docs/v8.0.1/checks/ros2_path_b.sh COCO_WS USER_WS OUT_DIR LEVEL_PACKAGE [USER_PACKAGE]
R="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"; WS=$1; MINE=$2; OUT=$3; LEVEL=$4; PKG=$5; N=${PKG:-stock}
if ps -eo args | grep -E "[g]z-sim|[g]z sim|[i]saac" > /dev/null; then echo "a simulator runs already"; exit 3; fi
export COCO_WS=$WS; cd "$R" && source setup_env.sh; cd "$MINE" && source install/setup.bash; mkdir -p "$OUT"
setsid ros2 launch "$LEVEL" level.launch.py ${PKG:+user_package:=$PKG} > "$OUT/$N.launch.log" 2>&1 & L=$!
for _ in $(seq 1 120); do grep -q "bring-up done\|bring-up failed\|FAILED" "$OUT/$N.launch.log" && break; sleep 2; done
grep -h "\[$LEVEL\]" "$OUT/$N.launch.log" | tail -4
timeout 700 ros2 run "$LEVEL" run_goals --out "$OUT/$N.results.json"
ros2 node list | grep coco_user
kill -INT -- -$L; sleep 4; kill -TERM -- -$L 2> /dev/null; bash "$R/gazebo_models/scripts/ros_clean.sh" > "$OUT/$N.clean.txt" 2>&1
