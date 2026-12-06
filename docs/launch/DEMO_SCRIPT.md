# Demo video: shot list (v3.0.0; publishing is Gautham's)

**The video:** [v3.0.0 demo](https://github.com/GauthamCodes/coco-labs/blob/v3.0.0/docs/launch/video/coco_lab_demo.mp4) (66.4 s, 1280×720, H.264, 2.8 MB, no sound). See the current [V4 demo](DEMO_V4.md).

**How it was made.** Playwright's own screen capture of the site, driven by
[`lab_web/tools/v3/demo_video.mjs`](../../lab_web/tools/v3/demo_video.mjs), then cut by
[`lab_web/tools/v3/cut_demo.py`](../../lab_web/tools/v3/cut_demo.py).
- **What the cut does:** it removes only loading waits, and plays the experiment's runs at 3× (the caption says
  so). The captions name what is on screen. Nothing was added that the page did not show.
  - Source times for every segment: [`video/cut.json`](video/cut.json); the recorder's marks:
    [`video/recording.json`](video/recording.json).
- **The site:** the v3.0.0 release build (commit `45004f9`, with the re-audit's fixes), served locally from
  `lab_web/dist` on 2026-12-02.
  It is the same code the public site deploys. Recording locally avoided the browser's "allow localhost"
  prompt, which a visitor answers once.
- **The LIVE shot:** a real `ghcr.io/gauthamcodes/coco-ros2` container on the laptop (image digest
  `sha256:38209d56…`, built 2026-11-30), level `depot`. It is COCO's ROS 2 stack with Nav2 in Gazebo: a
  simulation, never hardware.
- **Machine:** laptop (i5-13420H, RTX 4050 through ANGLE), balanced power, on AC.

| # | Time | Shot | Caption on screen | Voice-over (suggested; record over it if wanted) |
| --- | --- | --- | --- | --- |
| 1 | 0:00–0:04 | Title, with the first-visit welcome card | COCO Lab: a ROS 2 robot in your browser | "This is COCO, a ROS 2 robot, modelled in your browser. No install." |
| 2 | 0:04–0:08 | Play, Free Drive in the Depot: W, A, W | Play: drive COCO (MODEL) | "Drive it like a game…" |
| 3 | 0:08–0:14 | The SIM view: frames, LiDAR, costmap | SIM: what COCO computes, drawn the way RViz would | "…then press V and see what it computes, the way RViz would draw it." |
| 4 | 0:14–0:26 | Workbench: the default experiment runs (3×), then the results | Workbench: an experiment / the runs (3x) / results with intervals, shareable as a link | "The Workbench turns that into experiments with honest statistics, shared as links that reproduce exactly." |
| 5 | 0:26–0:39 | Algorithm Studio: the A\* starter runs in the sandbox, and its expansions and path appear | Algorithm Studio: write a planner in Python, watch it think | "Write your own planner in Python against ROS 2-shaped messages, and watch it think." |
| 6 | 0:39–0:54 | Play → Connect to ROS 2 → the chip turns LIVE → drive → a goal → the MODEL vs LIVE panel | Connect to ROS 2: Nav2 in Gazebo in Docker, LIVE (a simulation) | "One Docker command runs COCO's full ROS 2 stack, Nav2 in Gazebo, and the page drives it live: the same goal in the model and in ROS 2, side by side." |
| 7 | 0:54–1:06 | Workbench → Fleet: 4 COCOs in the 3D SIM view (CBS plans), robot\_1 driven | Fleet: 4 COCOs, each with its TF, footprint and plan (MODEL) | "And fleets: four COCOs, each with its frames, footprint and plan. Every number in COCO Lab links to its evidence. Try it: the link is below." |

End card (add when editing, if wanted): the live URL; the repository URL; "MODEL = browser model · STACK / LIVE =
ROS 2 in Gazebo (a simulation) · no physical robot".

## The README GIFs (cut from the same recording)

- [V3 Play GIF](https://github.com/GauthamCodes/coco-labs/blob/v3.0.0/docs/launch/gifs/play.gif) covers shots 2–3 at 640 px and 10 fps.
- [V3 Workbench GIF](https://github.com/GauthamCodes/coco-labs/blob/v3.0.0/docs/launch/gifs/workbench.gif) covers shot 4's runs at 3× speed and the results.
- [V3 Fleet GIF](https://github.com/GauthamCodes/coco-labs/blob/v3.0.0/docs/launch/gifs/fleet.gif) covers shot 7.

## Facts the voice-over relies on (check each before publishing)

| Shot | Fact | Evidence |
| --- | --- | --- |
| 4 | experiment links reproduce exactly; every tick hashed, the same in 4 engines | [docs/v2/r1/R1_RESULTS.md](../v2/r1/R1_RESULTS.md), [docs/v2/r2/data/r29/determinism_v2.json](../v2/r2/data/r29/determinism_v2.json) |
| 5 | the same file runs as a ROS 2 node with Nav2 in Gazebo | [docs/v2/r2/data/r27/summary.json](../v2/r2/data/r27/summary.json) |
| 6 | LIVE drives Nav2 in Gazebo in the container; STOP latches | [docs/v2/r5/R5_RESULTS.md](../v2/r5/R5_RESULTS.md), [docs/v3/data/a2_fixes/](../v3/data/a2_fixes/) |
| 7 | 4 robots, CBS; 60 fps on an emulated phone (not said in the voice-over) | [docs/v3/data/b_sim3d/](../v3/data/b_sim3d/) |
