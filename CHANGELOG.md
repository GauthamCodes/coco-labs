# Changelog

COCO Lab: a browser robotics lab for COCO, a small differential-drive robot with an arm and a magnet gripper.
Every number below comes from a committed record; follow the links. Labels: **MODEL** (the browser model, also run
natively), **STACK** (COCO's full ROS 2 stack in Gazebo), **LIVE** (the browser connected to a ROS 2 stack the
visitor runs). No physical robot exists.

## v3.0.0 — 2026-12 (v2 → v3)

The v2 line (M0–M5) built the lab; v3 is everything since the v2 Arena: a game look, the simulator's identity,
the research workbench, bring-your-own-algorithm, a benchmark and paper, a course, LIVE ROS 2, fidelity, more
algorithms and a fleet — then an independent audit and a coherence pass (V3).

### V3 · Coherent, independently checked, release-ready (2026-12)

*To be completed when V3's parts are merged: the audit and its fixes, the design language and site map,
onboarding, multi-robot in the 3D SIM view, the performance re-check, user documentation, the leaderboard's
weekly full re-verify. See [docs/v3/V3_STATUS.md](docs/v3/V3_STATUS.md).*

### R6 · Follow-ups, fidelity, more algorithms, multi-robot (2026-11-28 to 2026-12-01; PRs #47–#52)

- The coco-ros2 image trimmed 3.80 → 2.68 GB with every check passing.
- LIVE's 2 m truth offset was ours (the map origin); fixed: truth equals Gazebo's pose within 0.00004 m on a test
  route. Actors move in the image and in level packages.
- Localisation v1.1 "active" suites (stop and turn until localised): every built-in and the 2,000-particle MCL
  reference still fail; kept.
- The leaderboard re-verify became a matrix: one job per entry, each under an hour.
- Fidelity knobs (MODEL): LiDAR dropout, odometry presets with Gazebo-measured factors, command latency,
  acceleration limits — off by default with every golden and hash unchanged.
- Six more built-ins written through the public algorithm API: Lazy Theta* (Gautham Anil's leaderboard entry), RRT,
  RRT*, PRM, a forward-only Hybrid-A* and an EKF with scan matching, with COCO-Bench baselines (negative results
  kept: PRM in the Depot; the scan-matching EKF below the plain EKF).
- Multi-robot (MODEL): independent A*, prioritised planning and CBS for fleets of 2–4 COCOs, a `multi-depot-30`
  suite, the Workbench family and a Fleet view.
- Records: [R6 status](docs/v2/r6/R6_STATUS.md).

### R5 · Live ROS 2, Run it in ROS 2, world editor (2026-11-27; PRs #44–#46)

- The public site connects to a ROS 2 stack the visitor runs (the coco-ros2 Docker image) through foxglove_bridge:
  drive, goals, STOP (LIVE). Browsers ask before a website reaches localhost.
- Level packages: a level exported as a ROS 2 package. A world editor.
- Records: [R5 results](docs/v2/r5/R5_RESULTS.md).

### R4 · Learn course (2026-11-10 to 2026-11-24; PRs #38–#43)

- Ten modules, 20 lessons in three tracks (Explorer, Builder, Researcher), 39 exercises graded exactly by one Python
  grader in the browser and natively, a teacher's dashboard, a glossary.
- Records: [R4 results](docs/v2/r4/R4_RESULTS.md).

### R3 · COCO-Bench v1 and the paper (2026-11-09; PR #36)

- 12 frozen suites (450 scenarios) with tiers and datasheets; held-out scenarios from a secret; MODEL baselines for
  every built-in; Gazebo + Nav2 baselines (STACK); a paper whose every number is regenerated from data, and a
  "Reproduce this paper" link reproduced exactly on the live site. Not submitted.
- Records: [docs/paper](docs/paper/), [R3 status](docs/v2/r3/R3_STATUS.md).

### R2 · Bring your own algorithm (2026-11-06; PRs #31–#35)

- The algorithm API (`coco.algorithm.v1`), a locked-down in-browser Algorithm Studio, native parity, a verified
  leaderboard (the first community entry: Lazy Theta*), and the same file run as a ROS 2 node in Gazebo + Nav2.
- Records: [R2 status](docs/v2/r2/R2_STATUS.md).

### R1 · Research Workbench (2026-11-04; PR #30)

- Experiments in the browser with honest statistics; links that reproduce exactly in three browser engines and
  natively; COCO-Bench v0; exports and a notebook; Compare on every world.
- Records: [R1 results](docs/v2/r1/R1_RESULTS.md).

### G2 · Sim identity (2026-10-28; PR #28)

- GAME | SIM views, an RViz-style SIM with telemetry and /rosout, a rosbag2 (MCAP) export, a real Gazebo + Nav2
  ghost; every ROS-looking element labelled MODEL or STACK. Odometry calibrated (turn 1.20 → 1.00).
- Records: [G2 results](docs/v2/g2/G2_RESULTS.md).

### G1 · Game look (2026-10-23; PR #27)

- The game's look and feel; four-engine determinism with 0 mismatches.
- Records: [G1 results](docs/v2/g1/G1_RESULTS.md).
