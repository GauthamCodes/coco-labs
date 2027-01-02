# v8.0.1: prove that everything works as it says

The order, word for word: [PROMPT](PROMPT.md). Branch `v8/correctness` from main `73114fdb`. One PR. Nothing is merged or deployed until
Gautham writes "release".

A check counts here only if the right answer comes from somewhere else than the code that is checked. The scripts in `checks/` can be run
again. `data/` holds what came out, for most of them as a summary of their rows. Those about ROS 2 read recorded sessions of `~/coco_lab_runs`,
which are not in the repository.

## Wrong in what is published

Found by these checks. Stored results are not changed; what the page says about them is.

| Published | Said | Right | Evidence |
|---|---|---|---|
| **The browser model beside ROS 2**: Real ROS 2, the comparison page, five answers of Research, chapter 7, two writing pages, the changelog of v8.0.0, and Theta* under More on the Leaderboard (sweep fix B2) | they agree on 77 of 80 planned routes and in 25 to 39 of 70 drives; A* found a path for "60 of 60 goals" | 35 of the 155 routes begin or end on the Depot's raised floor. ROS 2 steers by a flat map that does not have it, so it could not do them. On the others both find a path on **62 of 62**; COCO arrives on **50 to 54 of 54** drives in ROS 2 and on 21 to 38 in the browser; with AMCL on **15 of 15**, with the browser's filter on 11 | `data/ros2_ends.txt` |
| Leaderboard, driving: how often the waypoint driver touched something | walls: 0 times on every board | COCO's body is inside a wall as it is drawn in 227 of its 370 stored drives, up to 4.2 cm deep (against the map's squares: 318, 5.8 cm). The model counts a wall only when COCO's middle is 11 cm from it. Regulated Pure Pursuit: in none | `data/walls.txt` |
| Leaderboard, driving: least room | measured to the middle of the nearest blocked square | about 3 cm less on average, up to 10 cm less | `data/walls.txt` |
| Research, "near forklifts": touches of DWA and Regulated Pure Pursuit | 20 and 8 | 13 and 6 with everybody's true shape. The model draws circles round a forklift that reach 25 cm beyond it. The answer stays: Regulated Pure Pursuit bumps into less | `data/forklifts.txt` |
| Inspect, the oval: "COCO is inside the oval 95 times in 100" | if the filter judges itself rightly | 100 with the particle filter, 71 with the Kalman filter, which is too sure of itself near corners | `data/filters.txt` |
| RRT* in the repository's records (`docs/v2/r6/bench`), and whenever a visitor runs it | RRT* | one step of the published method is missing: when a place becomes cheaper to reach, the places beyond it do not. With it, paths are 2.3% shorter on average: on the 280 stored routes shorter on 261, longer on 3 (by up to 9%), the same on 13, and no path more or less | `data/rrt_star_passed_on.txt` |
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
| Lazy Theta*, RRT, RRT*, PRM, Hybrid-A* | every piece of every path cut with every square; a search of its own says whether there is a way; Hybrid-A*'s arcs followed from outside | 900 plans on 180 routes | right: no path cuts a wall, ends and lengths right. On 24 more maps with the goal walled in, none of the five found a way. Hybrid-A* keeps its 0.5 m circle. RRT misses 10 ways, RRT* 2, PRM 52, Hybrid-A* 13: the page now says that they can |
| RRT* with more samples | the same draws, stopped after 1,000 to 16,000 | 36 pairs, 144 steps | better: 20% over the shortest, then 11, 5.5, 2.1, 1.2. In 7 steps the longer run was a little longer: see above |
| Costmap | Nav2's formula, and Nav2's own costmap node on the same floors | 703,400 squares | right: 0 differ from the formula, and the same squares are blocked. Nav2's node measures from a figure of 16 corners, 0.2549 m for COCO's 0.25, so with COCO's settings the squares on the slope beside a wall cost up to 12 of 252 less here than there. Given that radius, 0 differ |
| Pure pursuit, Regulated Pure Pursuit, DWA, MPPI | every step worked out again from the papers and Nav2's documentation; exact circles and lines; the limits in every tick | 50 drives: 106,029 arcs, 4,141 and 1,135 commands, 9,080 samples | right: 0 differ, on a circle and a line to 1e-14, no limit ever passed |
| Particle filter, Kalman filter | written again from the book, on the same data | 50 drives, 4,021 updates | the calculation right, to 1e-12. Their uncertainty is not: see above |
| Occupancy grid, SLAM, pose graph | by hand; SciPy's least squares; drives round a room | 2 by hand, 40 graphs, 21 drives | right: as by hand; the same to 2e-7; closing the loop: 0.73 m off become 0.19 (median) |
| Robots, laser, wheels, ramps | exact arcs, lines cut with squares, planes | 3,000 arcs, 57,600 beams, 4,000 places | right. A wall stops COCO's middle, not its body: see above |
| Fleet | every joint plan of 2 or 3 robots; the stored rounds once more, tick by tick | 120 floors, 60 rounds | right: CBS finds the best plan on all 116 that have one; planning one after another misses 17, as the page says; no two bodies ever overlap |
| Search for the rod | every order, every place | 80 problems | right: always the cheapest order; Bayes' rule to 2e-16 |
| Grasping | COCO's URDF joint by joint; every pair of angles; the drive up to the rod | 400 poses, 400 points, 300 places | right to 0.00002 mm; no answer missed; 250 of 250 picks inside the real stack's window, every refusal right |
| The seven questions of Research | SciPy and counting from the stored runs | 152 numbers, 1,650 cells of tables, 8 sets of routes | right, except what the touches mean and what was compared with ROS 2: see above |
| "Test it on all 50 routes" | the page in three browsers, twice, in another order, and one route at a time, against Python here | 900 runs | right: 0 differ |
| Starters and the ten Python pages | each of the 19 files as it is delivered; right answers written another way, plausible wrong ones, each with other hidden trips every time | 100 runs and 10 gradings; 312 and 108 gradings | right: every file runs, the same twice, and does what its first lines say: the A* files find the cheapest or the shortest path, greedy checks fewer squares and pays more (`data/starters.txt`). After two repairs 0 answers judged wrongly |
| ROS 2 package from the page | fetched from the page, built with colcon, run in COCO's stack in Gazebo | 20 routes, 5 drives, one round | right after three repairs: the planner finds the 14 routes that the map has, as the page and Nav2 do, and refuses the other 6 as Nav2 does; the controller reaches all 3 goals that exist there (on one of them the page itself had got stuck after 0.12 m), the localiser both, off by 4 and 20 cm. Tried again after the last repairs, because the real stack finds what a stand-in in our tests does not |
| Build with other robots | twelve public robots; links and joints from the file, every part's place multiplied out here; `check_urdf`, `gz sdf` | 12 robots, 12 settings of all joints each, as a file and as a ZIP | right after repairs, 12 of 12: every part where the file puts it (to 1e-15 m), joints stop at their ends (`data/robots.txt`) |
| Edited COCO | loaded in Gazebo with its own controllers, watched, driven, the arm raised | 6 variants | right: nothing moves by itself (0.0 mm in 14 s), all drive and hold the arm |
| Chapters | each scene again with formulas; every slider and button moved in a browser | 14 chapters | right after repairs: chapters 1, 2, 6, 7, 9 and 12 changed |
| The time limit of "Test your own method" (found by accident) | COCO's own starter controller on a computer made slow: one core, shared with three busy loops | the build before, and now | repaired: before it was stopped after 44 s, "a call to your algorithm ran longer than 5 s", and no call had begun. Now it drives on. Endless loops are still stopped, also one that hides in what a file gives back (`escape_check.mjs`, `right_check.mjs`) |
| Four students and eight reviewers without history | an hour or 40 minutes each on "Test your own method" and on Build; the reviewers read the change, in two rounds | 81 Python files, 288 robot files of the students' own | 143 findings, 138 of them right and repaired, some found by two: [STUDENTS](STUDENTS.md) |

**The look and the speed of V10 stayed.** `look.mjs` has no finding on 190 pages upright, 190 sideways and 187 on a desk. Measured one after the other on 28 December, 19:41
to 19:50, on mains, five times each, the middle value ([v8.0.0](data/times_v8.0.0.json), [now](data/times_v8.0.1.json)): Home's first scene 0.55 and 0.55 s, from the press on Home until COCO
moves 0.25 and 0.25 s, by a direct link 8.0 and 8.1 s, on a second visit 3.7 and 3.7 s.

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
| Build, longer arm | "The elbow is 5 cm further out." | the same, and "A plain plastic piece of 26 g fills the gap." (what it weighs is worked out from the file); gone when another robot is loaded |
| Build, wheels | 4 to 9 cm | 5 to 8.5 cm: larger ones would touch each other |
| Build, another robot | COCO's heading | the robot's own name, "part by part" |
| Build, impossible inertia | nothing | "A simulator could not take this robot: see line N." |
| Chapter 1, the slider "Error in its wheel count" | 10% was really 4.1%, 1% was 1.3% | is what it says |
| Chapter 1, the two tracks on the floor | 30.5 cm apart | 27.4 cm, as far apart as the wheels: a track is as long as its side has rolled |
| Chapter 2, the best place for one scan | "No place in this room shows more than 80%" (the page itself could show 81%) | "Even the best place in this room shows only about 80%" |
| Chapter 6, the floors with mud | "A bog" replaced the whole chapter with "Something went wrong on this page" | works |
| Chapter 7, moves that DWA discards | "would touch something" | "come too close to something: less than about 25 cm from COCO's middle" (25 cm since the third look; the inscribed radius is 0.255 m) |
| Chapter 7, the PID sliders | "Brake more", "Push less", whatever was added up; "Push harder, or brake less", also with the slider at its end | first "Add up less", and always one thing that can be done |
| Chapter 7, the weight on the line | up to 1.6 cm and 0.8 s off (coarse steps) | as the equation says |
| Chapter 9 | "If only one of them gives way, neither gets through", at the crossing too, where COCO gets through | there: "The forklift looks only ahead, and COCO comes from the side. So it does not stop, and they touch." |
| Chapter 9 | – | "The model draws circles round a forklift, so it can count as touching when COCO is still up to about 25 centimetres away." |
| Chapter 9, at the crossing, on the right | "the forklift stops when COCO is in front of it. COCO stops too, looks for a way round the forklift, and takes it" | "On the right COCO stops, lets the forklift pass, and drives on." |
| Chapter 12, planning together | "The cheaper result is kept … the least driving for all of them together" | "The search goes on with the cheaper result, and comes back to the other if that turns out better. … no other plan needs fewer steps for all of them together, waiting included." |
| Real ROS 2, how close the browser model is | "The two agree on nearly every planned route (77 of 80), but often not on the drive itself (25 to 39 of 70 …)" | "They plan alike: the same program found a path in both on all 62 routes. They drive differently: of 54 drives, COCO finished 50 to 54 in ROS 2 and only 21 to 38 in the browser …" |
| The browser model against ROS 2 | "came to the same result on 77 of 80 routes", "agreed … in only 25 to 39 of 70 drives", "They agreed in 12 of 20 drives" | "on all 62 routes", "In ROS 2 COCO arrived on 50 to 54 of 54 drives … in the browser model only on 21 to 38", "ROS 2 … 15 of 15 drives, the browser model on 11", and why 35 are not counted |
| Research, "The same routes in ROS 2" under five answers | 20 or 30 routes, "On 3 of them the goal was blocked on Nav2's own map", "the two arrived equally often" | 17, 18, 15, 22 and 15 routes; "there both brought COCO to every one of these goals", and that ROS 2 did each three times and two of three count; how many more begin or end on the raised floor |
| Chapter 7, and two pages on which one writes code | "ended the same way in only 25 of 70 …", "60 of 60 goals", "4 of the 5", "the same 15. The other five went wrong with either" | "arrived 21 times in the browser and 54 times in Gazebo …", and that two of three tries count there; of 20 routes the six that ROS 2's map leaves out, "on the other 14 it found a path", three driven and three reached; of 20 drives "on the other 15" |
| The page on which one writes a planner of one's own, about the first entry on the leaderboard | "In Gazebo, COCO followed none of the five we tried to the end: many of them led right past something, and that is probably why." | "In Gazebo we let COCO drive five routes with it, and it finished none. Two of those routes begin or end on a floor that ROS 2's map leaves out …" |
| Test your own method, "The same file in ROS 2" | A*: 20 of 20 and 60 of 60 paths, 4 of 5 drives, Nav2's own planner 3 of 5 | 14 of 14 and 42 of 42, 3 of 3 and 3 of 3 |
| Inspect, the oval | "If the filter judges itself rightly, COCO is inside the oval 95 times in 100." | the same, and "On 50 drives we tried, it was 100 with the particle filter, and only 71 with the Kalman filter: that one is too sure of itself." |
| Test your own method, a refused answer | "Cause unknown" | the reason itself, at the top: "path[0] is tuple, not a Pose2D." |
| The same, no path, no cost | "Found no path", "–" | and why: "plan() gave back None … look for a missing return", "The path has no cost: …" |
| The same, a smoothed path | its length and cost side by side, without a word | "The length is that of the path itself. The cost is that of the squares it goes through, … m from middle to middle." |
| The same, a filter that drives COCO | – | "Least room beside COCO's body", and what it means |
| The same, without a connection | nothing; the page stayed locked | "Python did not start. Look at your connection and try again" |
| The same, the big test | a table under other routes or another file, as if it were theirs | "This is about the routes of …", "This is about your file as it was before you changed it" |
| Build, a file that ROS or Gazebo reads otherwise or refuses | nothing, or a programmer's message | some forty sentences, each with its line: [STUDENTS](STUDENTS.md). One colour name with two colours is drawn in the one that ROS and Gazebo use |
| Build, a part without a shape | "A point without a body: a place to measure from", above "Mass 10 g" | "It has a mass and no shape: there is nothing to see or to bump into." |
| Build, a robot without shapes | "The files with its shape are not here" | "This robot's file gives no <visual> …" |
| Build, a copy for Gazebo | "this copy leaves nothing out" | and where its shape files have to be, that a joint does not follow another there, and that ROS will warn about a mass on the first part |
| Build, the button beside a changed COCO | "Undo" | "Undo all" |
| The ROS 2 package's README | – | a blocked start or goal moves by 0.5 m at most and the log says so; Nav2's map leaves out what stands above the laser |

## The sweep and the looks after it (draft PRs #144 to #153, 28 and 29 December)

Each side was checked read-only against something independent (the real coco_lab modules and arena glue run natively,
the committed data, recomputed numbers, Nav2 Jazzy and gz-math sources), every finding was tried for refutation, and
each fix has a test. Stored results, recordings, golden traces and state hashes are unchanged.

| Look | Sides | Faults that held | Fixed in | Left |
|---|---|---|---|---|
| The sweep | Drive, the boards, the world editor | 26 | #144 | the words about ROS 2 (done on the laptop, own PR) |
| Third | challenges, Look inside COCO, Learn and Case File facts, experiments | 31 | #146: 21 | 8 in files #145 edits (experiments, SearchHall) |
| Fourth | Recordings, Datasets, Research tables, Drive's data panels | 22 | #148: 13 | 9 in files #142 and #145 edit; the bag's /cmd_vel |
| Fifth | Build, Learn's exercises | 12 | #149: 12 | |
| Sixth | Fleet, Compare, Test your own method, Live ROS 2 | 15 | #150: 15 | Fleet's start pose; a swept table run's settings |
| Seventh | shared links and old addresses, the course grader and missions | 11 | #151: 11 | |
| Eighth | the ROS 2 packages for download, the Codespace script | 7 | #152: 6 | Jazzy's bt_navigator key in the frozen nav2_params |
| Ninth | Case Files, the delivery rounds and Park in depth | 12 | #153: 11 | the Case Files' timeline start (moves committed ticks) |

The faults left in other PRs' files are written up with evidence for those PRs.

## Not checked

| What | Why |
|---|---|
| How often COCO's body was inside a wall in the stored drives of DWA and MPPI | only the waypoint driver and Regulated Pure Pursuit were worked out (740 drives); the others need a night of computing |
| `docs/paper` | its section on ROS 2 rests on the old count. Not changed; what has to be written again stands in [ARXIV.md](../paper/ARXIV.md) |
| What is not in the order's table | checked since in the looks above; what they could not check is said in each PR (nothing in a real browser with WebGL, ROS 2 or Gazebo) |
| Real ROS 2 in a Codespace | no Codespace runs without Gautham |
| Safari by hand, a real phone | Safari's engine was used for "all 50 routes" only |

## When Gautham writes "release"

1. One commit: the day in [CHANGELOG](../../CHANGELOG.md), `CITATION.cff`, `AGENTS.md`, `docs/STATUS.md` and `docs/OVERVIEW.md`.
2. CI green on that commit, then PR #141 is merged with a merge commit and deployed (`gh workflow run lab.yml --ref main -f confirmation=DEPLOY`).
3. The public address is checked: Home, one drive with STOP, one challenge, one chapter, Build, one research question, "Real ROS 2" up to its button, and what this version repairs:
   `right_check.mjs`, `chapters_check.mjs`.
4. Only if all of that is right: the tag v8.0.1 and the release with [these notes](RELEASE_NOTES.md). If not: repair, deploy once more, and tell him.
