# V6.3 URDF Studio · evidence

`desktop.json` and `phone.json` come from `lab_web/tools/v6/urdf_check.mjs` (real Chromium, RTX 4050; the phone run uses the
emulated Nothing Phone (1) viewport, no CPU throttle). Screenshots are a selection, re-encoded as JPEG.

The public robots are **not committed**; they come from the ROS 2 Jazzy install on the laptop (all Apache-2.0) and are rebuilt with:

```bash
S=/opt/ros/jazzy/share; F=fixtures; mkdir -p $F/tb3/nav2_minimal_tb3_sim/{urdf,models/turtlebot3_model/meshes} $F/tb4/nav2_minimal_tb4_description/urdf
# TurtleBot3 Waffle, exactly as installed (its URDF names models/X.dae; the files are in models/turtlebot3_model/meshes/)
cp $S/nav2_minimal_tb3_sim/urdf/turtlebot3_waffle.urdf $F/tb3/nav2_minimal_tb3_sim/urdf/
cp $S/nav2_minimal_tb3_sim/models/turtlebot3_model/meshes/*.dae $F/tb3/nav2_minimal_tb3_sim/models/turtlebot3_model/meshes/
(cd $F/tb3 && zip -qr ../tb3_waffle.zip nav2_minimal_tb3_sim)
# TurtleBot4, expanded by ROS's own xacro
source /opt/ros/jazzy/setup.bash
xacro $S/nav2_minimal_tb4_description/urdf/standard/turtlebot4.urdf.xacro > $F/tb4/nav2_minimal_tb4_description/urdf/turtlebot4.urdf
cp -r $S/nav2_minimal_tb4_description/meshes $F/tb4/nav2_minimal_tb4_description/
(cd $F/tb4 && zip -qr ../tb4.zip nav2_minimal_tb4_description)
# RRBot (primitives only)
cp $S/dummy_robot_bringup/launch/single_rrbot.urdf $F/rrbot.urdf
# hostile.zip is written by the check itself
G1_GPU=nvidia node lab_web/tools/v6/urdf_check.mjs http://localhost:4719/coco-labs/ out --fixtures $F [--phone]
```
