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

## Pending

- COCO-Bench baselines on multi-depot-30 (public + held-out), after the B2 baselines free the CPUs.
- The browser e2e (`lab_web/tools/r6/fleet_e2e.mjs`): Compare's chains = CPython's; a linked run; Free Drive;
  screenshots. Results: below when run.
