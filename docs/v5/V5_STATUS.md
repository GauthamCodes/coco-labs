# COCO Lab V5 status

**2026-12-11: v5.0.0 is released** (Gautham approved). See "V5 · Released" at the end.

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

## V5.5 · Personas, audit and fixes

V5.5 shipped as #75 (`f013caa3`). Its preparation, gate, live audit, the independent fresh-session persona audit and the disposition of each defect (D1–D17) are kept verbatim in [V5_HISTORY.md](V5_HISTORY.md#v55--live-and-the-independent-audit). The audit report is in [data/v55-independent/REPORT.md](data/v55-independent/REPORT.md).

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

**Release readiness for v5.0.0 (superseded by the 8-round comparison below):**
- Met: every first "aha" under 60 s; every persona goal finished without help; vitals 12/12; Play at 60 fps; smoke and the daily smoke pass.
- Met within the measurement's resolution: first goals no slower than V4 for Play, Research and Learn.
- Not met: Desktop and landscape Develop are nominally over, with the cause unresolved.
- Open and non-blocking: the physical phone, local container driving, remote ROS 2 forwarding, native Safari and full WCAG 2.2 AA.

Tagging, the GitHub release and the GHCR image are outward-facing, so they wait for Gautham's decision.

### Eight-round confirmation (2026-12-11)

V4 (#78 reopened) against live V5.8 build `52a032b6`, using the frame-precise tool with its portrait Play path fixed. There were 8 rounds alternating which build went first, with the quiet gate, the RTX 4050, and AC power with the balanced profile. All 144 runs passed. The p-value is a permutation test on the difference of medians. [Summary](data/v59-precise/summary.json)

| Goal | V4 median | V5.8 median | Change | p |
|---|---|---|---|---|
| Desktop Learn | 0.994 s | 0.851 s | −14% | 0.61 |
| Landscape Learn | 0.616 s | 0.591 s | −4% | 0.87 |
| Portrait Learn | 0.530 s | 0.569 s | +7% | 0.42 |
| Desktop Develop | 1.073 s | 1.418 s | +32% | 0.21 |
| Landscape Develop | 0.934 s | 1.012 s | +8% | 0.65 |
| Portrait Develop | 0.879 s | 0.966 s | +10% | 0.22 |
| Desktop Play | 4.850 s | 5.030 s | +4% | 0.88 |
| Landscape Play | 4.049 s | 4.614 s | +14% | **0.004** |
| Portrait Play | 4.148 s | 4.595 s | +11% | 0.14 |

- **Play:** the one significant difference, landscape Play, is the WASM download. The file is byte-identical in both builds but is served from different URLs (staging against live), so each URL has its own edge-cache state. With each run's own download removed, V5.8's Play is level with V4: desktop −0.57 s, landscape +0.08 s and portrait +0.06 s, with p from 0.29 to 0.36.
- **Develop:** desktop is +32%, but the difference is not significant (p = 0.21). Every Develop file also comes from a different URL for each build.

**Release readiness for v5.0.0.**
- **No goal shows a statistically significant regression attributable to V5's code.** Learn is level or faster; Play without its network download is level; Develop's differences are not significant at n = 8; Research is equal.
- **Persona targets are met:** every first "aha" under 60 s, every goal finished without help, and 60/60 scripted journeys.
- **Production bar met:** vitals 12/12, Play at 60 fps, daily smoke passing.
- **Open and non-blocking:** physical phone, native Safari, full WCAG 2.2 AA, and the intermittent CI update-isolation stall.

The release itself (tag, GitHub release, GHCR image) is ready on branch `v5/release`, with `publish-v50.sh` and `publish-v50-image.sh` in `.v4-ops`, and waits for Gautham's approval.

## V5.9 · Tooling live (#81)

#81 merged as `be664e13` and deployed build `4ceeb17c`. The model archive is still `acaf2d79`. The live smoke passed 9/9, and frame-precise desktop Learn took 0.361 s on the RTX 4050. [Evidence](data/v510-live/)

- **Local suites at `c1d7b68e`:** the same state as every earlier gate. Web suites, 331 tool tests, 710 web unit tests, typecheck, build, `check_dist` and schemas passed. `coco_lab`'s two lint failures sit in files unchanged since v4.0.0; fixing `diagnosis.py` would change the model hash. `coco_lab_ros` passed 4/4 with a private overlay.
- **Update isolation:** the check now prints the worker trace on every run. On this deploy's CI run it passed. Build B installed in 1.4 s, with all 286 fetches, body reads and digests and 288 cache puts finished by the first 1 s heartbeat, and both reload navigations were answered within 4 ms ([trace](data/v510-live/update-isolation-ci-trace.json)). The one local stall (18 s install, unsettled navigation) has not recurred in 8 local runs since. The cause remains **UNRESOLVED**; the next CI stall will show which stage stops advancing.
- **Gate note:** `ship-v510.sh` first pointed at #80's failed first-attempt smoke and stopped before merging. The passing rerun smoke (8/8) is the correct previous record.
- **Release:** draft PR #82 (`v5/release`) carries CITATION 5.0.0, the changelog heading and the V5 demo video and GIFs. It waits for Gautham. The staging 403 fix is coco-labs-staging PR #1, also Gautham's to merge.

## V5 · Released v5.0.0 (2026-12-11)

Gautham approved the release on 2026-12-11. #82 (`v5/release`) passed the gate: exact-head CI 6/6, local suites the same as every earlier gate, the self-review, and a staging preview at the head. It merged as `a6731ac8` and deployed build `dee8eaf1`. The model archive is still `acaf2d79`. [Evidence](data/v511-live/)

- **Live:** smoke 9/9; the footer reads "Latest release v5.0.0" ([check](data/v511-live/footer.json)); precise desktop Learn took 0.384 s on the RTX 4050.
- **Tag and release:** [`v5.0.0`](https://github.com/GauthamCodes/coco-labs/releases/tag/v5.0.0) points to `a6731ac8` and is marked Latest. It carries the [release notes](data/v511-live/release-notes.md) and the demo video. Every number in the notes traces to this file or V5_HISTORY, and they state the open negatives (Develop +8% to +32% unresolved; 9 of 26 persona endpoints more than 10% slower than V4).
- **GHCR image:** `ghcr.io/gauthamcodes/coco-ros2:5.0.0`, digest `sha256:7510691fcc22cef0ebc28b2d08e049f0ed88376d6f2d5affaa9a7815c3e8189e`, built and pushed by [CI run 48820300339](https://github.com/GauthamCodes/coco-labs/actions/runs/48820300339) from `a6731ac8`. Its manifest is byte-identical to `sha-a6731ac8edce` ([inspect](data/v511-live/image-inspect.txt)).
- **Staging:** Gautham merged coco-labs-staging PR #1 (`3b0acbef`). Its first run discovered open PRs with the workflow token and published #82's preview.
