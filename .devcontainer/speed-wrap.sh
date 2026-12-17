#!/usr/bin/env bash
# V8 close, item 5 -- MEASUREMENT ONLY, branch v8/speed-real, never merged. Wraps the image's entrypoint so one
# Codespace can be measured under several COCO_VARIANTs: restore the files variant.py edits from copies taken at
# build time, take the variant from /workspaces/coco_variant (persists across Codespace stop/start), run the real
# entrypoint. A stop/start then measures the next variant without a rebuild.
set -u
P=/opt/coco-pristine
if [ -d "$P" ]; then
  rm -rf /opt/coco/levels && cp -a "$P/levels" /opt/coco/levels
  rm -rf /opt/coco_ws/install/gazebo_models/share/gazebo_models && cp -a "$P/gazebo_models" /opt/coco_ws/install/gazebo_models/share/gazebo_models
  cp -a "$P/navigation_launch.py" /opt/ros/jazzy/share/nav2_bringup/launch/navigation_launch.py
fi
if [ -f /workspaces/coco_variant ]; then
  V=$(tr -d '[:space:]' < /workspaces/coco_variant)
  [ "$V" = none ] && V=''
  export COCO_VARIANT="$V"
  echo "[speed-wrap] COCO_VARIANT='${COCO_VARIANT}' (from /workspaces/coco_variant)" >&2
else
  echo "[speed-wrap] COCO_VARIANT='${COCO_VARIANT:-}' (environment; no /workspaces/coco_variant)" >&2
fi
exec /opt/coco/bin/coco-ros2.real "$@"
