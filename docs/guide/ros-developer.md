# ROS developer

Choose **Test my own algorithm / connect my ROS 2** on the home page. You can run the Python starter in Studio or follow **Connect to ROS 2 instead** to open the connection page.

1. **Your algorithm as a ROS 2 package.** Write a planner in the **Algorithm Studio** (Workbench → Algorithm
   Studio), press **Export as ROS 2 package**: a `coco_user_<name>` package that runs the same file as a Nav2 node.
   See [The algorithm API](algorithm-api.md).
2. **Drive COCO's full ROS 2 stack (Nav2 in Gazebo, a simulation) from the site (LIVE).** Run the `coco-ros2` Docker image and press
   **Connect to ROS 2** in Play. See [Docker and Live ROS 2](docker-live.md).
3. **Your level as a ROS 2 package.** Draw it in the **World editor** and download it as a package with a Gazebo
   world, the Nav2 map and parameters, and a goal runner. See [The world editor](world-editor.md).

The exported packages build and run inside the `coco-ros2` image with `colcon` (their READMEs give the commands);
COCO Lab's CI builds a world package and a Studio package there and drives them on every image build.

**Safety, in every path:** `cmd_vel_arbiter` is the only publisher to the wheels; STOP wins over teleop, which wins
over autonomy. A connected browser speaks only `coco.v1` intents to COCO's gateway; it never publishes a ROS topic.
