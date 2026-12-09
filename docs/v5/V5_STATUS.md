# COCO Lab V5 status

2026-12-08. Gautham lifted the V4 feature freeze and retained the V4 authority and boundaries. The worktree is `~/coco_labs_ws/worktrees/v5` on `v5/product`, based on main at `ce63db81`, after the `v4.0.0` release commit `af0488d3`.

Gautham’s 2026-12-07 direction prioritises the product. Curious players, students and researchers should be able to explore robotics hands-on. Put specialist options under Advanced.

The [V4 live results](../v4/V4_RESULTS.md) record all 12 first goals, the full personas, 60.19 fps Play and the 155.073 s landscape research journey. The Learn startup repeat median was 1.194 s after a previous 0.504 s. Use live comparisons on AC.

## V5.1 · Concepts and Learn

The checkpoint passes when the Concepts hub and the four initial playgrounds work through the normal routes, the Learn startup change is checked, and the deployed step passes live smoke and measurement. Existing code includes the differential-drive and LiDAR methods in Sketch and Arena, the Python grid planners and RRT, and the live MCL and EKF filters. Rendering can use the existing model traces without a second implementation of the algorithms.

Pending and non-blocking from V4 are the physical phone run by Gautham, local real-container driving timings and remote ROS 2 forwarding.

The first four playgrounds run the shipped MODEL. Motion uses the wheel geometry and Sketch odometry. Sensing uses the Arena’s real noise and dropped-reading settings. Planning uses the grid search traces and the COCO-Bench Theta*/RRT implementations. Localisation puts the existing particle and Kalman filters side by side on the same scans and wheel readings. The scenes are teaching inputs, with links to the corresponding lesson, experiment, game and ROS 2 evidence.

Learn loads a 3,152-byte prediction preview for the first guided lesson. The full 229,390-byte course starts after the preview appears. A browser check held back the full course, graded the prediction, then opened Observe and the glossary after release. Further AC samples of the released V4 desktop Learn goal took 3.422 s, 2.423 s and 0.890 s, using the matched first-goal tool. Keep those alongside the original V4 profile median of 1.194 s and compare each sampling method with its V5 equivalent.

Local web tests passed (708). The built site check passed and its core model archive still matches V4. Hosted checks, Pages smoke and live results appear below.

[PR #71](https://github.com/GauthamCodes/coco-labs/pull/71) merged as `2d1ed767`. All six exact-head hosted checks passed, including [Lab determinism, parity and the real COCO container wizard](https://github.com/GauthamCodes/coco-labs/actions/runs/48103684554). The live smoke verified the update notice in a tab opened on V4 before deployment.

All eight local desktop and landscape concept checks, 330 Python tool tests and 708 web unit tests passed. The first full local package run reported two lint failures in unchanged diagnosis files. Both reproduced on the exact v4.0.0 source. The launch and static Nav2 smoke tests passed with a private COCO overlay. A static smoke retry initially saw a stale raw plan, then passed on both V4 and the V5.1 head.

## V5.2 · Applied playgrounds

The second checkpoint uses the existing occupancy grid and costmap layers, Pure Pursuit and DWA, Depot actor and replanning rules, Grasp Assist and the fleet planner. The exploration scene picks routes to the edges of its scan-built map using the existing grid search. The PID response is the stated simulation of a unit mass with drag. It makes no claim about COCO’s motors. The ROS 2 guide opens the existing connections with the visitor’s selected message in view.

Local native checks confirmed the aisle case with two robots that deadlock when planning alone and reach both goals with prioritised planning or CBS. In the head-on forklift example, the full safety rules produced one new route and zero ticks with contact. The static grasp cases distinguish the finger width, magnet and arm reach.

[All 14 browser checks](data/v52-preview/browser.json) passed across desktop and emulated phone landscape. Checks included a dragged map obstacle, spread of costs, lookahead, DWA refusing trajectories, PID overshoot, the forklift replan, exploration, four grasp outcomes and two to four robots planning. The [guided ROS 2 connection](data/v52-preview/ros2.json) stayed read-only with a ROS 2 Jazzy test publisher through Foxglove Bridge. It received `/scan`, `/odom`, `/tf`, `/tf_static`, `/map` and `/plan` in four fixture frames. Live performance and smoke appear below.

## V5.1 and V5.2 · Live

- V5.1 [Pages workflow](https://github.com/GauthamCodes/coco-labs/actions/runs/48119668578) succeeded. [Smoke](data/v51-live/smoke.json) passed 9/9 and [the four playgrounds](data/v51-live/concepts-functional.json) passed on desktop and emulated landscape. The [V4 archive hash](data/v51-live/live-model.sha256) matched.
- AC desktop Learn median in the repeated startup profile improved from V4’s 1.194 s to 0.640 s. Other samples were 0.500 s and 3.791 s. Matched first-goal results were 0.688 s desktop median, 0.692 s landscape, and 0.665 s portrait, against V4’s canonical live 1.334 s, 1.478 s and 1.282 s. [Startup profile](data/v51-live/startup-profile.json) · [Matched first-goal samples](data/v51-live/learn-first-goal.json)
- V5.1’s four playgrounds took 8.026–8.373 s from the live homepage to the first comparison under the landscape 4G/4× CPU proxy on AC. Median requestAnimationFrame cadence was 59.88 Hz for each. These are browser scheduling measurements under emulation. [Raw measurements](data/v51-live/concepts-4g.json)
- V5.2 [PR #72](https://github.com/GauthamCodes/coco-labs/pull/72) merged as `696b2a2d`. [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48133782986) succeeded, [smoke](data/v52-live/smoke.json) passed 9/9 and [all 14 applied checks](data/v52-live/concepts-functional.json) passed live. The [model archive](data/v52-live/live-model.sha256) again matched. The physical phone, remote ROS 2 forwarding, and local real-container driving timings carry forward. The later V5.2 RTX 4050 measurement is below.

## V5.3 · In progress

The home and navigation reuse V4’s guided starts and the existing settings. Play reuses its existing sound, vibration, goals and progress. Help draws definitions from the course glossary and remembers tours on the device. The homepage clip is a recording of the running browser model on the live site.

V5.2’s seven live landscape checks reached a first comparison in 4.451–14.604 s under the same AC, 4G and 4× CPU proxy. Each recorded 59.88 Hz median requestAnimationFrame cadence. The ROS 2 guide timing covers the guide’s first message explanation. The connection used a separate fixture check. [V5.2 timing record](data/v52-live/concepts-4g.json)

The [local home check](data/v53-preview/browser.json) passed on desktop and emulated landscape and portrait. It checked the five starts, real 10-second clip, reduced motion, glossary, saved tour, keyboard dismissal and graded first lesson. The [hero capture](data/v53-hero/capture.json) records the live V4 build and model poses. Full-site wording review and measured V5.3 live timing remain open.

[PR #73](https://github.com/GauthamCodes/coco-labs/pull/73) remains open. The hosted chase-camera check passed all 80 poses after Play help moved away from the compact landscape objective. Its separate Sim layout check found an overlap with the Sim caption. The latest head gives those two elements separate space. The recheck passed all 80 poses and four SIM layouts across desktop and three emulated landscape sizes. It also passed all three home checks on public staging. The exact-head gate and production live smoke remain open.

## V5.4 · Production preview

The candidate adds an offline manifest and cache, recovery for missing WebGL, WebAssembly and workers, site privacy and credits, an editable GitHub issue preview, public share pages, a sitemap, and a daily Pages smoke workflow. The existing build-hash service-worker safeguards stay in place. The [release runbook](../RELEASING.md) documents the rollback command and the public, no-cost staging repository.

The initial preview passed ten-route checks in Chromium 156.0.8078.4, Firefox 157.0 and WebKit 27.2. Chromium passed the installability check and opened Play, Concepts and Learn offline after one visit. The automated accessibility checks reported no violations across ten routes. Native Safari and physical Android checks remain open. [Browser support](SUPPORT.md)

[PR #74](https://github.com/GauthamCodes/coco-labs/pull/74) is open. Its [public GitHub Pages preview](https://gauthamcodes.github.io/coco-labs-staging/pr-74/) served the expected source SHA and concept metadata. Production browser and performance checks, daily smoke execution and live deployment are open.

## Resume from this checkpoint

[Claude handoff](V5_HANDOFF.md) records the two open PRs, the legacy browser test fix, how to resume the merge and deploy gates, and the V5.5 branch.

V5.2 Play drew a median 59.755 fps across 60 windows on the RTX 4050 with AC power and the balanced profile. V4 drew 60.193 fps. The V5.2 run recorded zero WebGL context losses and browser errors. This is an intermediate sample. Three fresh V5.2 desktop Play starts took 37.641–41.547 s. In those traces, the Pyodide WASM request took 15.356–18.280 s, compared with 0.223 s in the first recorded V4 desktop trace. V5.5 prepares a fix for competing offline downloads during cold Play and Research. Production before/after evidence remains open. [Raw AC data](data/v52-live/rtx-preflight/)

The [public staging deploy](https://github.com/GauthamCodes/coco-labs-staging/actions/runs/48329194084) published both PR paths. The [preview production browser run](data/v54-preview/browsers.json) passed across three engines, and [update isolation](data/v54-preview/update-isolation.json) passed all nine checks. These are preview checks. [Home and compact Play staging evidence](data/v53-staging/)

## V5.5 · Preparation

[The usability kit](HUMAN_TEST_KIT.html) has five tasks for a 15-minute session. Chromium printed the script and separate results sheet on two pages in both A4 and Letter. [The landscape feedback check](data/v55-preview/feedback.json) verified each response stays in its browser profile, survives reload and can be downloaded with the saved notes. The human sessions, independent live audit, final timings, refreshed live media and release are open.
