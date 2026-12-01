# Résumé bullets (draft for COCO Lab v3; numbers only from committed evidence)

Author line: Gautham (no affiliation). The evidence for each bullet is in the comment block under it (open the
raw file); none of it goes on the résumé.

- Built **COCO Lab**, an open-source browser robotics lab (v3.0.0; deployed from CI with a live smoke test). It
  runs a deterministic Python model of a ROS 2 differential-drive robot in Pyodide; per-tick state hashes are
  identical across 4 engines (Chromium, Firefox, WebKit, Pyodide/Node; 0 mismatched ticks).
<!-- evidence: docs/v2/r2/data/r29/determinism_v2.json; docs/v3/data/a_smoke/smoke.json (live smoke) -->

- Designed **COCO-Bench v1**: 12 frozen navigation benchmark suites (450 scenarios) for planning, control,
  localisation and a fetch task, with difficulty tiers, generated datasheets, and held-out scenarios drawn from
  a secret the submitted code never sees.
<!-- evidence: coco_lab/coco_lab/benchmarks/*.v1.json; docs/bench/v1/; docs/v2/adr/0014-held-out-secret-salt.md;
     docs/v2/r3/data/heldout/README.md -->

- Built a ROS 2-shaped **algorithm API** and an in-browser **sandboxed runner**: 19/19 hostile files were contained,
  and 68/68 escape probes were blocked in each of 3 browsers. Also built a **CI-verified leaderboard** (a
  no-network container), which labels sample-verified entries and runs a weekly full re-verify sharded under the
  CI matrix limits.
<!-- evidence: docs/v2/r2/data/r29/escape_*.json; .github/workflows/leaderboard-reverify.yml;
     tools/r2/reverify_plan.py; docs/v3/V3_STATUS.md (Actions cost finding) -->

- Exported user algorithms unchanged as **ROS 2 nodes** and validated them in **Gazebo + Nav2** (Jazzy). The A*
  starter planned 60/60 requests and a pure-pursuit controller completed 40/40 legs. Packaged the stack as a
  2.68 GB Docker image (894 MB download) that the website drives live through a safety arbiter.
<!-- evidence: docs/v2/r2/data/r27/summary.json; docs/v2/r6/data/a_image_run_46113778162/size.json;
     docs/v2/r5/R5_RESULTS.md; docs/v3/data/a2_fixes/ (LIVE 0.89 m, succeeded) -->

- Diagnosed a **model-vs-ROS 2 gap**: an any-angle planner that wins in the model reached 0/5 goals under Nav2's
  controller. Costmap logging showed 29–77 % of its received paths entering inscribed cost, against ≤ 10 % for
  the planners that succeeded. It also showed that stock Nav2's 42/60 vs 60/60 was a start/goal snapping
  convention (snapped: 60/60).
<!-- evidence: docs/v2/r3/data/a1/README.md; docs/v2/r3/data/a1/snap_summary.json; docs/v2/r2/data/r27/summary.json -->

- Wrote a free **10-module robotics course** (20 lessons, each claim linked to evidence), and a workshop paper
  whose every number is generated from committed data and checked in CI.
<!-- evidence: docs/v2/r4/R4_STATUS.md (20 lessons, 66 claims, 0 evidence problems); docs/paper/ -->

- Ran an **independent usability audit** before release (4 personas, desktop and emulated phone). It found 30
  defects; I fixed every P0 and P1 and cut the title-critical JavaScript by 28.7 kB.
<!-- evidence: docs/v3/AUDIT.md; docs/v3/V3_STATUS.md; docs/v3/data/b_perf/README.md (311,452 -> 282,716 B) -->
