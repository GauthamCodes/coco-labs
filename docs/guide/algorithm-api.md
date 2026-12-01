# The algorithm API (`coco.algorithm.v1`)

Write **one** of three functions in a Python file of its own:

```python
def plan(costmap, start, goal, ctx):          # -> list of Pose2D, or None when there is no path
def control(state, scan, path, ctx):          # -> Twist
def localise(odom, scan, map, ctx):           # -> PoseWithCovariance
```

The arguments have the fields and nesting of the ROS 2 messages COCO's stack carries (`nav2_msgs/Costmap` with raw
costs 0–255, `nav_msgs/OccupancyGrid`, `sensor_msgs/LaserScan`, `nav_msgs/Odometry`, `geometry_msgs/Twist`), so
the same file runs in the browser, natively and as a ROS 2 node.

`ctx` gives you:

| | |
| --- | --- |
| `ctx.rng` | seeded random numbers: the only randomness allowed (so a run repeats exactly) |
| `ctx.robot` | COCO's footprint radius and limits |
| `ctx.step()` | the step budget (call it in your loops) |
| `ctx.time`, `ctx.params`, `ctx.memory` | sim time, your parameters, memory kept across the calls of one run |
| `ctx.emit(kind, **data)` | draws your algorithm's thinking with the same layers the built-ins use |

**Imports allowed:** `math`, `random`, `heapq`, `collections`, `itertools`, `functools`, `bisect`, `typing`,
`dataclasses` and `coco_lab.api`. Anything else is refused before the file runs (the Studio says why).

## In the Studio

1. **Workbench → Algorithm Studio.** Pick a starter (A*, greedy, pure pursuit, a particle filter, or empty).
2. **Run** on a scenario: the Studio draws what your code emits and checks its output (a path must be clear;
   commands are clamped to COCO's limits).
3. **Benchmark it** on a whole suite against the built-ins (it becomes a Workbench experiment).
4. **Share**: a code link carries your file; whoever opens it sees the code and runs it only if they press
   *Run this code*.
5. **Export as ROS 2 package** (see the [ROS developer](ros-developer.md) guide).

The built-in RRT, RRT*, PRM, Hybrid-A*, Lazy Theta* and EKF + scan matching are written through this same API:
read them in `coco_lab/coco_lab/algorithms/` in the repository.

![The Algorithm Studio](img/studio.png)
