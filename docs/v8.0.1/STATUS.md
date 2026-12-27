# v8.0.1: prove that everything works as it says

The order, word for word: [PROMPT](PROMPT.md). Branch `v8/correctness` from main `73114fdb`. One PR. Nothing is merged or deployed until
Gautham writes "release".

A check counts here only if the right answer comes from somewhere else than the code that is checked. Each script in `checks/` can be run
again; what it printed is in `data/`.

## Wrong in what is published

Found by these checks. Stored results are not changed; what the page says about them is.

| Published | Said | Right | Evidence |
|---|---|---|---|
| Leaderboard, driving: how often the waypoint driver touched something | walls: 0 times on every board | COCO's body is inside a wall as it is drawn in 227 of its 370 stored drives, up to 4.2 cm deep (against the map's squares: 318, 5.8 cm). The model counts a wall only when COCO's middle is 11 cm from it. Regulated Pure Pursuit: in none | `data/walls.txt` |
| Leaderboard, driving: least room | measured to the middle of the nearest blocked square | about 3 cm less on average, up to 10 cm less | `data/walls.txt` |
| Research, "near forklifts": touches of DWA and Regulated Pure Pursuit | 20 and 8 | 13 and 6 with everybody's true shape. The model draws circles round a forklift that reach 25 cm beyond it. The answer stays: Regulated Pure Pursuit bumps into less | `data/forklifts.txt` |
| Inspect, the oval: "COCO is inside the oval 95 times in 100" | if the filter judges itself rightly | 100 with the particle filter, 71 with the Kalman filter, which is too sure of itself near corners | `data/filters.txt` |
| RRT* in the repository's records (`docs/v2/r6/bench`), and whenever a visitor runs it | RRT* | one step of the published method is missing: when a place becomes cheaper to reach, the places beyond it do not. With it, paths are 2% shorter on average and never longer | `data/rrt_star_passed_on.txt` |
| Learn, chapter 6 | "A bog" shows a floor with mud | it broke the whole chapter: "Something went wrong on this page". Repaired here, still so on the public site | `chapters_check.mjs` |
| Lazy Theta*: "cost … as the grid planners price each step" | the same price | the mean of both squares; the grid planners take the one that is entered. Waits for a yes: the sentence is in a file whose checksum 385 stored runs carry | `checks/planners.py` |

## Part 1: repaired

| Fault | What was wrong | Test that failed first |
|---|---|---|
| One algorithm spoils the map for all others | the map, scan, robot, `ctx`, start and goal were shared between calls and files. Now every call gets its own. In the ROS 2 package too, which even took a path through a wall when the file had emptied its map | `test_user_inputs.py`, `test_ros2_node_inputs.py`, `right_check.mjs` |
| Was a stored result touched by it? | No. None of COCO's six methods, starters, leaderboard entries or course files writes to its inputs (848 runs, 26,498 calls watched) | `data/inputs.txt` |
| Python's arithmetic | log10, log2, tanh, sinh, cosh, expm1, log1p, whole and half powers, `pow` with three numbers, `x[0] **= 2`, `super().__init__()`; the same bits in Python and in the browser (52,200 results) | `test_user_math.py`, `test_user_code.py`, `parity.mjs` |
| Squares counted twice | 94,908 under the picture, 47,454 in the table | `test_studio_glue.py` |
| Two words that mislead | the starter A* and COCO's break ties differently: one line says so. "Least room beside COCO's body" | `test_independent.py`, `right_check.mjs` |
| Build: broken numbers accepted | errors with their line for origins, scales, inertias, limits, mimic, colours; warnings for a mimic of nothing and an undefined material | `v801_urdf.test.ts` |
| Build: impossible inertias | the principal moments decide, as strictly as Gazebo does | `v801_urdf.test.ts`, `data/urdf_readers.txt` |
| Build: "Bigger wheels" and "Longer arm" | the wheel you see is the wheel that collides, up to 8.5 cm; the longer arm has a body, a mass and an inertia | `v801_urdf.test.ts` |
| Build: an old sentence stays | what is said belongs to the text it was said about | `right_check.mjs` |

## Part 2: checked against something independent

| Part | How | Cases | What came out |
|---|---|---|---|
| Lazy Theta*, RRT, RRT*, PRM, Hybrid-A* | every piece of every path cut with every square; a search of its own says whether there is a way; Hybrid-A*'s arcs followed from outside | 900 plans on 180 routes | no path cuts a wall, ends and lengths right, never a path where there is none. Hybrid-A* keeps its 0.5 m circle. RRT misses 10 ways, RRT* 2, PRM 52, Hybrid-A* 13: the page now says that they can |
| RRT* with more samples | the same draws, stopped after 1,000 to 16,000 | 36 pairs, 144 steps | 20% over the shortest, then 11, 5.5, 2.1, 1.2. In 7 steps the longer run was a little longer: see above |
| Costmap | Nav2's own costmap node on the same floors | 703,400 squares | 0 differ |
| Particle filter, Kalman filter | written again from the book | 50 drives, 4,021 updates | the same to 1e-12. The particle filter is a little too careful, the Kalman filter not honest: see above |
| Occupancy grid, SLAM, pose graph | by hand; SciPy's least squares; drives round a room | 2 by hand, 40 graphs, 21 drives | as by hand; the same to 2e-7; closing the loop: 0.73 m off become 0.19 (median) |
| Robots, laser, wheels, ramps | exact arcs, lines cut with squares, planes | 3,000 arcs, 57,600 beams, 4,000 places | right. A wall stops COCO's middle, not its body: see above |
| Fleet | every joint plan of 2 or 3 robots | 120 floors | CBS finds the best plan on all 116 that have one; no plan has two robots on one square; planning one after another misses 17, as the page says |
| Search for the rod | every order, every place | 80 problems | always the cheapest order; Bayes' rule to 2e-16 |
| Grasping | COCO's URDF joint by joint; every pair of angles; the drive up to the rod | 400 poses, 400 points, 300 places | right to 0.00002 mm; no answer missed; 250 of 250 picks inside the real stack's window, every refusal right |
| The seven questions of Research | SciPy and counting from the stored runs | 152 numbers, 1,650 cells of tables, 8 sets of routes | all right, except what the touches mean: see above |
| Chapters | each scene again with formulas; every slider and button moved in a browser | 14 chapters | 45 controls right after repairs. One broke the page: see below |

## Sentences and numbers on the site that changed

| Where | Before | Now |
|---|---|---|
| Test your own method, the scale under the picture | ends at 94,908 (944 on another route) | ends at the number in the table: 47,454 (472) |
| The same page, the starter A* beside COCO's | no word on why their squares differ | "Both A* find a path of the same cost. Among squares that promise an equally good one, COCO's takes the square nearer the goal first, and the starter the one nearer the start. So the starter can check more squares." |
| The same page, Compare, Results | "Closest it comes to something", "Nearest to a wall", "Tightest gap" | "Least room beside COCO's body" |
| Leaderboard | "Least room, m", "then more room" | "Least room, beside COCO's body, m", "then more room beside COCO" |
| Test your own method, Results, leaderboard, driving | "Times it touched something", "Touched something" | "Times something stopped it", "Stopped by something", and: "A wall stops COCO in this model only when COCO's middle is 11 cm away from it, so its body can be in the wall before that is counted. The least room is measured to the middle of the nearest blocked square: the true room can be up to 10 cm less." |
| Test your own method, a planner that can miss | "Found no path" | "Found no path, but it can miss one" (RRT, RRT*, PRM, Hybrid-A*) |
| Compare, two methods without a path | "There is no path" | "It found none, but it can miss one" |
| Results | – | "Where RRT … found no path there can still be one: it can miss a way." |
| RRT's picture | "It checked … squares", "RRT has no squares at all" | "points of its tree", "RRT does not search square by square" |
| ROS 2 against the browser | "COCO Lab has no Hybrid-A* of its own" | removed: it has one |
| Research, near forklifts | "DWA touched something 20 times and Regulated Pure Pursuit 8 times." | the same, and: "The browser model counts from circles around them, which reach up to 25 cm further than a forklift does. With everybody's true shape it is 13 and 6." |
| Build, longer arm | "The elbow is 5 cm further out." | the same, and "A plain plastic piece of 26 g fills the gap."; gone when another robot is loaded |
| Build, wheels | 4 to 9 cm | 5 to 8.5 cm: larger ones would touch each other |
| Build, another robot | COCO's heading | the robot's own name, "part by part" |
| Build, impossible inertia | nothing | "A simulator could not take this robot: see line N." |
| Chapter 1, the slider "Error in its wheel count" | 10% was really 4.1%, 1% was 1.3% | is what it says |
| Chapter 1, the two tracks on the floor | 30.5 cm apart | 27.4 cm, as far apart as the wheels: a track is as long as its side has rolled |
| Chapter 2, the best place for one scan | "No place in this room shows more than 80%" (the page itself could show 81%) | "Even the best place in this room shows only about 80%" |
| Chapter 6, the floors with mud | "A bog" replaced the whole chapter with "Something went wrong on this page" | works |
| Chapter 7, moves that DWA discards | "would touch something" | "come too close to something: less than 25 cm from COCO's middle" |
| Chapter 7, the weight on the line | up to 1.6 cm and 0.8 s off (coarse steps) | as the equation says |
| Chapter 9 | – | "The model counts it as touching when COCO comes closer than about 25 centimetres to a forklift." |
| Chapter 12, planning together | "The cheaper result is kept … the least driving for all of them together" | "The search goes on with the cheaper result, and comes back to the other if that turns out better. … no other plan needs fewer steps for all of them together, waiting included." |

## Not checked

