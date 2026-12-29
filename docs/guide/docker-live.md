# COCO's real software

COCO's own programs are written for ROS 2: Nav2, `cmd_vel_arbiter` and the rest, in the Gazebo simulator. They run in one container, without a screen. The
site connects to it and says **Live ROS 2**. It is a simulation that runs now, never a physical robot.

**The easy way needs nothing on your computer:** press **[Run real ROS 2](https://gauthamcodes.github.io/coco-labs/ros2/)** on the site, and GitHub lends you a computer for it, free within its
monthly hours. The rest of this page is for your own computer, with Docker.

## Start it

```bash
docker run --rm -p 8765:8765 -p 8766:8766 ghcr.io/gauthamcodes/coco-ros2 --level depot
```

The first time it downloads about 900 MB. Wait until it says **READY**, about 40 seconds on a laptop. It also prints a **CONTROL CODE**.

## Connect

Open **[Drive, connected to your computer](https://gauthamcodes.github.io/coco-labs/?view=play&game=free&world=depot&live=1)** and enter the code. On the site it is under **Real ROS 2 → On your own
computer**. The Depot is the world you started with `--level depot`.

**Your browser will ask** whether this site may reach devices on your network: allow it. The site has to reach your own computer (`localhost`). Chromium
asks in a small window; Firefox waits until you answer. **Safari never lets a website do that**: for this, use Chrome, Edge or Firefox.

## Drive

Everything works as with the model. **STOP** stops COCO at once and stays on, until you hold it or **R** for a moment. With **Set goal** Nav2 finds the way, and you can
let the browser model drive the same way beside it.

![Connected to COCO's real software in Gazebo. STOP is on until you let it go](img/live.jpg)

To see what its programs know, their map, their plan and who turns the wheels, open **[Inside COCO's ROS 2](https://gauthamcodes.github.io/coco-labs/?view=live&setup=docker)**.

Port **8765** carries the ROS topics, to read only. Port **8766** is COCO's gateway, which takes your commands. [How the image is built and
checked](../DOCKER.md)
