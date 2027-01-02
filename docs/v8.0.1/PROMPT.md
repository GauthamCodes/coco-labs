# v8.0.1: the order

27 December 2026, about 03:05, after v8.0.0 was out. Gautham's message, word for word.

---

COCO Lab v8.0.1: prove that everything works as it says

v8.0.0 is public and looks the way I want. This round is about being right. Visitors who know robotics will test their own algorithms and open their own robot files. What they get must be correct, and what the page says about it must be true.

Three parts: repair what is already proven wrong, then check every other part against something independent of our own code, then tell me what could be better. No new features, no redesign.

Branch v8/correctness from main. One PR. Nothing is merged or deployed until I write "release".

What is already known to be right

Checked independently on 021f002a, with solvers written from the documentation:

BFS, Dijkstra, A*, weighted A* and greedy: 7,500 searches on random maps, with and without costs, 4 and 8 neighbours. Found or not found, cost, the bound of weighted A* and the steps of BFS were right in every one.
D* Lite against A*: 250 replanning episodes, the same cost in every round.
The starter A* gives the same cost as the built-in A* on 25 of 25 routes.
COCO's URDF loads without findings. Sharing by link and tidying the file change nothing in it.
An endless loop is stopped after 30 s, a syntax error names its line, NaN, empty paths and wrong types are refused.

You don't need to repeat these. Add the two independent comparisons to CI in a small form if nothing like them is there.

Part 1. Repair these. Each one is reproduced

Write a test that fails first, then repair.

Test your own method

One algorithm can spoil the map for all the others. This is the most important one. costmap_of() in exp_user.py keeps one Costmap object and hands the same one to every run. An algorithm that contains c.data = [0] * len(c.data), or sets c.metadata.resolution, changes it for every later run. On the page, Lazy Theta* was then reported as "Its path runs into something", and so was the next, unrelated program, until the sandbox restarted. Inflating the map yourself is an ordinary thing to do, so honest visitors will meet this. occupancy_of() is built the same way; check it, and also the scan, the robot, ctx, config, the start and the goal. Every call must get inputs of its own, or inputs that can't be changed. Writing to its own copy may stay allowed. Then check whether any stored result could have been touched: do any of our own six algorithms or the starters write to their inputs? Tell me the answer. Change no record.
Python's arithmetic is not quite Python's. In user_code.py:
math.log10(1000) gives 2.9999999999999996, so int(math.log10(1000)) is 2. log10 is wrong for 10³, 10⁶, 10⁹, 10¹², 10¹³ and 10¹⁵, log2 for 2²⁹, 2³¹, 2³⁹ and others.
(-2.0)**65 and (-1.0)**101 fail with "a negative number to a fractional power is complex". The power is a whole number.
2**5000 fails with "math range error". pow(2, 10, 1000) fails, because the third argument is missing.
math.tanh(1e-9) is wrong in the 8th digit.
math.sinh, cosh, expm1, log1p, x[0] **= 2 and super().__init__() don't work. Make them work where that is safe. Where the guard must refuse something, the message says what to write instead. All of it must stay identical in every browser. If a repair would change a stored hash or result, stop and ask me.
The number of squares counts twice. With Lazy Theta* as the method to compare with, the table says 47,454 squares, but the scale under the picture ends at 94,908, and with another run at 944 instead of 472. Methods that are run twice are drawn twice.
Two words that mislead. The starter A* checks 34,512 squares and the built-in A* 34,293 on the same route at the same cost. Say in one line why, or give both the same order for ties. "Closest it comes to something: 0.00 m" is the room left beside COCO's body, not the distance to its middle. Say that.
planner_theta_star.py says it prices a step "as the grid planners" do. It doesn't: it takes the mean of both squares, and the grid planners take the square that is entered. Correct the sentence, not the algorithm, because its results are on the leaderboard.

Build (URDF)

Broken numbers are accepted in silence. <origin xyz="0 0"/> or xyz="a b c" in a visual, a collision or an inertial gives no finding, and neither does a mesh with scale="0.001". The part then sits at NaN. They must be errors with the line, as for joints. A <mimic> of a joint that doesn't exist and a material that is never defined deserve a warning.
Impossible inertias pass. inertiaValid compares the diagonal, not the principal moments, and its own comment says so. ixx=1, iyy=2, izz=2, iyz=1 has the principal moments 1, 1 and 3, which no real body has, and is accepted. Use the principal moments.
"Bigger wheels" changes COCO only half. The mesh grows in all three directions, so the wheel you see becomes 28 % wider, while the collision cylinder stays 0.04 m wide. What you see and what is simulated must be the same wheel. setWheelRadius also allows 0.12 m, but the axles are 0.18 m apart, so the wheels overlap from 0.09 m.
"Longer arm" adds a piece without a body. The added cylinder has no collision, and the mass and inertia of m_link2 stay as they were, so Gazebo would drive the arm through things. Give the piece both.
An old sentence stays. After "Longer arm" and then a different robot, the page still says "The elbow is 5 cm further out."

Part 2. Check everything else

The rule: a check counts only if the right answer comes from somewhere else than the code being checked. A textbook formula, a small solver written from the documentation, SciPy or NumPy as a tool in tests, check_urdf or Gazebo's own reader, or COCO's real ROS 2 stack. A test that compares our code with its own stored output doesn't count here.

For each line, say how you checked it, on how many cases, and what came out.

| Part | What has to be true |
|---|---|
| Lazy Theta*, RRT, RRT*, PRM, Hybrid-A* | Every returned path is free of collisions by a separate check, starts and ends where it should, and Hybrid-A* keeps its turning circle. RRT* gets better with more samples. "No path" only where there is none, or the page says that the method can miss one |
| Costmap | Inflation against Nav2's formula, square by square |
| Pure pursuit, Regulated Pure Pursuit, DWA, MPPI | The formulas against their papers or Nav2; speed and turning limits never exceeded; the straight line and the circle against the exact solution |
| Particle filter, Kalman filter | Against a separate implementation on the same data; the uncertainty fits the real error (NEES or something as good) |
| Occupancy grid, SLAM, pose graph | Against a small known example that can be worked out by hand; the error really falls when a loop is closed |
| Robots, laser, wheels | Driving in an arc against the exact formula; laser distances against geometry in both worlds; the ramps |
| Fleet, search for the rod, grasping | On small cases against trying out every possibility |
| The seven questions of Research | Work out every number on the page again from its stored runs, including the statistics |
| "Test it on all 50 routes" | The same result as one run at a time; the order of the methods makes no difference; the same twice; the same in Chromium, Firefox and WebKit |
| Starters and the ten Python pages | Each starter runs as delivered. Each exercise accepts a right answer written differently from ours, and refuses at least three plausible wrong ones |
| ROS 2 package from the page | Built and run with COCO's stack here, for a planner, a controller and a localiser: it does what the page showed |
| Build with other robots | At least eight public URDFs with free licences, among them an arm with meshes, a robot with mimic joints, one with prismatic joints and a large one. Findings compared with check_urdf. Joints turn the right way and stop at their limits. Upload as a file and as a ZIP |
| Edited COCO | "Bigger wheels" and "Longer arm" load in Gazebo here, stand still and don't shake |
| Chapters | Every slider and button changes what the text says it changes, and every number in the text is what the page computes |

Do the first look at every line yourself. Then have one agent without history try to break "Test your own method" and Build for an hour each, as a robotics student would: ordinary code, ordinary robot files, ordinary mistakes. Not hacking. Repair what it finds if the page was wrong or silent.

If you find that a published result or a sentence on the site is wrong, that is the most important finding of all. Tell me at once, with the old and the right number. Don't change a stored result yourself.

Part 3. What could be better

Not built, only proposed. At most ten, the most useful first, each with: what a visitor would gain, how much work, what it could break. Two I want an answer to:

Could COCO be driven in the browser with the changes made in Build, such as bigger wheels? What would the model have to know for that to be honest?
What do people who bring their own algorithm miss first?

Limits

No golden file and no stored result changes without my yes. If a repair needs one, show me the difference and wait.
The look, the pages and the number of choices stay. The times from V10 must not get worse.
No force-push, no git reset --hard, no git clean, nothing in the COCO robot repo or ~/ros2_ws(personal), no evidence deleted, no Codespace runs, nothing that costs money. One simulator at a time, and none while my FR3 or Isaac work runs.

28 December, evening: Part 1 is done and tested. Send me a short report and go on without waiting. This part alone is worth a release.
30 December, noon: Parts 2 and 3. If something isn't finished, list it as not checked.

At the end send me: a table of all parts with "right", "repaired" or "not checked" and the evidence for each, every sentence or number on the site that had to change, the ten proposals, and what I should try myself in five minutes. Prepare v8.0.1 with its changelog entry, and wait for "release".

## 30 December 2026: the decisions, and "release"

1. Keep it: Run refuses and names the field.
2. Keep all eleven licences.
3. Pin three at 0.186. Close #137 with that reason.
4. Don't touch planner_theta_star.py. Its checksum has to go on matching the 385 stored runs. Put the correction where its entry is described on the leaderboard: it takes the mean of both squares, the grid planners take the square that is entered.

After the release this version is frozen. No more looks, no new branches. Only a fault that a visitor meets gets repaired. Close the pull requests that went in with #154.

Release date: today, 30 December 2026. If the check of the public site fails, don't tag. Repair it, deploy once more and tell me.

When it is live, tell me in five lines what you checked on the public address.

release

### Before the merge: the ten newer commits of #142 (30 December)

Asked: release at once without them (A), or take them in first and release then (B)?

B and resolve all conflicts
