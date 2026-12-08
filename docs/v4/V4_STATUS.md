# V4 · Purpose-driven navigation

Started on the Acer Nitro laptop, 2026-12-03 IST. Base `5fd54a1` (after v3.0.0).
Worktree `~/coco_labs_ws/worktrees/v4`, branch `v4/purpose`. Owner authority and rollback procedure are in README §9, AGENTS.md and docs/STATUS.md.

## V4.1 · deployed

Existing pieces inspected before implementation: TitleScreen, Welcome and the shared same-document router, the Free Drive route, the A* against Dijkstra lesson, the experiment builder and statistics, Algorithm Studio, Live Stack, and the About guide. Use those destinations. The title should offer four intents on first paint, with a visible path on arrival and access to the full directory. V3 comparison endpoints and timings are in [audit 2](../v3/AUDIT2.md#time-per-persona).

Laptop preflight: charger online, lid open, gh logged in as GauthamCodes. No running Docker containers, FR3, Isaac or Gazebo processes detected. After worktree creation 12,091,432,960 bytes free.

## Outstanding

V4.1 is live. V4.2 is in PR #61. The later stages have separate local worktrees and ship in order.

## V4.1 verification

Local package suites passed 12/12, including 1,510 coco_lab tests. Build-tool tests passed 330/330 and web tests passed 704/704. The catalog and arena builds replayed the recorded runs. Production build and distribution checks passed. The real phone is absent from ADB.

The first research preview returned `162261362f8f434e`. The V3 audit reported `637199ac68f3e433`. The title in an experiment spec contributes to its ID, and the ID is hashed into each run chain. The guided preview initially wrote its display heading into the spec title. The guided page now renders that heading separately and uses the V3 default title in the spec. Verify the same A* and Dijkstra spec in the live baseline and current preview before merging. The model archive and Depot world JSON in live V3 and preview V4 were independently downloaded and have matching SHA-256 values, respectively `acaf2d7949d49fed5e43a441aca9b471d989bb6cc1b946b6055f1645ced99066` and `11b39c5aa9e5c1530d50babd582a8d08e0858e8605ebb9fe82fa80504b9c7e04`.

### Candidate evidence

The fixed candidate `27c5453` reproduced V3's `637199ac68f3e433` digest at desktop and in both emulated phone orientations. The browser forms produced [identical experiment specs](data/spec-equality.json). Raw [live V3 first-goal runs](data/paths-v3/) and [local V4 rehearsals](data/paths-candidate/) are retained. The live V4 first-goal timing comparison will follow deployment on AC.

The full audit goals in V4.7 include controlled movement, the rest of the lesson, experiment export/reproduction and a working LIVE connection. Raw records and screenshots are in `docs/v4/data`. The CI gate passed on [PR #60](https://github.com/GauthamCodes/coco-labs/pull/60).

V4.2 preparation is in the separate local `v4/answers` worktree. Existing parts reused: the benchmark and runner, native statistics, SuccessBars and BoxPlot, export download and reproducible links, and per-run Compare replay. The V4.2 PR follows V4.1's deploy and live smoke.

### Merge and deployment

[PR #60](https://github.com/GauthamCodes/coco-labs/pull/60) merged as `bb293114` after the [Lab checks for `27c5453`](https://github.com/GauthamCodes/coco-labs/actions/runs/46964646753), ROS CI and Paper checks passed. Lab includes Chromium, Firefox and WebKit determinism and the native/Pyodide parity checks. The [manual Pages deploy](https://github.com/GauthamCodes/coco-labs/actions/runs/47013429923) completed. [Live smoke](data/smoke-live/smoke.json) passed 9/9, including the update notice on the About tab opened before deployment. The [preview smoke](data/smoke-preview/smoke.json) passed 8/8.

A one-minute desktop Play run on AC and the RTX 4050 drew a median 59.73 fps, with no context loss or page errors. The machine also ran experiment checks during that measurement. [Raw Play measurements](data/play-fps/v4-preview-desktop.json).

V4.2's [separate branch](https://github.com/GauthamCodes/coco-labs/tree/v4/answers) has full computed records for eight question templates. Narrow-aisle and fleet results reproduced the native digests and finding text in Chromium, with a Markdown export for each.

## 2026-12-03 evening session

The charger was reconnected and reported online. The lid was open during preflight. Disk had 8.6 GB free near the end of these local previews. No Gazebo or internship jobs were started.

- **V4.2 · Answers.** [PR #61](https://github.com/GauthamCodes/coco-labs/pull/61) is open on `v4/answers`, head `70c6f22`. ROS and Paper passed. [Lab](https://github.com/GauthamCodes/coco-labs/actions/runs/47116083077) is running. A local shell process records the merge SHA and manual deploy ID after CI and AC checks, then runs the smoke test from a tab opened before deployment. Its logs are `/tmp/coco-v42-ship.log` and `/tmp/coco-v42-live/`. On smoke failure, revert the merge immediately, merge the revert, redeploy, and smoke-test the rollback. Consult remote state before repeating any GitHub action. Eight templates completed 660 native runs. Chromium verified narrow-aisle and fleet digests, Markdown export, exact reproduction, and a failure replay. In 30 matched narrow-aisle routes, A* checked a median 9,523.5 cells and Dijkstra 89,111. Both found paths in all 30. The paired rank-biserial effect for cells checked was −1. Evidence is in `v4-answers/docs/v4/data/answers-preview/`.
- **V4.3 · Diagnosis.** Local head `5a59799` in `v4-diagnosis`. Seven native tests passed. They exercise inflation, lethal goal, oscillation, divergence, deadlock, timeout and unknown. The lethal-goal fixture moves an existing benchmark goal onto lethal geometry. Chromium opened a real failed plan and showed the inflation diagnosis. Of 109 recorded no-progress failures replayed, 64 matched oscillation and 45 remained unknown. Other failure groups have spot checks. The browser model archive SHA stayed `acaf2d7949d49fed5e43a441aca9b471d989bb6cc1b946b6055f1645ced99066`. Evidence is in `v4-diagnosis/docs/v4/data/diagnosis-preview/`. After #61 deploys and passes smoke, rebase V4.3 onto merged main from `ea84489`, publish and create the next PR.
- **V4.4 · Easier tools.** Local head `3a7b503` in `v4-ease`. Chromium ran a 20-run preset and displayed the answer, selected the 100-run preset, ran the Studio starter in about 7.3 seconds, validated three world templates, dragged and undid a box, and verified Compare controls above the map in portrait. The connection checklist used the existing local gateway fixture. The Docker version came from Docker itself. A full 100-run benchmark, a real COCO container, the physical phone, and a complete check of all P2s are pending. See `v4-ease/docs/v4/data/ease-preview/`.
- **V4.5 · Games.** Local head `2b22383` in `v4-games`. Rush Hour uses the existing M6 rules and a native reference replay. Seven selected native game tests passed. Chromium reached the Rush Hour course and issued an AUTO plan, observed Fog Scout change its map while driving, and reached the Lost & Found debrief with a measured error. The games link to the Learn lessons for changing routes, mapping and finding your position. Rush Hour and Lost & Found link to prepared questions and Fog Scout links to the mapping exercise. Full Rush Hour and Fog Scout completions in the browser remain unchecked. See `v4-games/docs/v4/data/games-preview/`.
- **V4.6 · External ROS 2.** Local head `a928f71` in `v4-external`. Foxglove Bridge 3.6.3 connected to a ROS 2 Jazzy fixture on isolated domain 118. It received `/scan`, `/odom`, `/tf`, `/tf_static`, `/map` and `/plan`. Frames were `test_map`, `test_odom`, `test_base` and `test_laser`. Playwright verified the default read-only connection, explicit opt-in for driving, a velocity command received by the test node, and zero on release. MODEL used the fixture occupancy grid and reached the fixture goal. The short LIVE interval ended before that goal and its remaining distance is shown. The trial was a software fixture. At this checkpoint, route-complete LIVE comparison and remote forwarding were unchecked. Sixty-three focused tests passed. A full suite in the sparse checkout lacked tracked test fixtures. See `v4-external/docs/v4/data/external-preview/`.
- **V4.7 · Release.** The fresh independent audit, report against V3 timings, release tag, citation, demo video and GIFs are pending the earlier live deploys. The V4.1 path timings above cover first goals and do not replace V4.7's full tasks.

Local later branches are stacked. V4.4 starts from V4.3's `517650f`. V4.5 starts from V4.4's `c467f7d`. V4.6 starts from V4.5's `1eb7372`. Rebase each unpushed branch onto main when its predecessor is live, using that original fork as the upstream boundary. Retain the local evidence trees and check `gh pr checks` before each merge.

## 2026-12-04 continuation

- V4.2 [PR #61](https://github.com/GauthamCodes/coco-labs/pull/61) merged as `1ce30ada` after all five checks passed. [Pages attempt 1](https://github.com/GauthamCodes/coco-labs/actions/runs/47128112210/attempts/1) timed out in the browser job. This followed a 37-minute installation step. The Deploy site job was skipped and the Pages API confirmed V4.1 remained live. The closed smoke tab was from the cancelled deployment. [Attempt 2](https://github.com/GauthamCodes/coco-labs/actions/runs/47128112210/attempts/2) reruns only the unsuccessful checks and the deploy. A fresh smoke tab opened before the retry. Watch `/tmp/coco-v42-retry.log` and `/tmp/coco-v42-retry/smoke/smoke.json`.
- V4.3 rebased onto merged V4.2 and pushed as [draft PR #62](https://github.com/GauthamCodes/coco-labs/pull/62), head `d27ae31`. Its CI can run while the Pages retry runs. Merge and deploy are gated on the V4.2 live smoke and all the V4.3 checks. Watch `/tmp/coco-v43-ship.log` and `/tmp/coco-v43-live/`.
- V4.4 completed the full 100-run preset in 35.5 s in an emulated landscape browser. The Studio starter ran in 6.8 s in that run. The scripted desktop Learn lesson from home through My progress took 10.63 s before and 10.13 s after parallelising sandbox downloads on local previews. An earlier rehearsal on live V4.1 took 20.23 s, above the V3 audited 15.7 s. The independent live test is still due. A PR check is prepared to run the new wizard against a pinned COCO container without pulling its 2.68 GB unpacked image onto the laptop.
- V4.5 local head `21ba217`. The browser completed Fog Scout and went to the debrief at 88.1 m² scanned in the recorded run. It reproduced the original scripted Rush Hour inputs and reached the debrief in 102.2 simulated seconds with zero contacts. All three game debrief links were checked as browser links in the preview. Evidence is in `v4-games/docs/v4/data/games-preview/`.
- V4.6 local head `d34bf57`. The developer path links directly to the external connection. The six test suites for COCO control, Foxglove, CDR and Model vs LIVE passed 63 tests. The isolated ROS 2 publisher also received the terminal zero command.

### Prepared previews and gates

- V4.4 head `d266159`. Completed polish checks at both phone sizes and on desktop. The narrow-aisle print check renders as one A4 page with two charts, the digest and two verified hyperlinks. The local Play preview starts the interpreter alongside the game view. From home to manual motion it took 4.01 s on desktop, 4.30 s in landscape emulation and 4.35 s in portrait emulation. The V4.7 timing gate uses the live deployment on AC.
- V4.5 head `afe23fe`. The repeatable Rush Hour browser reference is `lab_web/tools/v4/rush_reference_browser.mjs`. Fog Scout’s completed route and the three game debriefs are in the candidate evidence.
- V4.6 head `4aff66f`. The developer path links to the external connection. The test suite now has 66 passing focused tests, including missing topics, rotated transforms and non-default frame names. The external setup guide is `docs/v4/ROS2.md` on that branch.
- V4.7 demo capture and cutting scripts rehearsed on a local build. Preserve the local video as rehearsal evidence. Record the actual replacement video and README GIFs from the live candidate after V4.6 deploys. The independent audit, release date, tag and release remain pending.

The shell at `/tmp/coco-v4-prepare-draft.sh` prepares the next draft after its predecessor’s merge. The later gates are in `/tmp/coco-v4-later-gates.sh`. Each merge waits for its predecessor’s live smoke and for its own PR checks. Deployment records, smoke results and any rollback marker are in `/tmp/coco-v4{3,4,5,6}-live/`. The stages can be inspected with `gh pr view` and `gh run view` before resuming after an interruption.

## 2026-12-04 morning continuation

- **V4.2 is live.** The [Pages retry](https://github.com/GauthamCodes/coco-labs/actions/runs/47128112210/attempts/2) succeeded and live smoke passed 9/9. The already-open About tab showed the new version without a reload. Smoke evidence is `/tmp/coco-v42-retry/smoke/smoke.json` and is committed in the V4.3 branch.
- **V4.3 remains in draft.** The first CI had one native failure among 1,512 tests. The shared determinism guard caught a direct `math` import in diagnosis. Commit `74000a0` uses the model’s numeric facade and triggered new checks on [PR #62](https://github.com/GauthamCodes/coco-labs/pull/62). Its merge and deploy gate was restarted. See `/tmp/coco-v43-ship-retry.log`.
- The V4.4 draft preparation and later release gates were restarted. They follow the preceding checks and live smoke. Disk was 8.76 GB free after replacing a duplicate, reproducible dependency directory with the same lockfile installation from the diagnosis worktree.

### Additional morning verification

- The live narrow-aisle template produced and reproduced digest `2df1d0bd96951082ad…`. Both methods found routes in 30 of 30 cases. [Live finding and Markdown export](data/answers-live/).
- The typecheck and rebuilt diagnostic preview passed. The 27 native diagnosis and numerics tests passed. [Diagnosis repeat](data/diagnosis-recheck/).
- An integrated local build from the staged V4.3–V4.6 branches passed the Workbench, Studio, editor, game entry and external ROS 2 previews. The combined preview kept the core model hash.
- The live V4.2 desktop researcher rehearsal took 120.90 s through exact reproduction, compared with V3’s 115.3 s. The V4.4 worker startup change and desktop worker-cap experiment took 99.86 s locally, down from 111.41 s on the local baseline. Those runs used the same 200-run digest. V4.4 head is `483a367`.
- V4.5 head `b7c6310` links Fog Scout to the prepared Map lens experiment. Chromium completed the game and opened that experiment.
- V4.6 head `3b6961b` completes a read-only route comparison using Foxglove Bridge and the ROS 2 Jazzy fixture. The LIVE viewer measured 5.83 m of odometry and a 0.00 m endpoint error.

## 2026-12-04 evening checkpoint

- [V4.3 PR #62](https://github.com/GauthamCodes/coco-labs/pull/62) is clean and remains in draft at `74000a0`. All five checks passed on that head. [Lab CI](https://github.com/GauthamCodes/coco-labs/actions/runs/47254382050) passed native tests, determinism across browser engines and parity. A transient GitHub connection error interrupted the merge before any new deployment. The live site is V4.2.
- The laptop reported battery power and an open lid. Deployment waits for power. The updated gate retries read-only GitHub queries and checks GitHub’s recorded state after an uncertain write. After power returns, start `/tmp/coco-v4-gated-ship.sh` for PR 62 with the V4.2 smoke result as its prerequisite, and restart the V4.4 draft preparation and later gates.
- The local landscape researcher rehearsal kept two workers and reproduced the same digest. Its full local path took 211.76 s. The independent live timing gate remains open. [Raw rehearsal](data/persona-rehearsal/local-landscape-research.json).

### Resume after the power interruption

- GitHub confirmed [PR #62](https://github.com/GauthamCodes/coco-labs/pull/62) was still a draft at `74000a0`, with five passing checks and no merge. The lid was open and GitHub CLI was authenticated. The laptop was still on battery.
- The V4.3 gate is queued locally in `/tmp/coco-v4-resume-on-ac.sh`. It waits for the charger to report online and the lid to be open. The log is `/tmp/coco-v4-resume-on-ac.log`. If the process has exited, inspect the PR and Pages state before restarting it.
- Removed the clean V4.2 worktree after confirming its head was an ancestor of `origin/main`. Its committed evidence is on main. The removal cleared duplicate generated files and left 9.09 GB free.


## 2026-12-05 continuation

- Owner clarification. AC is required for performance measurements. Live timing comparisons use the same V3 live endpoint and workload. The phone research path uses Quick by default and retains the 200-run benchmark for a matched comparison. Physical robot verification is outside scope because no physical COCO robot exists.
- [V4.3 PR #62](https://github.com/GauthamCodes/coco-labs/pull/62) merged as `06aba3fa`. [Pages deployed](https://github.com/GauthamCodes/coco-labs/actions/runs/47354397444). [Live smoke](data/diagnosis-live/smoke.json) passed 9/9, including the open-tab update notice.
- [V4.4 PR #63](https://github.com/GauthamCodes/coco-labs/pull/63) opened in draft. Its [real COCO container wizard job](https://github.com/GauthamCodes/coco-labs/actions/runs/47354440272/job/145145417254) passed using the pinned release image. The browser update-isolation job found a prewarmed Play worker could start before the service-worker handshake. The local update test passed after waiting for that handshake on controlled pages.

- V4.4 draft head `6377eb83` adds the phone's default 20-run Quick experiment, an interim answer from received runs, and the option to run the same 200-run workload used in V3. The [functional phone test](data/ease-preview/phone-research.json) saw the answer after the first result, exported a ZIP, and reproduced the finding and digest in a fresh landscape context.
- The no-progress diagnosis review replayed all 109 original chains. Coverage moved from 64 of 109 to 80 of 109. Sixteen cases now match the tested turning-in-place rule, and 29 remain unknown. All 64 oscillation findings were unchanged. Thirty-three focused tests passed. The live V4.3 model and rebuilt V4.4 core archive hashes agree. [Coverage evidence](data/diagnosis-coverage/)
- The V4.4–V4.6 shipping gate is running. It waits for PR #63 CI and merges each stage only after the previous live smoke passed. Functional deployment and smoke are allowed on battery. The live first-goal and independent persona timing checks will run on AC after V4.6. The full 200-run phone comparison and the default Quick experience are recorded separately.

### Interim live first goals on AC

These measurements compare the live V3 and V4.3 site at matching goals on the laptop in balanced mode. Each cell gives clicks or selections, then seconds, before → after. The phone browser sizes were emulated. One landscape Studio navigation timed out and was retried in a fresh context. The final live run will use the release candidate.

| First goal | Desktop | Emulated landscape | Emulated portrait |
| --- | --- | --- | --- |
| Free Drive HUD visible | 4 → 2, 9.49 → 9.54 s | 4 → 2, 13.73 → 7.95 s | 4 → 2, 7.19 → 8.05 s |
| First lesson prediction graded | 4 → 2, 1.65 → 2.46 s | 4 → 2, 2.19 → 1.73 s | 4 → 2, 1.86 → 2.87 s |
| 200 Depot benchmark runs complete | 5 → 2, 126.03 → 67.64 s | 5 → 2, 145.94 → 98.75 s | 5 → 2, 106.89 → 82.54 s |
| Studio ROS 2 package downloaded | 4 → 2, 13.05 → 11.74 s | 4 → 2, 9.53 → 19.88 s | 4 → 2, 6.29 → 16.87 s |

[Raw V4.3 timing records](data/diagnosis-live/first-goals/).

### V4.4 shipping and V4.5 checks

- [V4.4 PR #63](https://github.com/GauthamCodes/coco-labs/pull/63) merged at `cecd5830` after all six checks passed. Lab ran 1,516 native tests. Its browser checks passed update isolation, the phone Quick reproduction, and cross-engine determinism. Native/Pyodide experiment and algorithm-file parity passed. The real COCO container wizard passed on this head.
- [V4.4 Pages dispatch](https://github.com/GauthamCodes/coco-labs/actions/runs/47413968531) is running. The pre-deploy About tab was controlled by the previous build's service worker before the merge. The live smoke waits on the Pages deploy job.
- [V4.5 PR #64](https://github.com/GauthamCodes/coco-labs/pull/64) is a draft at `63986862` with its own CI. The merge remains gated on V4.4's live smoke.
- The interim Studio comparison showed slower package export in both phone sizes. The V4.7 candidate uses the existing Python exporter during the build for the unchanged A* starter. Chromium verified that the downloaded package contains the same 10 files as the sandbox fallback, and that the fast download does not start the sandbox. [Browser evidence](data/studio-starter/browser.json)

### V4.4 deployed

- [V4.4 Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/47413968531) deployed `cecd5830`. [Live smoke](data/ease-live/smoke.json) passed 9/9. The old tab was already controlled and displayed the update notice without reloading.
- [V4.5 PR #64](https://github.com/GauthamCodes/coco-labs/pull/64) passed all six checks on `63986862`, including the COCO container wizard. The gate opens an old-build tab before merging and deploying. V4.6 preparation follows the V4.5 merge.

- [The live phone Quick check](data/ease-live/quick-answer.json) showed an answer after the first received run, exported a ZIP, and reproduced the same 20-run finding and digest in a fresh landscape context. No timing was taken on battery.
- The first V4.5 pre-deploy tab reached its service-worker install deadline while the worker was still filling its cache. PR #64 was unchanged and Pages still served V4.4. The gate retried with a longer readiness window.

### V4.5 merged and V4.6 checks started

- [V4.5 PR #64](https://github.com/GauthamCodes/coco-labs/pull/64) merged at `a9c07816`. [Pages dispatch](https://github.com/GauthamCodes/coco-labs/actions/runs/47486675700) is running. The preflight retry confirmed control of the old V4.4 tab before the merge.
- [V4.6 PR #65](https://github.com/GauthamCodes/coco-labs/pull/65) is a draft at `1a7feece`. Its checks run while V4.5 deploys. The real container wizard remains a required V4 check.
- The laptop reports battery power. Functional checks and deployments continue. Performance measurements wait for AC.

### V4.5 deployed and V4.6 checks rerun

- [V4.5 Pages](https://github.com/GauthamCodes/coco-labs/actions/runs/47486675700) deployed `a9c07816`. The laptop restarted during the deployment wait and closed the old tab. [Recovered smoke](data/games-live/smoke.json) passed all eight live functional checks. The deployed core model archive still has SHA-256 `acaf2d7949d49fed5e43a441aca9b471d989bb6cc1b946b6055f1645ced99066`.
- The first V4.6 Lab run passed native and browser determinism checks. Its site-build job caught a pre-V4 assertion that banned every Foxglove topic advertisement. The COCO bridge still has a read-only connection. The revised test attempts a command even when the server allows client publishing and verifies that the default client sends none. The two focused suites passed 20 tests. [PR #65](https://github.com/GauthamCodes/coco-labs/pull/65) reruns CI at `64ef494b`.
- The deployment queue and test outputs now use `~/coco_labs_ws/worktrees/.v4-ops`, which survives a reboot. V4.7 is staged in the local `v4-release` worktree. The laptop has AC power and the lid is open.

### V4.5 rollback

- Lost & Found reached the result screen and linked to its localisation lesson and question. Fog Scout found the marker, scanned 88.1 square metres in the recorded run, and opened the prepared mapping experiment. [Live results](data/games-live/lost-and-fog.json)
- Rush Hour's Play button stayed disabled at model startup in two live checks. A separate run reached the same state at its 240-second deadline. [Startup evidence](data/games-live/rush-startup-failure.json)
- Reverted V4.5 using `git revert -m 1`. [Rollback PR #66](https://github.com/GauthamCodes/coco-labs/pull/66) merged as `d226f55e`. The resulting tree matches the verified V4.4 tree. [Rollback Pages run](https://github.com/GauthamCodes/coco-labs/actions/runs/47547849166) is underway. V4.6 remains in draft while the cause is investigated, V4.5 is recovered and the rollback smoke is completed.

- A longer live Rush Hour trace showed the Python runtime eventually finished loading. The displayed label had advanced before the runtime was ready. A compressed download of the same Wasm asset took 59.87 seconds on the laptop connection.
- [V4.5 recovery PR #67](https://github.com/GauthamCodes/coco-labs/pull/67) restores the games, reports the current startup stage, and gives the visitor Retry and Back to games while the model loads. The [emulated landscape startup test](data/games-live/recovery-preview-retry.json) stalled the first worker and started Rush Hour after retry. The [full reference replay](data/games-live/recovery-preview-rush.json) finished in 102.2 simulated seconds with zero contacts. Lab now includes the startup test.
- [V4.6 PR #65](https://github.com/GauthamCodes/coco-labs/pull/65) tests the integrated candidate at `1da8279e`. The press and release rules for optional driving are unchanged. Its merge still requires the restored V4.5 deployment and live smoke.

- Before the rollback published, a longer run on the live V4.5 build completed Rush Hour in 102.2 simulated seconds with zero contacts and showed the lesson and experiment links. [Live reference replay](data/games-live/rush-complete.json)

## 2026-12-06 · V4.6 live

- The [rollback](https://github.com/GauthamCodes/coco-labs/actions/runs/47547849166) published and passed [live smoke 9/9](data/games-rollback/smoke.json).
- [V4.5 recovery PR #67](https://github.com/GauthamCodes/coco-labs/pull/67) merged as `dfaf4321`. [Pages deployed](https://github.com/GauthamCodes/coco-labs/actions/runs/47557101050) and [live smoke passed 9/9](data/games-recovery-live/smoke.json). The live Rush Hour reference again finished in 102.2 simulated seconds with zero contacts and both debrief links. [Live replay](data/games-recovery-live/rush-complete.json)
- [V4.6 PR #65](https://github.com/GauthamCodes/coco-labs/pull/65) merged as `85060061`. Its exact head passed all six checks, including the real COCO simulation container wizard. [Pages deployed](https://github.com/GauthamCodes/coco-labs/actions/runs/47562770291) and [live smoke passed 9/9](data/ros2-live/smoke.json).
- The public site connected to the local ROS 2 Jazzy fixture through Foxglove Bridge. It received /scan, /odom, /tf, /tf_static, /map and /plan, and identified test_base, test_laser, test_map and test_odom. The read-only comparison measured 5.83 m of LIVE odometry and 0.00 m remaining at the goal. The MODEL finished the same route. [Live route](data/ros2-live/route.json)
- The independent V4.7 audit started in a fresh session, on AC. The first local COCO image extraction was interrupted by the disk guard while more than 8 GB remained. Hosted CI completed the wizard check with the pinned image.

## 2026-12-06 · V4.7 release candidate

- [Draft PR #68](https://github.com/GauthamCodes/coco-labs/pull/68) contains the release candidate in `~/coco_labs_ws/worktrees/v4-release`. The audit independently reproduced a false MODEL STOP-release log, incorrect Play LIVE STOP feedback for a spectator, and a failed hold-to-release for a driver. The candidate uses the actual session latch for MODEL and the gateway's reported latch for LIVE. Chromium passed the MODEL log, hold-to-release, portrait telemetry, tutorial and Course count checks on the production preview. The LIVE regression fixture is a separate check.
- The V4.6 audit measured the full 200-run research journey at 95.897 s desktop, 169.540 s landscape and 185.586 s portrait. V3 live took 115.3 s, 172.7 s and 173.7 s for the same workload and reproduction. Default Quick finished 20 runs in 17.564 s in landscape and 17.249 s in portrait. Several Play, Learn and Studio timings still missed their V3 marks. The V4.7 candidate moves the hero rendering behind the home choices, starts the existing Learn grader earlier and serves the unchanged Studio starter package before starting Python. The same Studio package files and the sandbox fallback passed on the candidate.
- The public V4.6 site supplied the refreshed demo and all three README GIFs. The 67.27 s video shows the browser MODEL and a LIVE ROS 2 Jazzy test publisher through Foxglove Bridge. All ten capture segments passed. The planned `v4.0.0` changelog and citation are in the draft. The release tag has not been created.
- The [real COCO wizard job](https://github.com/GauthamCodes/coco-labs/actions/runs/47549044606/job/145773211639) verified Docker, the pinned container health, local access and a gateway welcome. The independent auditor inspected that result and screenshot. Local real-container driving timings and a physical phone are pending.
- The [independent audit](data/independent-audit/REPORT.md) recorded one P0 and two P1s on live V4.6. The [candidate retest](data/independent-audit/PREVIEW.md) verified the spectator stays MANUAL with a visible refusal and the driver stays STOPPED until release telemetry arrives. The loopback fixture tests the browser controls against expected gateway messages. Play's separate one-minute live V4.6 run recorded 59.74 fps median on the RTX 4050, with no context losses or browser errors.
- After the exact PR checks pass, merge, deploy and smoke-test. Retest both STOP paths on the live deployment. Measure all four live first goals and full personas again on AC with fresh contexts. Record any remaining timing misses before tagging.

## 2026-12-07 · Distribution check

- PR #68's first complete release check passed the native suite, native/Pyodide parity and three-browser checks. The distribution checker rejected three standard URLs embedded in the generated Studio starter's package metadata and README. The candidate permits those three exact strings only in that generated file. A local check accepted the starter and rejected the same strings in a separate file. The release date moved to 7 December.

## 2026-12-07 · Release gate

- PR #68's [first complete Lab run](https://github.com/GauthamCodes/coco-labs/actions/runs/47619226912) passed the native, cross-engine and parity checks. The distribution check rejected the standard schema identifiers and project link in the generated Studio package. Head `15da466e` limits the allowance to those three strings in that package. Two local site builds had the same tree SHA-256, and an injected check rejected all three strings in a separate file. The browser model archive still has its recorded SHA-256.
- The ship process is in `~/coco_labs_ws/worktrees/.v4-ops/ship-v47.sh` and waits for six successful checks on that exact head before merging, deploying and running live smoke. If smoke and the new feature checks pass, `final-audit.sh` runs the fresh-context comparisons on AC. Its log is `v47-ship-retry.log` in the same directory. The tag and GitHub release still require the verified live checks.
- [PR #68](https://github.com/GauthamCodes/coco-labs/pull/68) merged at `e3ce848f`. The [exact-head Lab run](https://github.com/GauthamCodes/coco-labs/actions/runs/47689730639) passed 1,516 native tests, the distribution check, parity, all three browser engines and the [real COCO container wizard](https://github.com/GauthamCodes/coco-labs/actions/runs/47689730639/job/146220894056). [Pages deploy 47696858604](https://github.com/GauthamCodes/coco-labs/actions/runs/47696858604) is running for that merge. The pre-deploy browser tab is controlled by the current live build and waiting for the update.

## 2026-12-07 · V4.7 live

- [Pages deployed the release merge](https://github.com/GauthamCodes/coco-labs/actions/runs/47696858604), and [live smoke passed 9/9](data/release-live/smoke.json). The old tab showed its update notice without reloading. The [public build identifier](data/release-live/live-build) matched the deployment build log. The core model archive kept its recorded SHA-256.
- The [portrait Play checks](data/release-live/play-stop.json), the [Studio package and fallback](data/release-live/studio-starter.json), and both [synthetic gateway STOP regressions](data/release-live/play-live-controls/) passed on that public build. The [pinned COCO simulation wizard](data/release-live/wizard.json) passed in hosted CI.
- The laptop reported battery after smoke. The final matched persona and first-goal timings, desktop Play measurement and tag remain pending. Run `bash final-audit.sh` from `~/coco_labs_ws/worktrees/.v4-ops` once the charger is online.
- The [live landscape Quick check](data/release-live/quick-answer.json) showed the interim answer after the first of 20 results. The ZIP exported, and a fresh context reproduced the exact finding and digest. This was a functional check. A local process is waiting for AC before starting the timing audit. Its log is `~/coco_labs_ws/worktrees/.v4-ops/v47-ac-audit.log`.

## 2026-12-07 · Measured release gate

- The owner's new rule is recorded in [V4_PROMPT.md](V4_PROMPT.md). The release requires all suites, determinism and parity, no open P0/P1, 60 fps Play, and every first goal within 10% of live V3 unless the owner accepts a documented reason. Physical phone testing, local real-container driving timings and remote ROS 2 forwarding remain pending and do not block release.
- The first full live V4.7 audit on AC passed all 20 persona checks after correcting the harness's hard-coded V4.6 build ID. Play measured 60.19 fps median on the RTX 4050 in 60 one-second windows. The full 200-run research journey took 86.225 s desktop, 164.191 s landscape and 160.080 s portrait against 115.3 s, 172.7 s and 173.7 s in V3. Landscape Quick finished in 11.661 s. Raw results and the first-goal comparison are in `~/coco_labs_ws/worktrees/.v4-ops/independent-final`.
- The initial matched readings exceeded the 10% limit for desktop and portrait Play and desktop Learn. A second set's timings varied. The direct Play performance trace placed roughly 9.6 s inside Python initialization. Play waited for that initialization before requesting game data, and Learn loaded its page module before asking for the course file. [PR #69](https://github.com/GauthamCodes/coco-labs/pull/69) overlaps those requests. The production preview passed Play, Learn, STOP, Quick reproduction and the distribution check. The core archive hash matched. Exact CI and repeated live before/after measurements remain in progress.
- The [repeated before-deploy traces](data/release-audit-initial/startup-profile.json) confirm the game pack request starts after Pyodide is ready. Browser Python alone took 1.71–4.17 s on desktop and 1.87–3.39 s in portrait on those repeats. Median first goals in the repeats were 5.50 s for desktop Play, 4.95 s for portrait Play and 0.50 s for desktop Learn. All original timings and these repeats are retained in [the initial audit](data/release-audit-initial/). After the follow-up deploy, compare the same three repeated goals and the complete 12-goal run against V3.

## 2026-12-08 · Released and frozen

- [PR #69](https://github.com/GauthamCodes/coco-labs/pull/69) merged as `af0488d3`. All six exact checks passed. The [Pages deployment](https://github.com/GauthamCodes/coco-labs/actions/runs/47884967721) passed [9/9 live smoke](data/release-audit-final/smoke.json), the package and STOP retests, and the original model SHA-256 check.
- All 12 canonical first goals and the three repeated-goal medians beat the V3 live values. All 20 full persona checks passed. The one-minute live RTX 4050 run reached 60.19 fps median. [Release gate](data/release-audit-final/release-gate.json) · [FPS record](data/release-audit-final/play-fps.json)
- GitHub [published v4.0.0](https://github.com/GauthamCodes/coco-labs/releases/tag/v4.0.0) on 8 December with the demo and audit. The citation uses 7 December UTC, when the tagged build first went live. Feature work is frozen. [V4 results](V4_RESULTS.md)
- The first [4.0.0 container workflow](https://github.com/GauthamCodes/coco-labs/actions/runs/47900267414) reported `startup_failure` with zero jobs. A [fresh dispatch](https://github.com/GauthamCodes/coco-labs/actions/runs/47972579837) started a runner for the same tagged commit. Verify the public version tag and its source-SHA tag in GHCR before merging these records.
- Pending verification covers the physical phone run by Gautham, local real-container driving timings, and remote ROS 2 forwarding.
