# Drawing a world

**[Draw a world](https://gauthamcodes.github.io/coco-labs/?view=workbench&tab=editor)** (under **Help → All pages**). Put walls, racks, boxes, a start and goals on a floor, on a grid of half a metre. **Undo** takes back anything.

The page checks the floor while you draw: that COCO fits where it starts, and that it can get to every goal.

![A world, half drawn](img/world.jpg)

Then:

- **Drive in it**: your world opens like the two that are built in.
- **Compare A\* and Dijkstra on it**: the same experiment as on our floors, on yours.
- **Copy a link to it**: the link holds the whole world.
- **Download it for ROS 2**: a package `coco_level_<id>` with the Gazebo world, the Nav2 map and settings, and `run_goals`, which sends COCO to your goals and writes
  down how it went. Its README says how to run it in the `coco-ros2` image, or on your own ROS 2 Jazzy.

To drive it with your own planner, get that [as a ROS 2 package](algorithm-api.md) too, put the two next to each other and start the world with `user_package:=coco_user_<name>`.
