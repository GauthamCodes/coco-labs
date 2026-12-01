# Docker and Live ROS 2

COCO's ROS 2 stack (Nav2, Gazebo, `cmd_vel_arbiter`) runs headless in one Docker image. The site connects to it
and shows **LIVE** data: a Gazebo simulation running now on your machine, never hardware.

## 1. Start the stack

```bash
docker run --rm -p 8765:8765 -p 8766:8766 ghcr.io/gauthamcodes/coco-ros2 --level depot
```

The first pull downloads about 0.9 GB (about 2.7 GB unpacked; Docker with the containerd image store may report
more, because it keeps the download too). Wait for **READY** in the log (about 35–40 s on a laptop). The log also
prints a **CONTROL CODE**.

## 2. Connect

In **Play → Free Drive** (the same level as the container: `--level depot` is the Depot), press the plug button,
**Connect to ROS 2**, and enter the control code.

**Your browser will ask** whether this website may reach devices on your local network. Choose **Allow**: the site
(on github.io) is reaching your own machine (`localhost`). Chromium asks with a permission prompt; Firefox holds the
connection until you answer. Without Allow, LIVE cannot connect.

![The Connect to ROS 2 sheet](img/live-connect.png)

## 3. Drive, set a goal, STOP

- Drive with the stick or **W A S D**: commands go to COCO's gateway, which hands them to `cmd_vel_arbiter`.
- Click or tap the floor for a goal, then **GO**: Nav2 plans and drives. The *MODEL vs LIVE* card runs the same goal
  in the browser model and shows both, side by side.
- **STOP** (or SPACE) at any time: STOP latches; **R** (or holding STOP) releases it.

Ports: **8765** carries the ROS topics (read-only); **8766** is COCO's control gateway. Details and how the image
is built and checked: [`docs/DOCKER.md`](../DOCKER.md).
