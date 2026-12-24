# V7.2: COCO's real ROS 2 stack in a visitor's own GitHub Codespace (Gazebo headless, Nav2, the arbiter, the bridge).
# The published image, pinned by digest, plus the hosted profile (camera removed; V8.2: 8 ms physics step, measured
# on a 2-core runner: RTF driving 0.79-0.82 -> 0.99, round gate 20/20 runs; docs/v8/V8_STATUS.md),
# plus this repository's control gateway and entrypoint, so a Codespace always runs the gateway in this commit
# (V7.2 added spawn_urdf). Built by Codespaces from the repository root (devcontainer.json: context "..").
FROM ghcr.io/gauthamcodes/coco-ros2:7.0.0@sha256:c820c430e8328880b75014aa21d55dbd57d6179fc159fcde5aa440fcdaea1cf3
COPY hosting/image/hosted_profile.py /opt/coco/bin/hosted_profile.py
RUN python3 /opt/coco/bin/hosted_profile.py /opt/coco /opt/coco_ws/install/gazebo_models/share/gazebo_models 0.008
ARG SITE=/opt/coco_ws/install/coco_web/lib/python3.12/site-packages/coco_web
RUN test -f "${SITE}/platform_server.py"
COPY coco_web/coco_web/ ${SITE}/
COPY docker/coco-ros2/entrypoint.sh /opt/coco/bin/coco-ros2
COPY docker/coco-ros2/stack_status.py docker/coco-ros2/variant.py /opt/coco/bin/
# V8 close (item 5): the speed change that helped in a real Codespace, baked at build time (so a Codespace
# stop/start never re-applies it): costmap updates local 5 -> 2 Hz, global 5 -> 1 Hz; costmap publishing -> 1 Hz.
# 2026-12-22: without its LiDAR 10 -> 5 Hz part (variant costrates, not rates): 5 Hz scans were 0.2 s apart, exactly
# the collision monitor's source_timeout, which then stopped the robot ~120 times a run and caused Nav2's leg-3
# aborts (docs/v8/V8_STATUS.md).
# V9 trial (2026-12-22, Gautham): lidar8 = LiDAR 8 Hz with a 0.25 s source_timeout, because 10 Hz cost about 24 % of
# the driving speed in a real Codespace. lidar10 on top gives 10 Hz and 0.2 s back, to compare.
RUN python3 /opt/coco/bin/variant.py costrates,lidar8 \
      /opt/coco/levels/world/coco_depot_v1/gazebo_models/worlds/coco_depot_v1.sdf \
      /opt/coco/levels/gen/coco_depot_v1/nav2/nav2_params.yaml \
      /opt/coco_ws/install/gazebo_models/share/gazebo_models /opt/coco/v8_costrates.json
COPY .devcontainer/coco-codespace /usr/local/bin/coco-codespace
RUN chmod 0755 /opt/coco/bin/coco-ros2 /usr/local/bin/coco-codespace \
 && python3 -c "import sys; sys.path.insert(0, '/opt/coco_ws/install/coco_web/lib/python3.12/site-packages'); \
import coco_web.spawn, coco_web.protocol; print('coco_web with spawn_urdf')"
