# The world editor

**Workbench → World editor.** Draw a level on a 0.5 m grid: walls, boxes, the start and goals. Undo and redo
freely.

- **Check** (live, MODEL): the level is valid, COCO fits at its start, and each goal is reachable (with its path
  length).
- **Play it**: the level opens in Play as any other world.
- **Share**: a level link carries the whole level.
- **Download as ROS 2 package**: a `coco_level_<id>` package with the Gazebo world, the Nav2 map and parameters,
  and `run_goals`, which sends your goals to Nav2 and writes a results file. Its README gives two ways to run it:
  inside the `coco-ros2` image (nothing else to install) or on your own ROS 2 Jazzy.

![The world editor](img/world-editor.png)

To drive your level with your own planner, export it from the Algorithm Studio, put the two packages side by side,
and launch the level with `user_package:=coco_user_<name>` (the package READMEs show the command).
