#!/bin/bash
# V3 (audit A-P1-3, and the world package README's path A): a world package and a Studio package, generated as
# the site makes them, then built and run INSIDE the image exactly as the README's path A says: colcon build,
# the level launched with the Studio planner (user_package:=coco_user_astar), its goals sent by run_goals.
# Passes when both packages build, the Studio planner's node runs, and at least one goal is SUCCEEDED (the
# results file says how many: run_goals itself exits 1 unless every goal succeeds, so its status is recorded, not
# used). STACK evidence: COCO's ROS 2 stack in Gazebo, a simulation.
#
#   docker/coco-ros2/packages_round.sh IMAGE OUT_DIR [PYTHON]
set -euo pipefail
IMG=$1; OUT=$2; PY=${3:-python3}
HERE=$(cd "$(dirname "$0")/../.." && pwd)
work=$(mktemp -d)
mkdir -p "$OUT"
"$PY" "$HERE/tools/r5/level_package.py" "$HERE/worlds/coco_depot_v1.yaml" --goals 26,6.5 30,11 --out "$work/lvl"
PYTHONPATH="$HERE/coco_lab" "$PY" -m coco_lab.ros2_export "$HERE/coco_lab/coco_lab/templates/planner_astar.py" \
  --name astar --out "$work/user"
PKG=coco_level_coco_depot_v1
chmod -R a+rwX "$work"
start=$(date +%s)
set +e
docker run --rm --ulimit core=0 --name coco-pkgs \
  -v "$work/lvl/$PKG:/ws/src/$PKG" -v "$work/user/coco_user_astar:/ws/src/coco_user_astar" \
  --entrypoint bash "$IMG" -c "
  source /opt/ros/jazzy/setup.bash && source /opt/coco_ws/install/setup.bash &&
  cd /ws && colcon build > /ws/src/$PKG/colcon.log 2>&1 && source install/setup.bash &&
  (ros2 launch $PKG level.launch.py user_package:=coco_user_astar > /ws/src/$PKG/launch.log 2>&1 &) &&
  ros2 run $PKG run_goals --out /ws/src/$PKG/results.json --timeout 300" > "$OUT/packages_round.log" 2>&1
echo "run_goals exit=$?" | tee -a "$OUT/packages_round.log"
set -e
tail -8 "$OUT/packages_round.log"
cp "$work/lvl/$PKG/results.json" "$work/lvl/$PKG/colcon.log" "$work/lvl/$PKG/launch.log" "$OUT/" 2>/dev/null || true
echo "seconds=$(( $(date +%s) - start ))" | tee -a "$OUT/packages_round.log"
grep -q "Summary: 2 packages finished" "$OUT/colcon.log" || { echo "colcon did not build both packages"; exit 1; }
grep -q "coco_user_astar" "$OUT/launch.log" || { echo "the Studio planner's node never started"; exit 1; }
"$PY" - "$OUT/results.json" <<'EOF'
import json, sys
d = json.load(open(sys.argv[1]))
print(f"packages round: {d['succeeded']} of {d['goals']} goals SUCCEEDED ({d['evidence_class']})")
sys.exit(0 if d['succeeded'] >= 1 else 1)
EOF
