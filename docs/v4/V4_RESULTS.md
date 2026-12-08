# COCO Lab V4 results

COCO Lab v4.0.0 was published on GitHub on 8 December 2026. The tag points to `af0488d3`, the merge that went live on 7 December UTC. The citation uses the date the release build first became public. Feature work is frozen. [GitHub release](https://github.com/GauthamCodes/coco-labs/releases/tag/v4.0.0) · [Live site](https://gauthamcodes.github.io/coco-labs/) · [Pages deployment](https://github.com/GauthamCodes/coco-labs/actions/runs/47884967721) · [Citation](../../CITATION.cff) · [Changelog](../../CHANGELOG.md)

## What shipped

| Step | Result |
| --- | --- |
| V4.1 | Four guided paths for Play, Learn, Research and Develop, with a visible position on each path and a link to the full directory. [PR #60](https://github.com/GauthamCodes/coco-labs/pull/60) |
| V4.2 | Eight question templates were tested across 660 native runs. Answers include statistics, figures, failure replays, reproduction links and Markdown or PDF export. [PR #61](https://github.com/GauthamCodes/coco-labs/pull/61) |
| V4.3 | Trace-based diagnosis reports the tick, observations and decision. The no-progress review reproduced all 109 chains and increased recognised causes from 64 to 80. Twenty-nine remain unknown. Seven causes cover inflation, oscillation, turning in place, localisation divergence, deadlock, a blocked goal and timeout. [PR #62](https://github.com/GauthamCodes/coco-labs/pull/62) · [Coverage and 33 focused tests](data/diagnosis-coverage/README.md) |
| V4.4 | Workbench presets and answers as runs arrive, guided Studio, the local container wizard, world templates and drag placement. The 11 outstanding V3 polish findings were addressed. [PR #63](https://github.com/GauthamCodes/coco-labs/pull/63) · [Polish evidence](data/ease-preview/README.md) |
| V4.5 | Rush Hour links to replanning and a forklift experiment, Fog Scout to mapping and a mapping exercise, and Lost & Found to localisation and a position-error experiment. Rush Hour was restored after a startup stall, then finished on live with zero contacts and both links. [PR #64](https://github.com/GauthamCodes/coco-labs/pull/64) · [Recovery #67](https://github.com/GauthamCodes/coco-labs/pull/67) · [Game replay](data/games-recovery-live/rush-complete.json) |
| V4.6 | Read-only external ROS 2 visualisation and a MODEL–LIVE route comparison through Foxglove Bridge. [PR #65](https://github.com/GauthamCodes/coco-labs/pull/65) · [Setup and evidence](ROS2.md) |
| V4.7 | The independent audit found false STOP feedback, a broken touch release and portrait issues. The live retests passed for the corrected controls and the MODEL log. The unchanged Studio starter now exports without starting Python. The Play and Learn startup follow-up overlaps resource loading. [PR #68](https://github.com/GauthamCodes/coco-labs/pull/68) · [PR #69](https://github.com/GauthamCodes/coco-labs/pull/69) · [Independent audit](data/independent-audit/REPORT.md) |

In the narrow-aisle example, A* inspected a median of 9,523.5 cells and Dijkstra 89,111 across 30 matched starts and goals. Both found every route. The paired rank-biserial effect size was −1. [Computed answer](data/answers-live/coco-answer-narrow-search.md)

The public site received `/scan`, `/odom`, `/tf`, `/tf_static`, `/map` and `/plan` from a ROS 2 Jazzy test publisher. The four frames were `test_map`, `test_odom`, `test_base` and `test_laser`. The LIVE odometry measured 5.83 m of travel and 0.00 m remaining at the goal. The browser MODEL also reached the goal. A separate hosted check verified the real COCO simulation container’s health, browser access and gateway welcome. [Live route](data/ros2-live/route.json) · [COCO container wizard](https://github.com/GauthamCodes/coco-labs/actions/runs/47866772534/job/146816424778)

## Release verification

All 12 matched first goals beat their V3 live baselines. The 20 full persona checks passed. Both LIVE STOP cases passed against a synthetic gateway: a spectator saw the refusal, and the driver's release waited for gateway telemetry. Live smoke passed all nine checks, including the update notice in an already open tab. [Release gate](data/release-audit-final/release-gate.json) · [Live smoke](data/release-audit-final/smoke.json) · [STOP cases](data/release-audit-final/play-live-controls/)

The exact PR passed all six checks, and the deployment passed the native suite, deterministic distribution build, Chromium, Firefox and WebKit determinism, and native/Pyodide experiment and algorithm-file parity. The live core archive matched its recorded SHA-256. The one-minute RTX 4050 run recorded 60.19 fps median across 60 one-second windows, with zero WebGL context losses and browser errors. [Exact CI](https://github.com/GauthamCodes/coco-labs/actions/runs/47866772534) · [Play fps](data/release-audit-final/play-fps.json) · [Model hash](data/release-audit-final/live-model.sha256)

The versioned COCO simulation image is `ghcr.io/gauthamcodes/coco-ros2:4.0.0`. Its release workflow builds the tagged source, checks the container and tests a world package and a Studio package before pushing. [Image build and verification](https://github.com/GauthamCodes/coco-labs/actions/runs/47972579837)

Browser build `bd4b5d6c32654cbd2c3dac8d4219094f62e3bc46a8a298361e86df06f7b5704e`. The report compares public-site runs on the laptop. Phone viewports were emulated.

## First goals

Seconds and clicks or selections before and after.

| Goal | Desktop | Phone landscape | Phone portrait |
|---|---:|---:|---:|
| Free Drive started | 9.490 → 4.011 (4 → 2) | 13.727 → 3.562 (4 → 2) | 7.186 → 4.505 (4 → 2) |
| First graded prediction | 1.654 → 1.334 (4 → 2) | 2.191 → 1.478 (4 → 2) | 1.860 → 1.282 (4 → 2) |
| Recorded research benchmark complete (200 runs) | 126.026 → 48.797 (5 → 2) | 145.938 → 77.548 (5 → 3) | 106.887 → 78.563 (5 → 3) |
| Studio starter package downloaded | 13.047 → 2.812 (4 → 2) | 9.534 → 2.271 (4 → 2) | 6.295 → 1.583 (4 → 2) |

## Full journeys

Seconds before and after. The Explorer journey ends on Course on desktop and landscape. The V3 portrait journey ends on My progress. The 200-run research journey uses the same Depot suite in both versions.

| Goal | Desktop | Phone landscape | Phone portrait |
|---|---:|---:|---:|
| Controlled Play motion | 7.7 → 4.114 | 8.0 → 4.308 | 8.5 → 3.728 |
| Explorer lesson and progress | 15.7 → 10.377 | 15.7 → 10.297 | 15.3 → 10.223 |
| Builder passes all 12 checks | 20.7 → 12.941 | 21.1 → 12.105 | 20.8 → 12.580 |
| Research experiment complete | 55.5 → 49.007 | 85.7 → 76.554 | 86.7 → 77.247 |
| Research ZIP downloaded | 56.2 → 49.179 | 86.4 → 76.730 | 87.4 → 77.410 |
| Research reproduced after export | 115.3 → 98.946 | 172.7 → 155.073 | 173.7 → 160.476 |
| Studio starter ZIP downloaded | 6.3 → 1.178 | 7.5 → 1.069 | 6.2 → 1.103 |
| World editor ZIP downloaded | 7.0 → 5.053 | 6.6 → 4.012 | 6.5 → 4.018 |

The separate 20-run Quick experiment took 10.188 s in landscape and 11.953 s in portrait. Quick is the phone default.

One-minute desktop Play measured 60.19 fps median over 60 sample windows.

## Startup follow-up

The median of three fresh live browser contexts on each side of the follow-up deploy. Play now fetches the game data during Python startup. Learn now fetches course data while its page code loads.

| Goal | Before (s) | After (s) |
|---|---:|---:|
| Desktop Free Drive | 5.500 | 3.929 |
| Portrait Free Drive | 4.950 | 3.967 |
| Desktop first graded prediction | 0.504 | 1.194 |

The three desktop Learn repeats confirmed its requests now start together. The median of those repeats rose from 0.504 s to 1.194 s, so the request overlap did not produce a measured improvement in that set. The canonical live first goal improved from the original V4.7 sample of 1.868 s to 1.334 s against V3’s 1.654 s. Every first goal met the 10% allowance without an exception. [Initial audit](data/release-audit-initial/timings.md) · [Before traces](data/release-audit-initial/startup-profile.json) · [After traces](data/release-audit-final/startup-profile.json)

## Media

The 67-second demo and three README GIFs were captured from the public site. The LIVE section uses the ROS 2 Jazzy test publisher. [Capture record](../launch/DEMO_V4.md)

## Pending

- Physical phone run by Gautham.
- Local driving, navigation and STOP timings with the real COCO simulation container.
- Remote ROS 2 forwarding.
