# COCO Lab V5 status history

Sections moved verbatim from [V5_STATUS.md](V5_STATUS.md) on 2026-12-11 to keep STATUS under 200 lines (AGENTS.md). Nothing was edited; relative links still resolve from this directory.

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

## V5.3 · Home, navigation and help

The home and navigation reuse V4’s guided starts and the existing settings. Play reuses its existing sound, vibration, goals and progress. Help draws definitions from the course glossary and remembers tours on the device. The homepage clip is a recording of the running browser model on the live site.

V5.2’s seven live landscape checks reached a first comparison in 4.451–14.604 s under the same AC, 4G and 4× CPU proxy. Each recorded 59.88 Hz median requestAnimationFrame cadence. The ROS 2 guide timing covers the guide’s first message explanation. The connection used a separate fixture check. [V5.2 timing record](data/v52-live/concepts-4g.json)

The [local home check](data/v53-preview/browser.json) passed on desktop and emulated landscape and portrait. It checked the five starts, real 10-second clip, reduced motion, glossary, saved tour, keyboard dismissal and graded first lesson. The [hero capture](data/v53-hero/capture.json) records the live V4 build and model poses. Full-site wording review and measured V5.3 live timing remain open.

[PR #73](https://github.com/GauthamCodes/coco-labs/pull/73) remains open. The hosted chase-camera check passed all 80 poses after Play help moved away from the compact landscape objective. Its separate Sim layout check found an overlap with the Sim caption. The latest head gives those two elements separate space. The recheck passed all 80 poses and four SIM layouts across desktop and three emulated landscape sizes. It also passed all three home checks on public staging. It shipped on 2026-12-09; see V5.3 and V5.4 · Live below.

## V5.4 · Production preview

The candidate adds an offline manifest and cache, recovery for missing WebGL, WebAssembly and workers, site privacy and credits, an editable GitHub issue preview, public share pages, a sitemap, and a daily Pages smoke workflow. The existing build-hash service-worker safeguards stay in place. The [release runbook](../RELEASING.md) documents the rollback command and the public, no-cost staging repository.

The initial preview passed ten-route checks in Chromium 156.0.8078.4, Firefox 157.0 and WebKit 27.2. Chromium passed the installability check and opened Play, Concepts and Learn offline after one visit. The automated accessibility checks reported no violations across ten routes. Native Safari and physical Android checks remain open. [Browser support](SUPPORT.md)

[PR #74](https://github.com/GauthamCodes/coco-labs/pull/74)'s [public GitHub Pages preview](https://gauthamcodes.github.io/coco-labs-staging/pr-74/) served the expected source SHA and concept metadata. It shipped on 2026-12-10; see below.

## V5.3 and V5.4 · Live

Claude Code resumed the queue from the handoff. Both exact heads passed all six required hosted checks: #73 at `6680f0ee` ([Lab run](https://github.com/GauthamCodes/coco-labs/actions/runs/48389771503)) and #74 at `4975d77f` ([Lab run](https://github.com/GauthamCodes/coco-labs/actions/runs/48389794903)). The corrected legacy URL test passed in both.

- V5.3 [PR #73](https://github.com/GauthamCodes/coco-labs/pull/73) merged as `91d31370`. [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48415715959) succeeded. [Smoke](data/v53-live/smoke.json) passed 9/9, the [home check](data/v53-live/home.json) passed 3/3, and the [model archive](data/v53-live/live-model.sha256) matched V4.
- V5.4 [PR #74](https://github.com/GauthamCodes/coco-labs/pull/74) merged as `cfe3d67a`. [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48431386814) succeeded. [Smoke](data/v54-live/smoke.json) passed 9/9, and the [production browser check](data/v54-live/production-browsers.json) passed in Chromium 156.0.8078.4, Firefox 157.0 and WebKit 27.2. That check covered metadata on 23 pages, installability, offline Play, Concepts and Learn, the three runtime fallbacks, and zero automated axe violations. The [model archive](data/v54-live/live-model.sha256) matched V4.

### Why the first V5.3 and V5.4 timings are invalid

On 2026-12-08 at 06:06, apt upgraded `libnvidia-gl-580` to 580.196.07, but the loaded kernel driver stayed at 580.178.04 until Gautham rebooted on 2026-12-10. During that time, the bare `--use-angle=gl` launch in `intent_paths.mjs` and `vitals.mjs` silently rendered on SwiftShader, at about one frame per second. The tools did not record the renderer, so nothing flagged the change. V4's release audit ran at 00:37 on 2026-12-08, before the upgrade. The two tables below therefore compare software rendering against GPU rendering. They stay here, marked invalid, and the RTX remeasurement that replaces them follows. Served locally on the RTX before the reboot, the V4 build reached the Play HUD in 3.19 s and the V5.4 build in 3.09 s, both at 60 fps. On SwiftShader, the same V4 build took 32.3 s. [A/B record](data/v55-local/play-ab-before-reboot.txt)

**Invalid: V5.3 matched first goals, measured on SwiftShader.** These rows originally reported 4 of 12 failing against V4's canonical live results under the 10% rule. Each is one sample taken on AC with the balanced profile, against live build [`93170996…`](data/v53-live/live-build). [Comparison](data/v53-live/vs-v4.json) · [Raw goals](data/v53-live/first-goal/)

| Goal | V4 live (s) | V5.3 live (s) | Change |
|---|---|---|---|
| Desktop Play | 4.011 | 20.181 | **+403% fail** |
| Landscape Play | 3.562 | 9.484 | **+166% fail** |
| Portrait Play | 4.505 | 6.385 | **+42% fail** |
| Portrait Learn | 1.282 | 1.443 | **+12.6% fail** |
| Desktop Learn | 1.334 | 0.605 | −55% |
| Landscape Learn | 1.478 | 1.432 | −3% |
| Desktop Research | 48.797 | 32.453 | −33% |
| Landscape Research | 77.548 | 74.948 | −3% |
| Portrait Research | 78.563 | 76.474 | −3% |
| Desktop Develop | 2.812 | 1.766 | −37% |
| Landscape Develop | 2.271 | 1.749 | −23% |
| Portrait Develop | 1.583 | 1.372 | −13% |


**Invalid: V5.4 production Web Vitals, measured on SwiftShader.** These rows originally reported 7 of 12 areas passing. The measurement used live build [`b107a577…`](data/v54-live/live-build), unchanged before and after. It ran on AC with the balanced profile in Chromium 156, with both profiles at 170 ms latency and 9/1.5 Mbps and the emulated landscape phone at 4× CPU slowdown. INP comes from a scripted journey, not field data. [Raw data](data/v54-live/vitals.json)

| Area | Desktop LCP / INP / CLS | Emulated phone landscape LCP / INP / CLS |
|---|---|---|
| Home | 1.600 s / 16 ms / 0.002 | 1.404 s / 16 ms / 0.002 |
| Play | 1.728 s / **240 ms fail** / 0.010 | 1.224 s / **216 ms fail** / 0.023 |
| Concepts | 1.016 s / 24 ms / 0.013 | **7.360 s fail** / 8 ms / 0.006 |
| Learn | 1.600 s / 16 ms / 0.000 | 1.216 s / 16 ms / 0.000 |
| Research | 1.204 s / **not captured** / 0.005 | 1.028 s / **not captured** / 0.001 |
| Connect | 1.244 s / 8 ms / 0 | 0.952 s / 16 ms / 0 |

Research INP was not captured because Playwright's `selectOption` sets the value from script, and that records no Event Timing entry. The [daily live smoke workflow](https://github.com/GauthamCodes/coco-labs/actions/runs/48454746278), dispatched on main after the V5.4 deploy, passed. Its issue-filing step was skipped because nothing failed.

### RTX 4050 remeasurement (replaces both tables above)

After the reboot, the driver and libraries both reported 580.196.07. Every live audit tool now launches through [`tools/v5/audit_browser.mjs`](../../lab_web/tools/v5/audit_browser.mjs). A run must set `G1_GPU`. Each record names the renderer it got, together with the AC state, power profile and driver, and a run on any other renderer stops. All records below rendered on `ANGLE (NVIDIA … RTX 4050 Laptop GPU … OpenGL ES 3.2)`, on AC with the balanced profile. A quiet gate waited for three 20-second samples with the GPU under 25% and no process above 50% CPU before starting. Each run measured live V5.4 [`b107a577…`](data/v55-rtx/live-build) and then [PR #75's staging preview](https://gauthamcodes.github.io/coco-labs-staging/pr-75/) [`e8ca27e4…`](data/v55-rtx/staging-build), which serves V5.5 source `e09ae16b` (the Caption and deferral fixes). Both builds were unchanged before and after each run.

**First goals, one sample each, against V4's canonical live results.** [Live comparison](data/v55-rtx/live-vs-v4.json) · [Staging comparison](data/v55-rtx/staging-vs-v4.json)

| Goal | V4 live (s) | V5.4 live, RTX (s) | V5.5 staging, RTX (s) |
|---|---|---|---|
| Desktop Play | 4.011 | **23.637 (+489%)** | **17.725 (+342%)** |
| Landscape Play | 3.562 | **19.172 (+438%)** | **18.460 (+418%)** |
| Portrait Play | 4.505 | **15.284 (+239%)** | **15.640 (+247%)** |
| Desktop Learn | 1.334 | 1.126 | **1.616 (+21%)** |
| Landscape Learn | 1.478 | 1.264 | 1.170 |
| Portrait Learn | 1.282 | 0.845 | 1.148 |
| Desktop Research | 48.797 | 44.942 | **56.515 (+16%)** |
| Landscape Research | 77.548 | **87.986 (+13%)** | 83.908 (+8%) |
| Portrait Research | 78.563 | 79.353 (+1%) | 85.509 (+9%) |
| Desktop Develop | 2.812 | 2.195 | **3.747 (+33%)** |
| Landscape Develop | 2.271 | 1.161 | 2.347 (+3%) |
| Portrait Develop | 1.583 | 1.215 | **3.094 (+95%)** |

Live V5.4 fails 4 of 12 and staging V5.5 fails 7 of 12 under the 10% rule. Every non-Play row is a single sample on a public CDN, so this run cannot tell a code change from network noise. That includes the four staging failures in Learn, Research and Develop, whose code V5.5 does not change. They stay open until the repeated live measurement after the V5.5 deploy.

**Play is dominated by downloading one file.** Its goal waits for the Pyodide WebAssembly file, 3.5 MB gzipped, byte-identical in V4 and V5 (`cc36e3ca…`). Three interleaved rounds recorded that download with each goal. [Raw rounds](data/v55-rtx-2/)

| Play, 3 rounds × 3 profiles | Whole goal (s) | WASM download (s) | Goal minus the download (s) |
|---|---|---|---|
| V5.4 live | 10.558–31.063 | 8.545–29.592 | 0.551–2.013 |
| V5.5 staging | 13.672–28.566 | 11.114–25.867 | 0.501–2.699 |

On the same evening, `curl` fetched that file from the Pages CDN in 0.43 s, 4.8 s and 9.1 s on three cache hits, and in 38 s on a cache miss. [CDN record](data/v55-rtx-2/cdn-wasm.txt) The rest of every Play goal took 0.50–2.70 s, under V4's whole 4.0 s goal. V4's single live sample does not record its download time. The Play comparison is therefore **UNRESOLVED** rather than a measured V5 regression. The deferral fix shows no measurable effect while the download dominates.

**Web Vitals on the RTX.** These come from the second run, after two `vitals.mjs` fixes. First, it now waits for the first LCP candidate before interacting. On the GPU, input sometimes arrived before that candidate, and LCP went unreported for desktop Research, desktop Connect and phone Home. Second, it waits up to 5 s for the INP entry after the interaction. Research now uses a trusted key press. [V5.4 live](data/v55-rtx-2/live-vitals.json) · [V5.5 staging](data/v55-rtx-2/staging-vitals.json)

| Area | V5.4 live desktop | V5.4 live phone (emulated) | V5.5 staging desktop | V5.5 staging phone (emulated) |
|---|---|---|---|---|
| Home | 0.808 s / 8 ms / 0 | 0.876 s / 16 ms / 0 | 1.116 s / 8 ms / 0.002 | 0.876 s / 16 ms / 0 |
| Play | 1.096 s / 56 ms / 0.007 | 1.696 s / 104 ms / 0.015 | 1.084 s / 88 ms / 0.007 | 1.136 s / 104 ms / 0.015 |
| Concepts | 0.996 s / 16 ms / 0.013 | **11.572 s** / 16 ms / 0.006 | 1.056 s / 16 ms / 0.013 | 1.056 s / 16 ms / 0.010 |
| Learn | 1.420 s / 24 ms / 0.002 | 1.148 s / 16 ms / 0 | 1.436 s / 16 ms / 0 | 1.364 s / 16 ms / 0 |
| Research | 1.068 s / 8 ms / 0.003 | 0.916 s / 16 ms / 0 | 1.060 s / 16 ms / 0.003 | 1.044 s / 16 ms / 0 |
| Connect | 1.084 s / 8 ms / 0.044 | 0.960 s / 16 ms / 0 | 1.076 s / 8 ms / 0 | 1.000 s / 16 ms / 0 |

Each cell gives LCP / INP / CLS. **Live V5.4 passes 11 of 12 and staging V5.5 passes 12 of 12.** The Caption fix brings emulated-phone Concepts LCP from 11.572 s to 1.056 s. On the RTX, Play INP is 56–104 ms against the 200 ms target. The 240/216 ms Play INP above was a SwiftShader artefact. The longest Play task was 71 ms on the live phone and 68 ms on staging.

The first quiet run, before those two tool fixes, recorded three LCPs of about 16.1 s: live phone Play, live phone Concepts and staging desktop Play. It also recorded no INP for staging Research (both profiles) and staging phone Concepts. [First run](data/v55-rtx/) The 16 s LCPs line up with the download times above. An earlier attempt, before the quiet gate existed, shared the GPU with another browser using 110% CPU and up to 94% of the GPU. It is kept as [shared-machine evidence](data/v54-live-rtx-shared/) and is not used above.

## V5.5 · Preparation

[The usability kit](HUMAN_TEST_KIT.html) has five tasks for a 15-minute session. Chromium printed the script and separate results sheet on two pages in both A4 and Letter. [The landscape feedback check](data/v55-preview/feedback.json) verified each response stays in its browser profile, survives reload and can be downloaded with the saved notes. The human sessions, independent live audit, final timings, refreshed live media and release are open.

## V5.5 · Gate for PR #75

Local suites on [`2eedf0f7`](data/v55-local/suites-2eedf0f7.txt): 11 of 12 packages passed outright. `coco_lab` had 2 failures (flake8 and copyright) in `diagnosis.py` and `test_diagnosis.py`, both unchanged since v4.0.0. `coco_lab_ros` passed its launch and static-smoke tests 4/4 with a private overlay. The web suites passed again on `41abad9f`, after nine changed lines in two measurement tools: 331 tool tests, 708 web unit tests, typecheck, build, `check_dist` and schemas. The hosted cross-browser job failed once on `e09ae16b`: update isolation timed out reloading the page after the simulated deploy. Its rerun passed, and two local runs of the same check on the V5.5 build passed all nine assertions ([1](data/v55-local/update-isolation-local-1.json), [2](data/v55-local/update-isolation-local-2.json)). The same timeout recurred on the next head, `151e96ce`. That makes 2 failures in 4 hosted V5.5 runs, against 23 of 23 first-attempt passes elsewhere on the same runner image (ubuntu-24.04 20261129.29.1). In both failures the check reached the reload at about 20 s instead of about 8 s, which suggests the "New version ready" notice did not appear first. The hang did not reproduce in 12 local runs, including runs pinned to one core, under load, and with the reload moved past the app's 15 s offline timer. The deferred offline download (`71ddd0b6`) was the only V5.5 change on the update path, and it showed no measurable benefit (see the Play table above). It is withdrawn, so the offline code now matches main. The check now logs server requests, service-worker lifecycle events and a snapshot of a stalled reload, so a recurrence explains itself. The cause is **UNRESOLVED**.

## V5.5 · Live and the independent audit

[PR #75](https://github.com/GauthamCodes/coco-labs/pull/75) merged as `f013caa3`, and [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48606367065) deployed build [`ba994812…`](data/v55-live/live-build). [Smoke](data/v55-live/smoke.json) passed 9/9, the [production browser check](data/v55-live/production-browsers.json) passed, the [home check](data/v55-live/home.json) passed 3/3 and the [model archive](data/v55-live/live-model.sha256) still matched V4 (`acaf2d79…`). Update isolation passed on the merged head.

**Post-deploy audit on the RTX 4050.** All of it ran against build `ba994812`, on AC with the balanced profile, after the quiet gate. Every record names the NVIDIA renderer. [Raw data](data/v55-live-audit/)

First goals take the median of three rounds against V4's canonical live sample (`tools/v5/first_goal_rounds.mjs`): [rounds](data/v55-live-audit/first-goal-rounds.json).

| Goal | V4 live (s) | V5.5 median (s) | Range (s) | Change | WASM median (s) | Without WASM (s) |
|---|---|---|---|---|---|---|
| Desktop Play | 4.011 | 4.776 | 3.827–5.513 | **+19% fail** | 3.787 | 1.609 |
| Desktop Learn | 1.334 | 1.253 | 0.556–2.537 | −6% | — | — |
| Desktop Research | 48.797 | 38.600 | 35.269–40.579 | −21% | 0.801 | 35.029 |
| Desktop Develop | 2.812 | 2.139 | 1.252–2.443 | −24% | — | — |
| Landscape Play | 3.562 | 5.023 | 4.266–23.303 | **+41% fail** | 4.039 | 0.984 |
| Landscape Learn | 1.478 | 0.710 | 0.576–1.212 | −52% | — | — |
| Landscape Research | 77.548 | 74.868 | 74.304–77.474 | −3% | 0.361 | 74.628 |
| Landscape Develop | 2.271 | 1.447 | 1.195–2.141 | −36% | — | — |
| Portrait Play | 4.505 | 4.050 | 3.964–4.205 | −10% | 3.249 | 0.875 |
| Portrait Learn | 1.282 | 0.712 | 0.656–1.201 | −44% | — | — |
| Portrait Research | 78.563 | 76.684 | 75.453–78.021 | −2% | 0.476 | 76.208 |
| Portrait Develop | 1.583 | 1.632 | 1.397–2.362 | +3% | — | — |

10 of 12 medians meet V4's 10% rule. The two Play failures stay failures. In each, most of the time is the download of the Pyodide WASM, whose bytes are identical in V4 (`cc36e3ca…`). The rest of each Play goal took 0.88–1.61 s, and V4's single 4.0 s sample did not record its download. V4 and V5 warm the model the same way, on the game route and on hovering or touching the Play entry. Served locally on the RTX, V4 reached the Play HUD in 3.19 s and V5.4 in 3.09 s. The Play comparison with V4 therefore remains **UNRESOLVED**: the measured excess is network time, and a same-time V4 reference does not exist.

- **Vitals: 12/12 pass.** LCP 0.836–1.504 s, INP 8–104 ms, CLS ≤ 0.018, and the longest task during interaction 65 ms. Emulated-phone Concepts LCP is 0.960 s, against 11.572 s before the Caption fix. [Vitals](data/v55-live-audit/vitals.json)
- **Play: 60.09 fps median** (minimum 58.57) over 60 one-second windows, against V4's 60.19. No frame gap exceeded 50 ms, with 0 errors and 0 restarts. [One-minute run](data/v55-live-audit/perf/v55-desktop-nvidia-1min.json)
- **Scripted personas: 20/20 passed.** [Records](data/v55-live-audit/personas/) · [Script](data/v55-live-audit/personas.mjs)

Persona endpoints against V4, one post-deploy sample each:

| Endpoint | Desktop | Phone landscape | Phone portrait |
|---|---|---|---|
| Controlled Play motion | **4.114 → 4.608 (+12%)** | **4.308 → 6.400 (+49%)** | **3.728 → 4.234 (+14%)** |
| Explorer lesson and progress | 10.377 → 11.328 | **10.297 → 12.765 (+24%)** | **10.275 → 11.308 (+10%)** |
| Builder passes all 12 checks | 12.941 → 12.863 | **12.105 → 15.551 (+28%)** | 12.580 → 13.632 |
| Research experiment complete | 49.007 → 34.207 | 76.554 → 74.901 | 77.247 → 79.957 |
| Research ZIP downloaded | 49.179 → 34.376 | 76.730 → 75.104 | 77.410 → 80.119 |
| Research reproduced after export | 98.946 → 84.283 | 155.073 → 166.300 | 160.476 → 158.635 |
| Studio starter ZIP downloaded | **1.178 → 1.623 (+38%)** | **1.069 → 1.961 (+83%)** | **1.103 → 2.316 (+110%)** |
| World editor ZIP downloaded | 5.053 → 5.551 | **4.012 → 4.641 (+16%)** | **4.018 → 5.240 (+30%)** |
| Quick 20-run experiment | — | 10.188 → 10.683 | 11.953 → 11.923 |

11 of 26 endpoints exceed V4 by more than 10%. The starter rows trace to the first click on the home page: "Develop with ROS 2" came at 0.77 s on desktop and 1.44 s on portrait, against V4's 0.26 s and 0.24 s. Everything after that click matched V4. Those samples ran minutes after the deploy, when the CDN served V5.5's newly hashed files for the first time; desktop `updates.js` and `help.css` took 1.1 s. A minute later, on a warm edge, the portrait home was clickable after 198 ms. Three repeated rounds on the fixed build are **pending**; they ran out of time behind the quiet gate while another program used the GPU.

**Independent fresh-session audit.** A separate agent followed a written brief ([brief](data/v55-independent/BRIEF.md)), read no earlier evidence and changed nothing. It walked the five visitor types on build `ba994812` with the RTX renderer. [Report](data/v55-independent/REPORT.md)

| Visitor | Goal finished without help | First "aha" |
|---|---|---|
| Curious kid or teen (emulated phone, landscape) | yes, with friction | 36.8 s (wrong cause named; correct one at 48.8 s) |
| Student (desktop) | yes, ★★★ | 25.1 s |
| Researcher (desktop) | yes; reproduced bit for bit, but the verdict was wrong (D1) | 38.0 s |
| ROS developer (desktop) | yes, with friction | 25.6 s |
| Phone-only visitor (emulated phone, portrait) | yes, ★★★ on the phone | 25.3 s |

Every first "aha" came in under 60 s, and the auditor found no P0 defects. Fixes for its findings are on `v5/home` after the deploy:

- **D1 (P1):** the research answer called a 1.4e-14 cost difference significant. A paired difference within 1e-9 of the larger value now counts as a tie, and the answer says how many ties came from rounding. Recomputed from the auditor's export, `path_cost` and `path_length_m` now report all pairs tied, and the experiment digest is unchanged (`aa39998dd37a51b5`). The mission's TESTED claim now says "equal up to floating-point rounding", which is what its property test checks. **Hashes:** `exp_stats.py` ships in the experiments pack and the course files in the course pack, so only those packs' contents change. The core model archive stays `acaf2d79…`: the fix build produced the same SHA-256, which corrects this fix's commit message (`3658e5df`). Experiment digests, golden traces and V4's research digest `637199ac68f3e433` do not depend on the statistics.
- **Fixed:** D2 (Play names the nearest actor), D3 (sheets keep clear of STOP on landscape phones), D4 (bridge commands and a styled Connect button), D5 (results are headed by the chosen question, with the stored title explained), D6 (a note for routes shorter than A*'s), D7 ("Arrived at the goal"), D9 (help for touch and keyboard), D10 (LIVE badge only while connected), D13 (24 px targets), D14 (the caption says it is working while the model recomputes, instead of showing stale numbers) and D16 (dashes in course prose).
- **Parked with reasons:**
  - D8, the Play card skipping the game chooser, is a navigation design choice for Gautham.
  - D11, the MODEL badge on grid-search pages, is correct: the playground runs the MODEL.
  - D12, suite names against n = 20 rows, needs the STACK recordings re-read before any wording changes.
  - D15, the portrait header wrapping, and D17, the challenge result table, are look changes that need owner review.
  - The kid-facing `/cmd_vel` and `INFO` console lines are part of Play's SIM teaching layer, and hiding them is a design decision.

**For owner review:** [caption screenshots](data/v55-preview/screens/) on desktop and both emulated phone orientations, in the starting and ready states.
