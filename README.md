# COCO Lab

**COCO is a simulated warehouse robot you can drive in your browser.** You can also see how a robot finds its way, and
test your own ideas on it. There is nothing to install.

[Open COCO Lab](https://gauthamcodes.github.io/coco-labs/) · [User guide](docs/guide/README.md) · [Changelog](CHANGELOG.md)

![Driving COCO through an aisle of the Depot. The coloured lines are its laser, red where something is near and blue where it is far](docs/guide/img/drive.jpg)

| | |
| --- | --- |
| ![The Depot from above, its walls cut open. Two searches for the same path spread over its floor in colour](docs/guide/img/searches.jpg) | ![The first page of a chapter: every beam of COCO's laser, in the colour of its distance](docs/guide/img/laser.jpg) |

- **[Drive](https://gauthamcodes.github.io/coco-labs/drive/)**: two worlds and three challenges. COCO's laser is on, and it finds its own way to a
  place you choose.
- **[Learn](https://gauthamcodes.github.io/coco-labs/learn/)**: a small book of fourteen chapters. Each starts with a question and has something to
  try. On ten more pages you write a piece of a robot in Python.
- **[Build](https://gauthamcodes.github.io/coco-labs/build/)**: COCO beside the file that describes it (URDF). Change a number and the robot
  changes. Or open a robot of your own.
- **[Research](https://gauthamcodes.github.io/coco-labs/research/)**: seven questions, each answered by many runs that your browser can repeat exactly.
  Test your own method, compare two, and see how often the browser model and ROS 2 agree. The fixed sets of routes behind the
  leaderboard are [COCO-Bench v1](docs/bench/v1/README.md); [sending in a method](leaderboard/CONTRIBUTING.md) is open to everyone.
- **[Real ROS 2](https://gauthamcodes.github.io/coco-labs/ros2/)**: COCO's own software, ROS 2 and Nav2, drives it in the Gazebo simulator, on a
  computer that GitHub lends you or on yours. [Your own robot](docs/v4/ROS2.md) can show what it sends, too.

Every screen on which COCO drives says what drives it: the **browser model** (the data calls it MODEL), **recorded ROS 2** (STACK: the full software in
Gazebo) or **live ROS 2** (LIVE: the same, running now). Nobody has built COCO: everything here is a simulation. Failures stay visible.

## Quick starts

**In the browser:** open the live site. The [user guide](docs/guide/README.md) has a page for each kind of
visitor: first visit, student, researcher, ROS developer.

**Natively (Python 3.12, no ROS):**

```bash
git clone https://github.com/GauthamCodes/coco-labs && cd coco-labs
python3 -m venv .venv && .venv/bin/pip install ./coco_lab
COCO_WORLDS=$PWD/worlds .venv/bin/python -m coco_lab.experiments run \
    docs/bench/v1/example_spec.json --out results/      # A* vs Dijkstra on depot-narrow-30
# your own algorithm file:  ... run SPEC.json --algorithm my_planner.py --out results/
```

**COCO's ROS 2 stack in Docker** (Gazebo Harmonic headless, Nav2, `cmd_vel_arbiter`; a simulation, never
hardware):

```bash
docker run --rm -p 8765:8765 -p 8766:8766 ghcr.io/gauthamcodes/coco-ros2 --level depot
# levels: depot, depot_colours, depot_clutter, arena;  docker exec <id> coco-ros2 check
```

Then open [the Drive page for it](https://gauthamcodes.github.io/coco-labs/?view=play&game=free&world=depot&live=1) (it is also under **Real ROS 2**, with Docker) and enter the code the container prints. Port 8766
is the control gateway (`coco.v1` intents only). Port 8765 is a read-only foxglove_bridge. Your browser asks before a website
reaches localhost: choose **Allow**.
- **Size:** the image is an 894 MB download and 2.68 GB unpacked
  ([record](docs/v2/r6/data/a_image_run_46113778162/size.json)). Docker's containerd store reports more,
  because it also keeps the compressed layers.
- **Checked before every push:** CI builds the image, measures it, tests it, and drives a world package and a
  planner package inside it ([workflow](.github/workflows/coco-ros2-image.yml)). Details:
  [`docs/DOCKER.md`](docs/DOCKER.md).

## Cite and licence

Cite COCO Lab and COCO-Bench with [`CITATION.cff`](CITATION.cff) (on the site: About → Cite it). The paper's source,
with every number generated from committed data, is in [`docs/paper/`](docs/paper/). COCO Lab is
[Apache-2.0](LICENSE); asset sources and checksums are in [`docs/v2/ASSETS.md`](docs/v2/ASSETS.md) and, for the pictures, in
[`docs/v10/MEDIA.json`](docs/v10/MEDIA.json).

The plan COCO Lab was built from is kept as a record in [PLAN.md](PLAN.md).
