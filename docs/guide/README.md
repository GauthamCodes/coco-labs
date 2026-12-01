# COCO Lab user guide

COCO Lab is a robotics lab in your browser, built around COCO: a small differential-drive robot with an arm and a
magnet gripper. **No physical COCO exists.** What you see is one of three things, and the site always says which:

- **MODEL**: COCO Lab's own robot model (Python, run in your browser): planar kinematics, its LiDAR, Nav2-like
  planners and controllers. Fast, exact and reproducible; no physics.
- **STACK**: COCO's full ROS 2 stack (Nav2, Gazebo) recorded in simulation.
- **LIVE**: your browser connected to that ROS 2 stack running now, in a Docker container on your machine.

Live site: <https://gauthamcodes.github.io/coco-labs/>

## Getting started (pick the one that sounds like you)

| You are… | Start here |
| --- | --- |
| Curious: what is this? | [First visit](first-visit.md) |
| Learning robotics | [Student](student.md) |
| Comparing algorithms, publishing results | [Researcher](researcher.md) |
| Working with ROS 2 | [ROS developer](ros-developer.md) |

## Reference

- [Experiments, links and exports](experiments.md): run an experiment, share it as a link that reproduces exactly,
  export it, open the notebook.
- [The algorithm API](algorithm-api.md): write a planner, controller or localiser in Python.
- [Docker and Live ROS 2](docker-live.md): run COCO's ROS 2 stack and drive it from the site.
- [The world editor](world-editor.md): draw a level, check it, take it to ROS 2.

Everything here was written for COCO Lab v3; the repository's [CHANGELOG](../../CHANGELOG.md) says what changed.
