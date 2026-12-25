# Writing an algorithm

Write **one** of three functions in a Python file of its own (`coco.algorithm.v1`):

```python
def plan(costmap, start, goal, ctx):          # -> list of Pose2D, or None when there is no path
def control(state, scan, path, ctx):          # -> Twist
def localise(odom, scan, map, ctx):           # -> PoseWithCovariance
```

What they get has the fields of the ROS 2 messages in COCO's own software (`nav2_msgs/Costmap` with raw costs from 0 to 255,
`nav_msgs/OccupancyGrid`, `sensor_msgs/LaserScan`, `nav_msgs/Odometry`, `geometry_msgs/Twist`). So the same file runs in the browser, on your computer
and as a ROS 2 node.

`ctx` gives you the rest:

| | |
| --- | --- |
| `ctx.rng` | random numbers with a seed. No others are allowed, so that a run can be repeated exactly |
| `ctx.robot` | COCO's radius and its limits |
| `ctx.step()` | counts one step of your loops against the limit |
| `ctx.time`, `ctx.params`, `ctx.memory` | the time in the simulation, your settings, and what you want to keep from one call to the next |
| `ctx.emit(kind, **data)` | draws what your algorithm is thinking, as COCO's own methods do |

**You may import** `math`, `random`, `heapq`, `collections`, `itertools`, `functools`, `bisect`, `typing`, `dataclasses` and `coco_lab.api`. Anything else is
refused before the file runs, and the page says why. [Every detail](../v2/r2/API.md).

## On the site

**Research → Test your own method.**

1. Start from a working one: A\*, greedy, pure pursuit, a particle filter, or an empty file.
2. **Run it** on one route. The page draws what your code does and checks what it gives back: a path must be free, a speed must be one COCO can drive.
3. **Test it on all 50 routes**, beside the built-in methods you choose. One route can be luck.
4. **Copy a link to it**: the link holds your file. Whoever opens it reads the code first, and it runs only when they press a button.
5. **Get it as a ROS 2 package**. [For ROS developers](ros-developer.md)

![The editor, and what the code did on one route](img/studio.jpg)

RRT, RRT\*, PRM, Hybrid-A\*, Lazy Theta\* and the EKF with scan matching are written with these three functions too. Read them in
[`coco_lab/coco_lab/algorithms/`](../../coco_lab/coco_lab/algorithms).
