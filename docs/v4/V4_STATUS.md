# V4 · Purpose-driven navigation

Started on the Acer Nitro laptop, 2026-12-03 IST. Base `5fd54a1` (after v3.0.0).
Worktree `~/coco_labs_ws/worktrees/v4`, branch `v4/purpose`. Owner authority and rollback procedure are in README §9, AGENTS.md and docs/STATUS.md.

## V4.1 · deployed

Existing pieces inspected before implementation: TitleScreen, Welcome and the shared same-document router, the Free Drive route, the A* against Dijkstra lesson, the experiment builder and statistics, Algorithm Studio, Live Stack, and the About guide. Use those destinations. The title should offer four intents on first paint, with a visible path on arrival and access to the full directory. V3 comparison endpoints and timings are in [audit 2](../v3/AUDIT2.md#time-per-persona).

Laptop preflight: charger online, lid open, gh logged in as GauthamCodes. No running Docker containers, FR3, Isaac or Gazebo processes detected. After worktree creation 12,091,432,960 bytes free.

## Outstanding

V4.1 and V4.2 passed live smoke. V4.3 is in a draft pull request. The games, external ROS 2 connections, independent audit and release are pending. Reconcile the P2 IDs against V3_STATUS §A3 during V4.4.

## V4.1 verification in progress

[PR #60](https://github.com/GauthamCodes/coco-labs/pull/60) is open. Local package suites passed 12/12, including 1,510 coco_lab tests. Build-tool tests passed 330/330 and web tests passed 704/704. The catalog and arena builds replayed the recorded runs. Production build and distribution checks passed. The real phone is absent from ADB.

The first research preview returned `162261362f8f434e`. The V3 audit reported `637199ac68f3e433`. The title in an experiment spec contributes to its ID, and the ID is hashed into each run chain. The guided preview initially wrote its display heading into the spec title. The guided page now renders that heading separately and uses the V3 default title in the spec. Verify the same A* and Dijkstra spec in the live baseline and current preview before merging. The model archive and Depot world JSON in live V3 and preview V4 were independently downloaded and have matching SHA-256 values, respectively `acaf2d7949d49fed5e43a441aca9b471d989bb6cc1b946b6055f1645ced99066` and `11b39c5aa9e5c1530d50babd582a8d08e0858e8605ebb9fe82fa80504b9c7e04`.

### Candidate evidence

The fixed candidate `27c5453` reproduced V3's `637199ac68f3e433` digest at desktop and in both emulated phone orientations. The browser forms produced [identical experiment specs](data/spec-equality.json). The [live V3 runs](data/paths-v3/) and [local V4 runs](data/paths-candidate/) were fresh Chromium 156 contexts on AC, balanced, with the laptop's GPU. The phone sizes are emulated. Timings include different hosting conditions and overlapping workloads. Each cell shows actions and seconds, before → after.

| First goal | Desktop | Emulated landscape | Emulated portrait |
| --- | --- | --- | --- |
| Free Drive HUD visible | 4 → 2, 9.49 → 3.87 s | 4 → 2, 13.73 → 4.58 s | 4 → 2, 7.19 → 3.70 s |
| First lesson prediction graded | 4 → 2, 1.65 → 0.58 s | 4 → 2, 2.19 → 0.60 s | 4 → 2, 1.86 → 0.61 s |
| A* and Dijkstra, 200 runs with the V3 digest | 5 → 2, 126.03 → 67.02 s | 5 → 2, 145.94 → 108.47 s | 5 → 2, 106.89 → 95.86 s |
| Studio starter ROS 2 package downloaded | 4 → 2, 13.05 → 2.96 s | 4 → 2, 9.53 → 3.76 s | 4 → 2, 6.30 → 3.26 s |

These are first goals for V4.1. The full audit goals in V4.7 include controlled movement, the rest of the lesson, experiment export/reproduction and a working LIVE connection. Raw records and screenshots are in `docs/v4/data`. The CI gate passed on [PR #60](https://github.com/GauthamCodes/coco-labs/pull/60).

V4.2 preparation is in the separate local `v4/answers` worktree. Existing parts reused: the benchmark and runner, native statistics, SuccessBars and BoxPlot, export download and reproducible links, and per-run Compare replay. The V4.2 PR follows V4.1's deploy and live smoke.

### Merge and deployment

[PR #60](https://github.com/GauthamCodes/coco-labs/pull/60) merged as `bb293114` after the [Lab checks for `27c5453`](https://github.com/GauthamCodes/coco-labs/actions/runs/46964646753), ROS CI and Paper checks passed. Lab includes Chromium, Firefox and WebKit determinism and the native/Pyodide parity checks. The [manual Pages deploy](https://github.com/GauthamCodes/coco-labs/actions/runs/47013429923) completed. [Live smoke](data/smoke-live/smoke.json) passed 9/9, including the update notice on the About tab opened before deployment. The [preview smoke](data/smoke-preview/smoke.json) passed 8/8.

A one-minute desktop Play run on AC and the RTX 4050 drew a median 59.73 fps, with no context loss or page errors. The machine also ran experiment checks during that measurement. [Raw Play measurements](data/play-fps/v4-preview-desktop.json).

V4.2's [separate branch](https://github.com/GauthamCodes/coco-labs/tree/v4/answers) has full computed records for eight question templates. Narrow-aisle and fleet results reproduced the native digests and finding text in Chromium, with a Markdown export for each.

## V4.2 · deployed

[PR #61](https://github.com/GauthamCodes/coco-labs/pull/61) merged as `1ce30ada` after all PR checks passed.
The first Pages attempt timed out in the browser job after a slow dependency installation.
Pages continued to serve V4.1 until [attempt 2](https://github.com/GauthamCodes/coco-labs/actions/runs/47128112210/attempts/2) completed.
[Live smoke](data/answers-live/smoke.json) passed 9/9, including the update notice on the tab opened before deployment.

## V4.3 · diagnosis

[Draft PR #62](https://github.com/GauthamCodes/coco-labs/pull/62) adds chain-verified diagnoses for six causes.
The first full CI run passed its browser checks and found a direct `math` import in the native determinism guard.
Diagnosis now uses the same numeric facade as the rest of the model. The PR requires green checks before merge.
[Local diagnosis evidence](data/diagnosis-preview/README.md).
