# Independent live COCO Lab audit

- **Build** `568d38f1bfe59dcf778b072f0467af8fed5c5aa47278a739040b0c2454d2dcd0` (V4.6)
- **Site** [COCO Lab](https://gauthamcodes.github.io/coco-labs/)
- **Date** 6 December 2026 IST

Play, both Learn exercises, the 200-run Research journey and both Developer exports reached their requested browser endpoints on all three profiles. The three 200-run results reproduced exactly and matched V3’s digest prefix. The local Developer LIVE drive, navigation and STOP remain unmeasured because the pinned image was unavailable.

Fresh Playwright Chromium 156.0.8078.4 contexts started without site storage for each task and for each benchmark reproduction. The laptop was on AC with the lid open and the power profile set to balanced. Profile sizes were desktop 1280×900, emulated phone landscape 915×412, and emulated phone portrait 412×915. Phone emulation used DPR 2.625, touch and the Android Chrome user agent. There was no artificial CPU or network throttling for the user journeys. Full checkpoints start at the first navigation to home and use known exercise answers. This was one run per size and task.

## Matched first goals

Each cell is **V3 seconds → V4.6 seconds** with the number of clicks or selections in parentheses. The V3 and V4 records share the live URL, Chromium version, workload and endpoint. The raw V3 first-goal build is `e795084a5c86a700c2210c58432f2ecf89a1bc94386e666b36981b21deec169a`. It differs from the second V3 audit's full-journey build `4f1375f11c5ecf84038fdfaf116ba92bc99c080dce85b4cff2eee789da4c8a54`. Small timing differences are descriptive. The desktop benchmark used 6 V3 workers and 8 V4.6 workers. Both phone profiles used 2 workers on both versions.

| First useful action | Desktop | Phone landscape | Phone portrait |
|---|---:|---:|---:|
| Free Drive started, HUD visible | 9.490 → 10.270 (4 → 2) | 13.727 → 12.506 (4 → 2) | 7.186 → 9.269 (4 → 2) |
| First graded prediction | 1.654 → 3.836 (4 → 2) | 2.191 → 2.315 (4 → 2) | 1.860 → 1.977 (4 → 2) |
| 200 Depot A*/Dijkstra runs complete | 126.026 → 40.006 (5 → 2) | 145.938 → 84.243 (5 → 3) | 106.887 → 83.527 (5 → 3) |
| Starter ROS 2 package downloaded | 13.047 → 11.645 (4 → 2) | 9.534 → 9.628 (4 → 2) | 6.295 → 8.978 (4 → 2) |

## Full persona journeys

These V4.6 times are from additional fresh contexts. The phone Quick workload is a sampled 20-run experiment and has its own row.

| Full V4 persona checkpoint | Desktop | Phone landscape | Phone portrait |
|---|---:|---:|---:|
| Controlled motion greater than 0.05 m | 9.848 | 10.715 | 10.806 |
| STOP pressed and speed at zero | 9.966 | 10.818 | 10.919 |
| Explorer all 16 checks passed | 17.132 | 17.129 | 15.967 |
| Explorer progress with three stars | 17.267 | 17.224 | 16.072 |
| Explorer course shows one lesson passed | 17.320 | 17.281 | — |
| Builder all 12 checks passed | 18.004 | 19.702 | 20.381 |
| Research 200 runs complete | 40.095 | 85.207 | 89.043 |
| Research share link shown after Copy link | 40.150 | 85.265 | 89.128 |
| Research ZIP downloaded | 40.258 | 85.377 | 89.258 |
| Research verified in a fresh context | 95.897 | 169.540 | 185.586 |
| Phone default Quick 20 runs complete | — | 17.564 | 17.249 |
| Starter package downloaded | 10.571 | 9.266 | 10.373 |
| World package downloaded | 9.093 | 11.355 | 10.069 |

### Observed outputs

- **Play.** Keyboard on desktop and CDP touch drags on phones produced movement under the visitor’s control. The visible STOP control halted each run at display speed 0.00 m/s, with zero movement for the following two seconds. The button was hit-testable on all profiles.
- **Learn.** The Explorer’s answer “Neither” graded “Yes”, weight 3 passed all 16 checks, and My progress showed three stars. Builder’s submitted octile heuristic passed all 12 checks with three stars. The portrait harness then timed out checking an extra Course-page counter that the responsive layout hides. The 3-star My progress result is the original portrait endpoint and was observed at 16.072 s.
- **Research.** Each 200-run archive contains 100 A* and 100 Dijkstra runs on the frozen Depot suite, all with status `found`. All four recorded file byte counts and SHA-256 checksums in each manifest matched. The CSV and JSON Lines agree on algorithm, scenario, status and hash chain. Cross-profile run records also match after excluding measured compute time. The three exports and all independent reopens returned digest `637199ac68f3e433cdf9913665ada4d9a6f68a11dd8b924a6264c5ffc539b6c5`. The button exposed the share link through the manual-copy fallback in headless Chromium. The system clipboard did not contain it under the test’s default permissions. The link worked on every reopen. Quick was already selected on both phones and produced 20 runs with digest prefix `4d17e78f671fae59`. The timed Quick checks passed before a follow-on harness assertion searched for the wrong summary wording. The browser text and screenshot show the completed results.
- **Develop exports.** All profiles downloaded `coco_user_planner_astar.zip` and `coco_level_editor_my_level.zip` as valid archives. The starter algorithm’s SHA-256 matches its README. The world editor accepted a dragged wall and a goal, reported the goal reachable, and exported its world and scenario with ROS 2 launch files. Runtime validation of these exported packages requires the pinned image.

[Raw persona JSON, downloads and screenshots](personas/) · [ZIP verification](packages.json) · [Quick result labels](quick-validation.json)

### Developer LIVE setup

The local host had no active FR3, Isaac, Gazebo or Docker session at the audit’s start. The pinned image was `ghcr.io/gauthamcodes/coco-ros2@sha256:909c5f83c12b5557a11294686e2290c3a863c121482d23626db50fc35bc981e3`. The preceding pull stopped at 8,075,350,016 free bytes under the 8 GB guard, and the pinned image was absent from Docker when checked during the audit. No local container ran. Local READY, driving, navigation and STOP timings are unavailable for all three profiles.

The exact V4.6 commit has a separately run hosted wizard check with the real COCO container on port 8766. The downloaded job artifact records Docker running, a healthy container, available local access and a gateway welcome. The screenshot shows the connected LIVE label and the spectator’s disabled STOP. The local browser Play path also uses the Foxglove bridge on port 8765 and has its own controls. [Hosted wizard job](https://github.com/GauthamCodes/coco-labs/actions/runs/47549044606/job/145773211639) · [Hosted wizard result](hosted-wizard/wizard.json) · [Hosted screenshot](hosted-wizard/wizard.jpg) · [Interrupted pull](docker-setup.txt)

## Findings

### New defects

**P0 · LIVE Play reports STOPPED even when the gateway refuses the spectator’s STOP.** Reproduced on the deployed V4.6 portrait Play UI with a synthetic loopback Foxglove bridge and control gateway. Connect without the control code while receiving a moving pose, then tap STOP. The gateway refuses the request and its latch stays open. The Play HUD immediately shows STOPPED and HOLD, even while displayed speed stays 0.35 m/s and simulated pose advances another 0.385 m in about one second. The rejection appears only after reopening the connection sheet. Keep the state tied to confirmed gateway telemetry and disclose the refusal in the active Play HUD. [Raw browser and fixture evidence](fixture/spectator.json) · [Screenshot](fixture/spectator-false-stopped.jpg)

**P1 · LIVE Play’s touch HOLD cannot release the driver’s STOP.** Reproduced on the deployed V4.6 portrait Play UI with the same synthetic bridge and gateway. Enter the fixture’s driver code, tap STOP, wait for zero speed and hold the visible HOLD button with a touch for 1.5 seconds. The driver’s STOP succeeds, but the next touch sends a second STOP, and the simulated latch stays active. Pressing keyboard R then sends `set_mode:teleop` and the fixture releases. The pointer path checks the paused browser model’s latch. Use the connected gateway latch for the driver’s hold control. [Raw browser and fixture evidence](fixture/driver.json) · [Screenshot](fixture/driver-hold-remains-stopped.jpg)

Both checks were performed against the production web assets with synthetic, loopback-only telemetry. They establish the browser’s display and command behavior under the given gateway responses. The fixture does not test Gazebo motion, the real container’s network behavior or local LIVE timings. [Reproduction harness](../../../../lab_web/tools/v4/live_play_controls.mjs)

**P1 · MODEL rosout reports STOP released while the session stays latched.** All three profiles. From the home page choose Play, start Depot Free Drive, move with W or the left-side joystick, press the visible STOP and wait two seconds without pressing release. The gauge remains STOPPED, the button says HOLD, movement is zero and the log reports `STOP released; passing nothing (zero)`. The raw transition is `source=stop` followed by `source=idle`. The logger treats that change as evidence of release. Report latch changes from the session’s actual latch state and keep command-source changes distinct in the log. [Desktop raw evidence](personas/desktop-play.json) · [Portrait raw evidence](personas/portrait-play.json)

**P2 · The portrait Play telemetry wraps within the viewport but the lower control buttons cover part of its first line.** The fixed objective, speed gauge and STOP are readable. At 412×915, the telemetry row begins at y=884 and AUTO ends at y=891, a 7 CSS pixel intersection. The STOPPED GRAB button also overlaps the top row. The screenshot shows covered odometry text. The original P1 overlap is substantially reduced and controls remain usable. [Portrait screenshot](personas/portrait-play-stopped.jpg)

**P2 · The Play tutorial stayed on its first card for more than seven seconds.** The first card sits above the robot and passes pointer input through. NEXT correctly advances to card 2 and SKIP is available. The tutorial auto-advance effect uses an inline callback from the frequently updating game parent, which can continually reset its five-second timer. [Desktop raw evidence](personas/desktop-play.json)

**P2 · Learn’s general completion count is hidden in phone portrait.** Grade the Explorer lesson, open My progress, then Course. My progress shows three stars. Course contains “1 of 20 lessons passed.” in the DOM, but the element is hidden at 412×915. This is outside the V3 portrait endpoint. [Portrait raw evidence](personas/portrait-explorer.json) · [Portrait screenshot](personas/portrait-explorer-failed.jpg)

## V3 regression checks

| V3 finding | Live V4.6 observation |
|---|---|
| R-P0-1 · No portrait STOP | MODEL portrait exposes a visible 68×68 CSS pixel STOP. It responded and held, with 0.000 m drift over 2 s. The separate synthetic LIVE fixture also showed a visible STOP and a driver’s confirmed latch. The real Play simulation still requires the pinned stack. |
| R-P0-2 · Connected Live Stack presented as MODEL | Live Stack uses its own “Live Stack (simulated) — local” badge and its header uses the LIVE evidence variant in the delivered implementation. The independently retrieved hosted screenshot shows the LIVE badge while the real gateway is connected. |
| R-P0-3 · Smac tolerance overstated | Explorer evidence states the pre-registered relative tolerance of 1e-4 and gives the measured maximum 1.08e-15. This agrees with the published evidence. |
| R-P0-4 · 60/60 versus 42/60 presented as a better planner | Builder evidence distinguishes plans from drives and explains the start/goal snapping convention. It states that stock Nav2 also planned 60/60 with equivalent snapping. |
| R-P1-1 · Unknown view sent silently to V1 | `?view=nonexistent` stays on the current home with the four goal choices. |
| R-P1-2 · Inconsistent STOP permission language | Play’s Connect sheet says the driver’s STOP works and a spectator’s STOP is refused. The hosted Live Stack screenshot shows the disabled “STOP — driver only” control while watching. The Play spectator finding concerns the visible acknowledgement. |
| R-P1-3 · Portrait HUD clipping and overlaps | Objective, gauge and STOP are separated, and telemetry wraps within the viewport. Part of the first telemetry line remains behind AUTO/GRAB. LIVE banner geometry requires a connected test. |
| R-P1-4 · Tutorial interferes with driving or setting a goal | Joystick input worked without skipping on both phones. Closing the landscape connect sheet restored the floor and a tap produced GO. The desktop tutorial card passes pointer input, stays clear of the robot and has functional NEXT. Its automatic advance did not occur in the observed desktop run. |
| R-P1-5 · Evidence explanation omits LIVE | Home’s What is real here panel lists MODEL, STACK and LIVE and identifies STACK as a Gazebo simulation recording. |

The first V3 audit also reported the following. Its A-P0-1 60/60 drives claim, A-P0-3 touch-through-tutorial failure, A-P0-4 mismatched Live Stack default port, A-P1-1 portrait gate, A-P1-2 starter README without clone instructions, A-P1-4 landscape modal and floor tap problem, A-P1-5 stale benchmark heading, A-P1-8 course-size discrepancy, A-P1-10 metadata claim of a real robot, A-P1-11 77/80 claim, and A-P1-14 portrait Studio horizontal overflow were checked. V4.6 shows the expected corrections. The disconnected Studio and Compare pages had 412 CSS pixel scroll widths at a 412 CSS pixel viewport. The Connect sheet itself scrolls at 915×412, and the page does not overflow. The first audit’s A-P0-2 LIVE comparison while moving and A-P1-3 actual imports inside the image require the real container. The measured results use an en dash inside the interquartile range (A-P1-6). The checked A-P1-7 copy examples no longer expose the old milestone prose. Common header navigation is present across the main tools, alongside the intentional home goal choices and contextual in-game navigation. The generated package and Docker guides use the current connection flow. The guide documents the current image and marks the historic appliance section superseded (A-P1-13). The delivered Challenges card source sets its link to `?view=play&list=challenges` (A-P1-15). The initial browser locator missed the card because the anchor declares the list-item role, so the direct-navigation check was limited to the delivered source. [Browser regression evidence](regressions/) · [Published planning evidence](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r2/R2_RESULTS.md) · [Published planning agreement evidence](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r3/R3_RESULTS.md)

## One-minute desktop NVIDIA Play

The live Free Drive run used `tools/g1/perf_play.mjs` at desktop 1440×900, medium quality, with driven keyboard input. The tool reported ANGLE on the NVIDIA GeForce RTX 4050 Laptop GPU, driver 580.178.04. At both ends of the run the laptop was on AC with the lid open and balanced power. The live build read immediately afterwards was still V4.6.

| Measurement | Observed |
|---|---:|
| Median drawn FPS | 59.74 |
| Lowest one-second drawn FPS | 59.55 |
| Drawn frame interval median / p95 / maximum | 16.6 / 19.5 / 27.2 ms |
| Drawn intervals above 50 ms | 0 |
| Main-thread frame callback median / p95 | 3.7 / 6.5 ms |
| Sample windows / windows with an advancing model tick | 60 / 59 |
| WebGL context losses, page errors, console errors | 0 |

The direct-route wait for enabled PLAY was 57.702 s in this separate run. From pressing PLAY to the first model tick took 0.237 s. The requested frame-rate measurement began after that load. [Hardware FPS raw data](perf/v46-desktop-nvidia-1min.json) · [Screenshot](perf/v46-desktop-nvidia-1min.png) · [Power and disk before](machine-before-fps.txt) · [Power and disk after](machine-after-fps.txt)

The laptop’s original performance profile was restored after all measurements.
