# R6.B3 · Multi-robot (MODEL only)

Branch `v2/r6-b3` (on `v2/r6-b2`). Evidence class: **MODEL**. There is no ROS, Gazebo or LIVE
multi-robot: that is future work.

## What was built

| piece | where | what |
| --- | --- | --- |
| MAPF | `coco_lab/coco_lab/mapf.py` | a 0.6 m 4-connected **roadmap** over the inflated costmap; vertex and swap conflicts; agents rest at their goals. **Independent A\*** (no coordination: the baseline), **prioritised planning** (space-time A\* around earlier agents' reservations; Silver 2005), **CBS** (Sharon et al. 2015; optimal sum of costs within a node budget, else `budget`) |
| fleet | `coco_lab/coco_lab/fleet.py` | 2–4 robots, each its own Arena (the same kinematic model as one COCO). The others are **moving discs** in each robot's scan and solid to it (the Arena's M2.5 rule: it cannot drive into one). The plan is executed **by its order** (after Hönig et al. 2019): a robot enters a cell only once every robot planned there earlier has left it, and is 2r + 0.04 m clear of its centre. **Deadlock** (a wait cycle) and **stall** (60 s without progress) are reported, not hidden |
| frames | `fleet.frames(n)` | `map` → `robot_<n>/odom` → `robot_<n>/base_link` → `robot_<n>/laser` (ROS's multi-robot namespacing) |
| family | `coco_lab.experiments` | `multirobot`: algorithms `independent`, `prioritised`, `cbs`; scenarios `suite`, `sampled` or `inline` fleets; metrics are makespan and sum of arrival times (driven, s), makespan and sum of costs (plan, steps), plan conflicts, robot–robot contacts, robots deadlocked, distance, expansions and CBS nodes. Algorithm files and fidelity knobs are refused for this family (stated) |
| suite | `benchmarks/multi-depot-30.v1.json` | 30 fleets of 2/3/4 robots in turn, in the Depot hall, aisles and loading dock. A third are **aisle** crossings (the robots start at alternate ends of one rack aisle and must pass head-on), a third **swaps** (each goal beside another's start), a third random. Tiered by robots, independent conflicts and static sum of costs; 9 held out. The office (0.9 m doors: no 0.6 m cell centre fits one) and the mezzanine are out, stated |
| Workbench | `lab_web/src/workbench` | the family in the builder (default: three planners on three sampled fleets), results and scatter (sum of costs against makespan); a row's link opens **its very run** in the Fleet view |
| Fleet view | `?view=fleet` | **Compare**: two planners on one scenario, replayed side by side, each pane the experiment's own run. **Free Drive**: you teleop robot_1 while the others follow CBS's plan for them on AUTO; they were planned without you and stop when you block them. TF frames are drawn and listed per robot, namespaced |
| Learn | Course, "Note: many robots, one plan" | why independent plans deadlock; prioritised against CBS; the order-keeping execution; namespaced frames |

The single-robot 3D SIM view is unchanged: the fleet's frames are drawn in the Fleet view's top-down TF display,
not in the 3D SIM.

## Reference tests (`coco_lab/test/test_r6_multirobot.py`)

- A corridor swap with one alcove: the independent plans conflict; prioritised and CBS do not. CBS's sum of costs
  is the **exact optimum, 19**: checked against an independent brute-force Dijkstra over the joint two-agent state
  space, not a hand figure (my first hand figure, 18, was wrong).
- On 20 random two-agent instances, CBS's sum of costs equals that exact optimum.
- On 30 random 2–4-agent instances, CBS is never worse than prioritised, both are conflict-free, CBS is
  deterministic, and CBS never says `no_solution` when prioritised found one.
- Paths follow the roadmap; a swap with no room ends in `no_solution`/`budget`.
- Fleet (MODEL): two COCOs swapping ends of a rack aisle. The independent plans deadlock (both robots); CBS's plan
  drives to completion with 0 contacts; the same chain twice.
- Frames are namespaced; the family refuses algorithm files, fidelity knobs and fleets of one.

## A defect found and fixed before anything was committed

The first executor counted a move done when the robot was within 0.2 m of the next cell centre, on 0.5 m cells.
Two 0.22 m robots then touched (prioritised and CBS both **stalled** with contacts on the 4-robot aisle crossing).
Fixed by 0.6 m cells and by also requiring the leaving robot to be 2r + 0.04 m clear of the cell centre. After the
fix: 0 contacts. The first suite draw was also replaced before freezing: only 3 of its 30 scenarios made the
independent plans conflict, which would not tell the planners apart.

## First look (MODEL; examples, not rates: the baselines are the rates)

multi-depot-30 m003 and m021 (4 robots, head-on aisle crossings; plan conflicts 3 each for independent):

| planner | m003 | m021 |
| --- | --- | --- |
| independent | deadlock, 4 robots | deadlock, 4 robots |
| prioritised | makespan 65.7 s, sum of times 250.2 s, sum of costs 122 | 69.6 s, 259.1 s, 124 |
| CBS | makespan 65.8 s, sum of times 239.9 s, sum of costs 118 | 68.6 s, 253.7 s, 122 |

CBS minimises the sum of costs, not the makespan: on m003 prioritised's makespan is 0.1 s shorter. Kept.

## Speed (laptop, CPython, 10 other workers busy)

About 25–37 ms per robot per tick, mostly the LiDAR scan (~18 ms) and the v3 state hash (~17 ms); planning is
milliseconds. The browser rate is measured in the e2e (below), not estimated.

## COCO-Bench baselines (MODEL) — [bench/multi-depot-30/multirobot/](bench/multi-depot-30/multirobot/)

`tools/r6/make_b3_baselines.py` (R3.2's procedure: the three planners at their defaults, the 30 public scenarios
and the 9 of the reference held-out draw; laptop, 10 workers, from a frozen copy of `v2/r6-b3`). Medians are over
each planner's **successful** runs, so independent's (only the scenarios it finishes) are not comparable with the
others'.

| part | planner | success | outcomes | median makespan (s) | median sum of times (s) | median sum of costs (steps) | plan conflicts | contacts | robots deadlocked |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| public | independent | 23/30 | 7 deadlocks | 79.8 | 183.0 | 92 | 14 | 0 | 22 |
| public | prioritised | 30/30 | | 67.65 | 208.75 | 103 | 0 | **1** | 0 |
| public | CBS | 30/30 | | 67.2 | 208.75 | 103 | 0 | 0 | 0 |
| held-out | independent | 6/9 | 3 deadlocks | 79.6 | 158.85 | 78.5 | 5 | 0 | 8 |
| held-out | prioritised | 9/9 | | 65.7 | 200.5 | 99 | 0 | 0 | 0 |
| held-out | CBS | 9/9 | | 65.7 | 200.5 | 99 | 0 | 0 | 0 |

Reading:

- **Coordination matters only where plans meet.** Independent planning deadlocks in 7 of 30 public scenarios (22
  robots stuck) and 3 of 9 held-out: exactly the scenarios whose plans conflict. Where they do not, it finishes and
  is as good as anything.
- **Prioritised and CBS tie on this suite**, in success and in the medians. CBS's sum of costs is optimal; on these
  fleets prioritised in index order is usually already optimal or within a step. It is not a suite that separates
  them; the 4-robot aisle crossings are where they differ (m003: CBS 118 against 122 steps).
- **One contact (prioritised, public m023, 3 robots):** diagnosed, not hidden. At tick 182 robot_2, driving a
  dispatched chain past a cell beside robot_1, was blocked by robot_1 at 0.448 m centre to centre (two radii:
  0.44 m). The execution rule keeps the plan's order *for a cell*; it does not keep room between robots in
  *neighbouring* cells when both stray from their lines (0.6 m cells leave 0.16 m). The model's rigid-body rule
  stopped robot_2 (no overlap); it went on and the fleet finished. A stated limitation of this execution, kept;
  the suite was not retuned after seeing it.

## Browser e2e (`lab_web/tools/r6/fleet_e2e.mjs`) — [data/b3/fleet_e2e/](data/b3/fleet_e2e/)

Chromium and Firefox **PASS** (laptop; the B2 baselines on 10 workers at the same time): Compare's two panes (m003:
independent `deadlock` 6e1532831e32, CBS `succeeded` 725e85f637ad) and a linked Workbench run (m003 prioritised,
575da225923f) equal CPython's records exactly; Free Drive moved robot_1 1.35 m (Chromium) / 0.75 m (Firefox) at
0.65× / 0.40× real time with 4 robots; the namespaced frames listed; no horizontal overflow on the emulated
Nothing Phone (1) either way (viewport emulation, not the phone). Screenshots for Gautham: `*_compare_desktop.png`,
`*_free_desktop.png`, `*_compare_phone_portrait.png`, `*_compare_phone_landscape.png`.

On the merged B3 build (main + B3, CPU otherwise idle): Chromium PASS again, chains unchanged. That run showed
Free Drive running at 2.01× real time (it stepped as fast as it could); it is now **paced to real time** and the
re-run shows 1.00× with robot_1 moving 2.0 m in a 4 s key hold (COCO's 0.5 m/s teleop limit)
([chromium_merged_paced.json](data/b3/fleet_e2e/chromium_merged_paced.json)).
