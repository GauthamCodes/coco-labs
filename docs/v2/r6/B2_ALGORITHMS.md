# R6.B2 · More algorithms

Branch `v2/r6-b2` (on `v2/r6-b1`). Evidence class: MODEL.

## How they are built: in the API

Every new algorithm is an **algorithm file** in `coco_lab/coco_lab/algorithms/`, written through the same
`coco.algorithm.v1` API as a Studio user's file (`plan(costmap, start, goal, ctx)`,
`localise(odom, scan, map, ctx)`), under the same sandbox rules (stdlib allow-list, the deterministic `math` shim,
randomness only from `ctx.rng`). A spec names them like any built-in (`{"name": "rrt"}`); the run resolves the
shipped file, runs it through the API path, and records its code's sha256 in the spec and every run's chain. A spec
naming other code for that name is refused ("this build's code differs"). Lint and copyright treat them as
algorithm files, like the Studio templates (their bytes are named by hash; Theta* is kept exactly).

## The algorithms

| name | what | stated limits |
| --- | --- | --- |
| `theta_star` | Lazy Theta* (any-angle A*) — **Gautham Anil's leaderboard entry** (MIT), its code unchanged (a test pins it) | — |
| `rrt` | RRT (LaValle 1998), goal-biased, seeded | not optimal: the first branch that arrives |
| `rrt_star` | RRT* (Karaman and Frazzoli 2011): cheapest parent within a radius, rewiring, `refine` iterations after the first path | anytime: optimal only in the limit |
| `prm` | PRM (Kavraki et al. 1996): seeded samples, k-nearest connections within a radius, Dijkstra | single-query (the API keeps no memory across plans) |
| `hybrid_astar` | Hybrid-A* (Dolgov et al. 2008), a simple **Dubins-style** version: three forward arcs (left at the minimum radius, straight, right), a coarse (step, heading-bin) closed set | Dubins only (no reversing — not Reeds-Shepp), no analytic expansion, Euclidean heuristic; models a car's turning limit COCO does not have |
| `ekf_scanmatch` | EKF + scan matching: odometry predict; a correlative scan match (likelihood field) around the prediction as the measurement, the candidates' score-weighted spread as its covariance; a Kalman update | a **tracker**: needs a start pose; cannot localise globally or recover from a kidnap larger than its ±0.3 m / ±0.15 rad window |

Collision rule for the sampling planners and Hybrid-A*: a segment is clear when every cell of its supercover
(Theta*'s `crossed`) costs under `INSCRIBED_INFLATED_OBSTACLE` — a superset of the cells the runner's own check
samples, so a path they call clear is clear to the runner. (A first RRT sampled half-cells and the runner caught a
collision; a first Hybrid-A* returned only arc ends and the runner's straight chords cut a corner: both fixed by this
rule and by returning every arc sample.)

## Reference tests (`coco_lab/test/test_r6_planners.py`)

Every API built-in: deterministic (each run twice, the same chain) and found + clear on two Arena scenarios; Lazy
Theta* never longer than grid A*; RRT* never longer than RRT; the spec names the built-in and records its code,
mismatched code refused; Theta* is the entry's code unchanged; EKF + scan matching tracks within 0.5 m on a short
loc-track-30 run.

First look (MODEL, Arena, two scenarios): A* 36.49 / 38.30 m; Theta* 34.63 / 35.62; RRT 49.36 / 47.14; RRT* 34.90 /
36.58; PRM 35.32 / 38.58; Hybrid-A* 37.25 / 42.23 (it found no path on a third scenario, nose-in at a wall: no
room to turn forward-only). EKF + scan matching on loc-track-30 p001–p003: mean error 0.14–0.18 m vs the built-in
EKF's 0.10–0.13 m, one timeout. Examples, not rates: the COCO-Bench baselines are the rates.

## COCO-Bench baselines

Pending: to run when the laptop's CPUs are free (the MCL reference re-run holds them).
