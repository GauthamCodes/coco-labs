# COCO Lab V5 status

2026-12-08. Gautham lifted the V4 feature freeze and retained the V4 authority and boundaries. The worktree is `~/coco_labs_ws/worktrees/v5` on `v5/product`, based on main at `ce63db81`, after the `v4.0.0` release commit `af0488d3`.

Gautham’s 2026-12-07 direction prioritises the product. Curious players, students and researchers should be able to explore robotics hands-on. Put specialist options under Advanced.

The [V4 live results](../v4/V4_RESULTS.md) record all 12 first goals, the full personas, 60.19 fps Play and the 155.073 s landscape research journey. The Learn startup repeat median was 1.194 s after a previous 0.504 s. Use live comparisons on AC.

## V5.1 · In progress

The checkpoint passes when the Concepts hub and the four initial playgrounds work through the normal routes, the Learn startup change is checked, and the deployed step passes live smoke and measurement. Existing code includes the differential-drive and LiDAR methods in Sketch and Arena, the Python grid planners and RRT, and the live MCL and EKF filters. Rendering can use the existing model traces without a second implementation of the algorithms.

Pending and non-blocking from V4 are the physical phone run by Gautham, local real-container driving timings and remote ROS 2 forwarding.

The first four playgrounds run the shipped MODEL. Motion uses the wheel geometry and Sketch odometry. Sensing uses the Arena’s real noise and dropped-reading settings. Planning uses the grid search traces and the COCO-Bench Theta*/RRT implementations. Localisation puts the existing particle and Kalman filters side by side on the same scans and wheel readings. The scenes are teaching inputs, with links to the corresponding lesson, experiment, game and ROS 2 evidence.

Learn loads a 3,152-byte prediction preview for the first guided lesson. The full 229,390-byte course starts after the preview appears. A browser check held back the full course, graded the prediction, then opened Observe and the glossary after release. Further AC samples of the released V4 desktop Learn goal took 3.422 s, 2.423 s and 0.890 s, using the matched first-goal tool. Keep those alongside the original V4 profile median of 1.194 s and compare each sampling method with its V5 equivalent.

Local web tests passed (708). The built site check passed and its core model archive still matches V4. Hosted checks, Pages smoke and fresh AC measurements are required before closing this step. V5.2 through V5.5 are open.

[PR #71](https://github.com/GauthamCodes/coco-labs/pull/71) merged as `2d1ed767`. All six exact-head hosted checks passed, including [Lab determinism, parity and the real COCO container wizard](https://github.com/GauthamCodes/coco-labs/actions/runs/48103684554). The [Pages workflow](https://github.com/GauthamCodes/coco-labs/actions/runs/48119668578) is building that merge. The live tab was opened on V4 before deployment so the smoke test can check the update notice.

All eight local desktop and landscape concept checks, 330 Python tool tests and 708 web unit tests passed. The first full local package run reported two lint failures in unchanged diagnosis files. Both reproduced on the exact v4.0.0 source. The launch and static Nav2 smoke tests passed with a private COCO overlay. A static smoke retry initially saw a stale raw plan, then passed on both V4 and the V5.1 head.

## V5.2 · Preparation

The second checkpoint uses the existing occupancy grid and costmap layers, Pure Pursuit and DWA, Depot actor and replanning rules, Grasp Assist and the fleet planner. The exploration scene picks routes to the edges of its scan-built map using the existing grid search. The PID response is the stated simulation of a unit mass with drag. It makes no claim about COCO’s motors. The ROS 2 guide opens the existing connections with the visitor’s selected message in view.

Local native checks confirmed the aisle case with two robots that deadlock when planning alone and reach both goals with prioritised planning or CBS. In the head-on forklift example, the full safety rules produced one new route and zero ticks with contact. The static grasp cases distinguish the finger width, magnet and arm reach.

[All 14 browser checks](data/v52-preview/browser.json) passed across desktop and emulated phone landscape. Checks included a dragged map obstacle, spread of costs, lookahead, DWA refusing trajectories, PID overshoot, the forklift replan, exploration, four grasp outcomes and two to four robots planning. The [guided ROS 2 connection](data/v52-preview/ros2.json) stayed read-only with a ROS 2 Jazzy test publisher through Foxglove Bridge. It received `/scan`, `/odom`, `/tf`, `/tf_static`, `/map` and `/plan` in four fixture frames. Live performance and live smoke remain open.
