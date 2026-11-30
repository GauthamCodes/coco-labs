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

## COCO-Bench baselines (MODEL)

`tools/r6/make_b2_baselines.py`: R3.2's baseline procedure unchanged (the same public scenarios, the same
reference held-out draw `leaderboard.held_out_seed(suite, 'reference-v1')`, built-ins at their defaults, tiers per
suite), only the new built-ins, into [docs/v2/r6/bench/](bench/) (spec, runs, CSV, summary, manifest and tiers per
suite and family). Laptop, 10 workers, from a frozen copy of `v2/r6-b2` at `2942f68` plus the worker fix below.
loc-global-20 is skipped: EKF + scan matching is a tracker.

A defect the first run found: every API built-in run ended `error: no algorithm file ... was given`. A multi-worker
CLI run's workers never received the built-ins' source (the in-process tests could not see it). Fixed (the pool now
sends it, as for an `--algorithm` file) with a test that runs two built-ins in two workers and matches the
in-process chains; the baselines were rerun from scratch.

**planning** (public · held-out; success, then median path_length_m; reference: R3's `astar` on the same scenarios)

| suite | astar | theta_star | rrt | rrt_star | prm | hybrid_astar |
| --- | --- | --- | --- | --- | --- | --- |
| arena-nav-50 | 50/50 · 17.65 ; 15/15 · 19.04 | 50/50 · 17.13 ; 15/15 · 18.41 | 50/50 · 24.09 ; 15/15 · 27.09 | 50/50 · 17.46 ; 15/15 · 19.66 | 50/50 · 17.31 ; 15/15 · 19.16 | 45/50 · 18.65 ; 14/15 · 20.14 |
| depot-clutter-50 | 50/50 · 21.78 ; 15/15 · 29.91 | 50/50 · 20.87 ; 15/15 · 29.13 | 47/50 · 31.84 ; 14/15 · 36.95 | 49/50 · 25.60 ; 15/15 · 31.85 | 44/50 · 23.68 ; 11/15 · 30.08 | 49/50 · 23.54 ; 14/15 · 32.75 |
| depot-long-50 | 50/50 · 44.33 ; 15/15 · 42.82 | 50/50 · 42.32 ; 15/15 · 40.43 | 46/50 · 54.65 ; 12/15 · 54.51 | 50/50 · 45.19 ; 14/15 · 44.51 | 22/50 · 46.04 ; 6/15 · 42.88 | 46/50 · 47.42 ; 15/15 · 45.71 |
| depot-narrow-30 | 30/30 · 38.44 ; 10/10 · 28.15 | 30/30 · 36.63 ; 10/10 · 27.15 | 28/30 · 51.84 ; 10/10 · 33.79 | 29/30 · 40.27 ; 10/10 · 29.09 | 16/30 · 37.57 ; 6/10 · 28.54 | 30/30 · 41.40 ; 9/10 · 31.98 |
| depot-nav-100 | 100/100 · 30.21 ; 20/20 · 30.43 | 100/100 · 28.86 ; 20/20 · 29.18 | 92/100 · 39.61 ; 19/20 · 36.65 | 99/100 · 32.60 ; 20/20 · 30.66 | 62/100 · 32.70 ; 14/20 · 31.48 | 92/100 · 32.31 ; 17/20 · 33.30 |

**localisation** (public · held-out; success, then median mean_err_xy_m; reference: R3's `ekf` on the same scenarios)

| suite | ekf | ekf_scanmatch |
| --- | --- | --- |
| arena-nav-50 | 47/50 · 0.10 ; 15/15 · 0.11 | 33/50 · 0.12 ; 10/15 · 0.11 |
| depot-nav-100 | 92/100 · 0.11 ; 20/20 · 0.12 | 86/100 · 0.13 ; 17/20 · 0.14 |
| loc-kidnap-20 | 0/20 · 22.99 ; 0/6 · 24.09 | 0/20 · 23.21 ; 0/6 · 23.12 |
| loc-track-30 | 28/30 · 0.11 ; 10/10 · 0.12 | 26/30 · 0.13 ; 8/10 · 0.13 |

Reading, without explaining anything away:

- **Lazy Theta\*** finds every path, and its median path is shorter than grid A\*'s on every suite (any-angle);
  it expands more cells than A\* (it is lazy about line of sight, not about expansions).
- **RRT\*** is close to A\* in length; **RRT** is 24–40 % longer and misses some (no path within its iterations).
- **PRM** fails often in the Depot (62/100 depot-nav-100, 22/50 depot-long-50, 16/30 depot-narrow-30): its fixed
  sample count does not cover the Depot's narrow passages. A negative result at the default parameters, kept.
- **Hybrid-A\*** (forward-only Dubins arcs) fails where it starts or ends nose-in at a wall (5/50 on arena-nav-50, 8/100
  depot-nav-100) and drives longer paths: COCO turns in place, a car cannot.
- **EKF + scan matching** is **worse** than the built-in EKF on every suite (arena-nav-50 33/50 vs 47/50; depot-nav-100
  86/100 vs 92/100; loc-track-30 26/30 vs 28/30) and, like it, never recovers a kidnap (0/20). An honest
  correlative scan matcher at this window and grid did not beat the EKF's beam model. Kept; not tuned to win.
- Not ranked on the leaderboard: these are baselines (as R3's are), not leaderboard entries.
