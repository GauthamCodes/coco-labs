# Guides to COCO Lab

COCO Lab is a site about one robot: COCO, a small warehouse robot with four wheels, a laser and an arm. You can drive it,
see how it finds its way, and test your own ideas on it, in the browser: <https://gauthamcodes.github.io/coco-labs/>

**There is no physical COCO.** What drives it is one of three things, and every screen on which it drives says which:

- **Browser model**: a model of COCO that runs in the page. It is quick, and it always gives the same result for the same input. It
  leaves out friction, contact forces and tipping.
- **Recorded ROS 2**: COCO's own software, written for ROS 2, driving in the Gazebo simulator, recorded.
- **Live ROS 2**: the same software, running now, on a computer GitHub lends you or on yours.

In the data, the downloads and these documents they are called MODEL, STACK and LIVE.

| Who you are | Where to start |
| --- | --- |
| New here | [Your first visit](first-visit.md) |
| Learning about robots | [For students](student.md) |
| Comparing methods, or writing a paper | [For researchers](researcher.md) |
| Working with ROS 2 | [For ROS developers](ros-developer.md) |

| To look something up | |
| --- | --- |
| [Experiments that others can repeat](experiments.md) | set one up, share it, download it |
| [Writing an algorithm](algorithm-api.md) | what your code gets, and what it gives back |
| [COCO's real software](docker-live.md) | on GitHub's computer or on yours |
| [Drawing a world](world-editor.md) | draw it, drive in it, take it to ROS 2 |

The pictures are from version 8. [What changed](../../CHANGELOG.md).
