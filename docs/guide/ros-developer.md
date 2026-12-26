# For ROS developers

There are four ways between this site and ROS 2.

1. **Your planner in Nav2.** Write it in **Test your own method**, test it on 50 routes in the browser, then press **Get it as a ROS 2 package**.
   You get `coco_user_<name>`, which runs the same file, unchanged, as a ROS 2 node. [What your code gets and gives](algorithm-api.md)
2. **Your world in Gazebo.** Draw it in **Draw a world** and press **Download it for ROS 2**: a Gazebo world, the Nav2 map and settings, and a program that
   sends COCO to your goals. [More](world-editor.md)
3. **COCO's whole software, driven from the site.** Nav2, Gazebo and COCO's own nodes, on [a computer GitHub lends you](https://gauthamcodes.github.io/coco-labs/ros2/) or
   [on yours](docker-live.md).
4. **Your own robot on the page.** With `foxglove_bridge` running, [Your own robot](https://gauthamcodes.github.io/coco-labs/?view=live&robot=external) shows its map, laser, frames and plan,
   and lets the browser model drive the same route beside it. It only listens, until you allow it to drive.

The packages build with `colcon` in the `coco-ros2` image; their READMEs have the commands. Our CI builds one of each there with every new image, and
drives them.

**Who may turn the wheels.** In COCO's software one node does, `cmd_vel_arbiter`. STOP comes before a person's hand, and a person's hand before the robot's
own plans. The site speaks to COCO's gateway (`coco.v1`) and never publishes a topic.

While you drive, the key **P** shows what COCO's programs tell each other: the nodes, the topics and what is written to the log. With the browser model the names are
those of the real software, and the page says that it is the model.

![What COCO's programs tell each other, beside the drive](img/nodes.jpg)
