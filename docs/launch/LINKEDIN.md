# LinkedIn post (draft for COCO Lab v3; publishing is Gautham's call)

The post text is plain, with no brackets. Each claim's evidence is in the comment block under it (invisible when
this file is rendered; open the raw file to check before posting). Author: Gautham (no affiliation). Recheck
every line against the live site on the day of posting.

## Long version

COCO Lab v3 is out: a robotics lab that runs entirely in your browser, and is honest about what it is.

COCO is a small ROS 2 robot I designed. In COCO Lab you can drive it, see what its planners and controllers
compute (in an RViz-style SIM view), take a free 10-module course, run experiments and benchmark your own
algorithm. Under the game is a deterministic Python model of the robot running in your browser. Every simulation
tick is hashed, and the same run gives the same hashes in 4 engines, with 0 mismatched ticks.

<!-- evidence:
10 modules, 20 lessons: docs/v2/r4/R4_STATUS.md (R4.3-R4.4 row: "20 lessons"); lab_web/course/
4 engines, 0 mismatches: docs/v2/r2/data/r29/determinism_v2.json (paper macros \DetEngines, \DetMismatches)
SIM view: docs/v2/g2/ (G2 Sim Identity); live site
-->

What's in it:
🔹 COCO-Bench v1: 12 frozen suites (450 scenarios) for planning, control, localisation and a fetch task, with
held-out scenarios
🔹 Bring your own algorithm: write a planner in Python against ROS 2-shaped messages. It runs in a sandbox in
the browser (68 of 68 escape probes blocked in each of 3 browsers), and the same file exports as a ROS 2 node for
Nav2 in Gazebo
🔹 Connect to ROS 2: run one Docker image (894 MB download) and the site drives COCO's full ROS 2 stack, Nav2 in
Gazebo, live on your machine
🔹 Fleets: 4 COCOs planning together, drawn in 3D with each robot's TF frames, footprint and plan

<!-- evidence:
12 suites, 450 scenarios: coco_lab/coco_lab/benchmarks/*.v1.json; docs/paper/generated/suites_table.tex
68/68 probes, 3 browsers: docs/v2/r2/data/r29/escape_*.json (\EscapeProbesBlocked, \EscapeBrowsers)
exports to a ROS 2 node with Nav2 in Gazebo: docs/v2/r2/data/r27/summary.json
Docker LIVE: docs/v2/r5/R5_RESULTS.md; 894 MB = registry_compressed_bytes 893,630,665 in
  docs/v2/r6/data/a_image_run_46113778162/size.json (unpacked 2,677,612,582 B)
fleet 3D: docs/v3/data/b_sim3d/ (4 robots, 60 fps median on an EMULATED Nothing Phone (1), laptop GPU)
-->

The result I'm proudest of is a failure. My own leaderboard entry, a Lazy Theta* planner, finds paths shorter
than the grid-optimal length in the browser model (median ratio 0.978, 100 of 100 scenarios). Under Nav2's
controller in Gazebo it reached none of its goals. Logging the costmap under every path the controller received
showed why: 29–45 % of its paths put the robot's centre in inscribed or lethal cost, against at most 8 % for
the planners that reached their goals. A benchmark should show that, not hide it.

<!-- evidence:
author Gautham Anil, 100/100, median path_ratio 0.9780, held-out 20/20:
  leaderboard/results/depot-nav-100/theta_star/result.json
0/5 drives: docs/v2/r2/data/r27/summary.json (\StackThetaDrives); two of the five begin or end on a raised floor that
  Nav2's flat map leaves out (docs/v8.0.1/data/ros2_ends.txt)
29-45 % vs <= 8 %: docs/v2/r3/data/a1/README.md, on the three others (s001, s021, s081)
-->

Before this release, I had an independent agent use the site as four kinds of visitor, given only the URL. It
found 30 defects, 4 of them serious. I fixed those and every major one, then had a second, fresh agent audit
the fixed site: it found 4 more serious ones (STOP missing in portrait, two lesson claims stated more strongly
than their evidence, a wrong label). Those are fixed too, before the release.

<!-- evidence:
30 defects (4 P0, 15 P1, 11 P2): docs/v3/AUDIT.md
fixed: docs/v3/V3_STATUS.md (A2 rows); re-audit: docs/v3/AUDIT2.md (4 P0, 5 P1, 19 P2);
re-audit fixes checked on the live site: docs/v3/data/reaudit_fixes_live/reaudit_probe.json (15/15)
-->

No physical robot exists: every result is labelled MODEL (the browser model), STACK (ROS 2 in Gazebo, a
simulation) or LIVE (that stack running now on your machine).

Try it (no install): https://gauthamcodes.github.io/coco-labs/
Code, paper source and data: https://github.com/GauthamCodes/coco-labs

#ROS2 #Robotics #Navigation #Reproducibility #OpenSource

## Short version

COCO Lab v3: a ROS 2 robot you can drive, benchmark and program in your browser. Deterministic (hash-verified
across 4 engines), a free 10-module course, a benchmark with held-out scenarios, and one Docker command to
drive COCO's full ROS 2 stack (Nav2 in Gazebo, a simulation) from the page. Honest results included: my own
planner wins in the model and fails every drive in ROS 2, and I show why.
https://gauthamcodes.github.io/coco-labs/

<!-- evidence: as above (determinism_v2.json; R4_STATUS.md; benchmarks/*.v1.json; R5_RESULTS.md;
theta_star/result.json + r27/summary.json + r3/data/a1/README.md) -->
