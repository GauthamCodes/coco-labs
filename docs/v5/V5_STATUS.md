# COCO Lab V5 status

2026-12-08. Gautham lifted the V4 feature freeze and retained the V4 authority and boundaries. The worktree is `~/coco_labs_ws/worktrees/v5` on `v5/product`, based on main at `ce63db81`, after the `v4.0.0` release commit `af0488d3`.

Gautham’s 2026-12-07 direction prioritises the product. Curious players, students and researchers should be able to explore robotics hands-on. Put specialist options under Advanced.

The [V4 live results](../v4/V4_RESULTS.md) record all 12 first goals, the full personas, 60.19 fps Play and the 155.073 s landscape research journey. The Learn startup repeat median was 1.194 s after a previous 0.504 s. Use live comparisons on AC.

## V5.1–V5.4 · Build checkpoints

The V5.1 Concepts and Learn, V5.2 applied playgrounds, V5.3 home and help, and V5.4 production preview checkpoints, with their V5.1 and V5.2 live results, are in [V5_HISTORY.md](V5_HISTORY.md).

## V5.3 and V5.4 · Live

#73 and #74 shipped on 2026-12-09/10, each with 9/9 live smoke. Their first timings rendered on SwiftShader and are **invalid**; the invalid rows, the reason (an NVIDIA library upgrade under a loaded driver) and the RTX remeasurement are kept verbatim in [V5_HISTORY.md](V5_HISTORY.md#v53-and-v54--live).

## Resume from this checkpoint

[Claude handoff](V5_HANDOFF.md) records how the release queue shipped #73 and #74, where the gate scripts and evidence live, and what V5.5 owes next.

V5.2 Play drew a median 59.755 fps across 60 windows on the RTX 4050 with AC power and the balanced profile. V4 drew 60.193 fps. The V5.2 run recorded zero WebGL context losses and browser errors. This is an intermediate sample. Three fresh V5.2 desktop Play starts took 37.641–41.547 s. In those traces, the Pyodide WASM request took 15.356–18.280 s, compared with 0.223 s in the first recorded V4 desktop trace. V5.5 prepares a fix for competing offline downloads during cold Play and Research. Production before/after evidence remains open. [Raw AC data](data/v52-live/rtx-preflight/)

The [public staging deploy](https://github.com/GauthamCodes/coco-labs-staging/actions/runs/48329194084) published both PR paths. The [preview production browser run](data/v54-preview/browsers.json) passed across three engines, and [update isolation](data/v54-preview/update-isolation.json) passed all nine checks. These are preview checks. [Home and compact Play staging evidence](data/v53-staging/)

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


## V5.6 · Audit fixes live

[PR #76](https://github.com/GauthamCodes/coco-labs/pull/76) merged as `d0dccc3f`, and [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48657953127) deployed build [`aa0de080…`](data/v56-live/live-build). [Smoke](data/v56-live/smoke.json) passed 9/9, [production browsers](data/v56-live/production-browsers.json) passed, the [home check](data/v56-live/home.json) passed 3/3, and the [core model archive](data/v56-live/live-model.sha256) is still `acaf2d79…`. Before merge, CI's concept checks passed 8/8 and 14/14 on the fix build ([checks](data/v56-live/preview/)).

**Defects re-walked on production** (RTX renderer, [records](data/v56-live/rewalk/)):

- **D1:** "All 50 paired differences were zero (15 of them only after ignoring floating-point rounding smaller than one part in a billion)." The digest stays `aa39998dd37a51b5`, the same as the auditor's.
- **D5:** the result is headed by the chosen question, with the stored-title note.
- **D3:** the sheet ends at x = 807 of 915, clear of STOP.
- **D4:** Connect is 44 px on desktop and portrait, with no horizontal overflow.
- **D10:** no LIVE badge before connecting.
- **D13:** all 5 standalone Concepts links are 24 px.
- **D14:** after a change, the caption read "Working out what your change does…" and then "Dijkstra checked 112 places…".
- **D9:** the help names Restart run.
- **D2 and D7** depend on the actor schedule; they are reviewed in code, not re-walked.

**Full audit of build `aa0de080` on the RTX 4050.** The quiet gate passed, power was on AC with the balanced profile, and every record names the NVIDIA renderer. [Raw data](data/v56-live-audit/)

| Goal | V4 live (s) | Median (s) | Samples (s) | Change | WASM median (s) | Without WASM (s) |
|---|---|---|---|---|---|---|
| Desktop Play | 4.011 | 4.647 | 4.647, 4.701, 3.675 | **+16% fail** | 1.548 | 2.127 |
| Desktop Learn | 1.334 | 1.211 | 1.211, 1.402, 1.143 | −9% | — | — |
| Desktop Research | 48.797 | 46.198 | 35.726, 46.743, 46.198 | −5% | 1.06 | 45.493 |
| Desktop Develop | 2.812 | 1.829 | 2.293, 1.260, 1.829 | −35% | — | — |
| Landscape Play | 3.562 | 4.299 | 4.299, 3.794, 4.311 | **+21% fail** | 3.281 | 1.03 |
| Landscape Learn | 1.478 | 1.357 | 1.283, 1.495, 1.357 | −8% | — | — |
| Landscape Research | 77.548 | 77.919 | 77.919, 76.623, 78.155 | +0% | 0.77 | 76.837 |
| Landscape Develop | 2.271 | 1.654 | 1.918, 1.304, 1.654 | −27% | — | — |
| Portrait Play | 4.505 | 4.075 | 4.075, 3.527, 4.594 | −10% | 2.998 | 1.224 |
| Portrait Learn | 1.282 | 0.865 | 1.263, 0.680, 0.865 | −33% | — | — |
| Portrait Research | 78.563 | 77.352 | 78.980, 76.413, 77.352 | −2% | 0.371 | 77.076 |
| Portrait Develop | 1.583 | 2.160 | 1.272, 2.635, 2.160 | **+36% fail** | — | — |

- **First goals: 9 of 12 medians** meet V4's 10% rule, and the three failures stay failures. In both Play rows the Pyodide WASM download, the same bytes as V4's, is part of the time, and one desktop sample (3.675 s) beat V4. Portrait Develop's samples (1.272, 2.635, 2.160 s) straddle V4's 1.583 s; it passed at +3% on build `ba994812`.
- **Vitals: 12/12.** LCP 0.936–1.384 s, INP 8–104 ms, CLS ≤ 0.018, longest task 63 ms. [Vitals](data/v56-live-audit/vitals.json)
- **Play: 60.13 fps median** (minimum 59.21), with no frame gap over 50 ms and 0 errors. [Run](data/v56-live-audit/perf/v56-desktop-nvidia-1min.json)
- **Scripted personas: 60/60** over three rounds. By the median of three, 9 of 26 endpoints exceed V4 by more than 10% (11 on single samples before). [Medians](data/v56-live-audit/persona-rounds.json)

**Where the persona time goes.** A further three rounds recorded each journey's own downloads ([data](data/v56-persona-decomp/)). With each journey's WASM download removed, the medians are:

| Journey | V4 whole journey | V5 without the download |
|---|---|---|
| Play | 3.73–4.31 s | 1.19–1.49 s |
| Explorer | 10.28–10.38 s | 9.57–10.14 s |
| Builder | 12.11–12.94 s | 11.25–11.52 s |
| World editor | 4.01–5.05 s | 1.98–2.64 s |

V5's own part of each journey fits inside V4's whole time. Its WASM downloads took 1.9–4.8 s, and V4's single sample did not record its own, so these rows are **UNRESOLVED**, not V5 regressions.

The **Studio starter** journey involves no WASM. It is consistently 0.4–0.6 s slower: 1.55–1.69 s against 1.07–1.18 s. The extra time is in the first click from the redesigned home. That home blocks rendering on `help.css` and then loads a second wave of 8 lazy chunks, so more CDN files sit on its critical path. **This is a measured V5.3 regression.** The V5.7 fix preloads the home's lazy chunks from the root `index.html`, using a Vite post-hook built from the bundle graph, and the public pages leave them out. A local A/B on the same build at 170 ms latency took a clickable home from 1.473 s to 0.971 s on desktop and from 1.517 s to 1.018 s on the emulated phone ([A/B](data/v57-preview/home-preload-ab.txt)). The live effect is measured after the deploy.

Opening a lesson straight from the Course list takes about 0.2 s more than in V4. That is V5.1's deliberate trade: the Learn page renders from a 3 KB preview and loads the 229 KB course afterwards, which took the desktop Learn first goal from 1.194 s to 0.640 s.

**Release readiness (superseded below).** v5.0.0 is not tagged. The V5 prompt's target that every first goal is no slower than V4 live is not met in 3 of 12 rows. The two Play rows are network-bound and UNRESOLVED without a same-time V4 reference. Portrait Develop, like the persona starter rows, runs through the home's first click, which is the measured V5.3 regression above. The other persona targets are met: every first "aha" came in under 60 s, and every goal was finished without help.

## V5.7 and V5.8 · First click, Learn and a same-CDN V4 reference

- **V5.7** ([PR #77](https://github.com/GauthamCodes/coco-labs/pull/77), merged as `8a1e9eb9`, [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48702346487)): the root `index.html` preloads the home's lazy chunks, which a Vite post-hook derives from the bundle graph. Public pages leave them out. Smoke passed 9/9, the core archive is `acaf2d79`, and the live root carries the preload while the concept pages do not ([deploy](data/v57-live/)). In a local A/B at 170 ms latency, a clickable home went from 1.473 s to 0.971 s on desktop and from 1.517 s to 1.018 s on the emulated phone ([A/B](data/v57-preview/home-preload-ab.txt)).
- **V5.8** ([PR #79](https://github.com/GauthamCodes/coco-labs/pull/79), merged as `b72b8a84`, [Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/48727700302)): a Learn link's prediction file now starts with the route instead of after the Learn code mounts. Smoke passed 9/9, browsers and home passed, and the core archive is still `acaf2d79`. On live build `7bb7e465`, the frame-precise desktop Learn goal took 0.404 s ([deploy](data/v58-live/)).

**Same-CDN V4 reference.** V4 is no longer live, and its single recorded sample cannot separate code from the CDN. Draft [PR #78](https://github.com/GauthamCodes/coco-labs/pull/78) (do not merge) puts an empty commit on the v4.0.0 tree, so the staging site publishes V4 on the same GitHub Pages CDN as V5.

**Measurement correction.** Playwright's locator waits and clicks poll in steps that grow to 500 ms. A button that appears 300 ms after a wait starts is seen at 782 ms ([record](data/v57-v4ref/playwright-quantization.txt)). The first-goal tool, the persona script and V4's canonical baseline therefore carry up to about 0.5 s of quantization per waiting step, and differences below that on goals under 2 s were not being measured. [`tools/v5/first_goals_precise.mjs`](../../lab_web/tools/v5/first_goals_precise.mjs) runs the same route with `requestAnimationFrame`-polled waits.

**Frame-precise comparison**, 4 rounds with the arm order rotated, quiet gate, RTX 4050, AC with the balanced profile ([summary](data/v58-precise/summary.json)):

| Goal (median) | V4 (pr-78) | V5.7 live | V5.8 (pr-79) | V5.8 vs V4 |
|---|---|---|---|---|
| Desktop Learn | 0.559 s | 1.121 s | 0.601 s | +7% |
| Landscape Learn | 0.543 s | 0.550 s | 0.472 s | −13% |
| Portrait Learn | 1.480 s | 1.128 s | 0.650 s | −56% |
| Desktop Play | 4.755 s | 5.412 s | 4.168 s | −12% |
| Landscape Play | 3.756 s | 4.074 s | 4.070 s | +8% |
| Desktop Develop | 0.861 s | 1.326 s | 1.078 s | **+25%** |
| Landscape Develop | 0.790 s | 0.867 s | 0.888 s | **+12%** |
| Portrait Develop | 1.211 s | 1.014 s | 0.889 s | −27% |

- **Portrait Play failed for all three builds in this tool** (a gap in its portrait path, not a site result), and it is not reported. The interleaved `intent_paths.mjs` comparison put it at +0.2% ([v4-vs-v5](data/v57-v4ref/v4-vs-v5.json)). Research is equal in isolated runs: V5 51.1 and 55.2 s against V4 56.2 and 54.7 s.
- **Develop:** desktop and landscape medians stay over V4 + 10% on 4 samples each, with overlapping ranges (V4 desktop 0.79–1.47 s). A trace of the Develop chain after the click shows the same two-wave shape in both versions. The export button was ready 405–669 ms after the click in V5.8, against 414–817 ms in V4, and V5.8 loaded 82 KB against 140–279 KB ([trace](data/v58-precise/develop-chain.txt)). No V5 cause was found after the click. The difference is **UNRESOLVED** at this sample size.
- **Sequencing:** run back to back in one browser after Play and Research, V5's Learn and Develop slow down more than V4's (the interleaved first goals). The cause is **UNRESOLVED**.

**Release readiness for v5.0.0:**
- Met: every first "aha" under 60 s; every persona goal finished without help; vitals 12/12; Play at 60 fps; smoke and the daily smoke pass.
- Met within the measurement's resolution: first goals no slower than V4 for Play, Research and Learn.
- Not met: Desktop and landscape Develop are nominally over, with the cause unresolved.
- Open and non-blocking: the physical phone, local container driving, remote ROS 2 forwarding, native Safari and full WCAG 2.2 AA.

Tagging, the GitHub release and the GHCR image are outward-facing, so they wait for Gautham's decision.
