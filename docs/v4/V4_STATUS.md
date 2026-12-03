# V4 · Purpose-driven navigation

Started on the Acer Nitro laptop, 2026-12-03 IST. Base `5fd54a1` (after v3.0.0).
Worktree `~/coco_labs_ws/worktrees/v4`, branch `v4/purpose`. Owner authority and rollback procedure are in README §9, AGENTS.md and docs/STATUS.md.

## V4.1 · in progress

Existing pieces inspected before implementation: TitleScreen, Welcome and the shared same-document router, the Free Drive route, the A* against Dijkstra lesson, the experiment builder and statistics, Algorithm Studio, Live Stack, and the About guide. Use those destinations. The title should offer four intents on first paint, with a visible path on arrival and access to the full directory. V3 comparison endpoints and timings are in [audit 2](../v3/AUDIT2.md#time-per-persona).

Laptop preflight: charger online, lid open, gh logged in as GauthamCodes. No running Docker containers, FR3, Isaac or Gazebo processes detected. After worktree creation 12,091,432,960 bytes free.

## Outstanding

V4.1 validation, PR, merge, deployment and live smoke pending. V4.2–V4.7 pending in order. No V4 claims for timing, diagnosis coverage, games, ROS topics/frames, independent audit, release, determinism, parity or fps yet. Reconcile the P2 IDs against V3_STATUS §A3 during V4.4.

## V4.1 verification in progress

[PR #60](https://github.com/GauthamCodes/coco-labs/pull/60) is open. Local package suites passed 12/12, including 1,510 coco_lab tests. Build-tool tests passed 330/330 and web tests passed 704/704. The catalog and arena builds replayed the recorded runs. Production build and distribution checks passed. The real phone is absent from ADB.

The first research preview returned `162261362f8f434e`. The V3 audit reported `637199ac68f3e433`. The title in an experiment spec contributes to its ID, and the ID is hashed into each run chain. The guided preview initially wrote its display heading into the spec title. The guided page now renders that heading separately and uses the V3 default title in the spec. Verify the same A* and Dijkstra spec in the live baseline and current preview before merging. The model archive and Depot world JSON in live V3 and preview V4 were independently downloaded and have matching SHA-256 values, respectively `acaf2d7949d49fed5e43a441aca9b471d989bb6cc1b946b6055f1645ced99066` and `11b39c5aa9e5c1530d50babd582a8d08e0858e8605ebb9fe82fa80504b9c7e04`.
