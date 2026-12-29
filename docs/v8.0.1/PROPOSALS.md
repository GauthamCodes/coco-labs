# What could be better (proposed, not built)

The most useful first. "Work" is roughly how long I would need, with all tests and CI, going by what this round took: small one to two hours, medium half a day,
large one to two days. Where stored results have to be calculated again, the computer's time is named beside it.

| | Proposal | What a visitor gains | Work | What it could break |
|---|---|---|---|---|
| 1 | **COCO stops at a wall with its whole body**, and forklifts and people have their true shape. Touches and room are then counted from those shapes | Numbers that a roboticist can trust. Today the waypoint driver goes through the edge of a wall in 227 of 370 stored drives and is shown with 0 touches | medium, then a night of computing | Every stored drive gets new hashes, so the driving boards and two answers must be run again. Old links keep the old model |
| 2 | **NumPy in "Test your own method"** | It is the first line of most people's file. Now they have to rewrite it with lists | medium | The page loads about 7 MB more for those who use it. The same result in every browser and in Python has to be proven for each function that is allowed |
| 3 | **Settings beside the code**: a file names its numbers (`ctx.params`), the page shows a slider for each and can try a row of values on all routes | People tune by changing one number and running again. Research can already do it, but only by hand | medium | One more thing on a page that you want calm |
| 4 | **A map of one's own as a route set**: draw walls or load a ROS map (`.pgm` and `.yaml`) and test on it | "Does it work in my building?" | medium | Files from strangers have to be checked like robot files |
| 5 | **Ramps on the Proving Ground that one can drive up.** The world file with their heights is there (`coco_arena_v2`); the game uses the flat one | What looks like a ramp is one. Today it stops COCO like a wall half a metre up, and the page has to say so | medium | The race's three levels and best times, the baked light and the comparison with ROS 2 belong to the flat world: made again, or left with it |
| 6 | **RRT\* with its missing step** ([the difference](data/rrt_star_passed_on.txt) on all 280 stored routes) | An RRT* that is one: 2.3% shorter paths on average | small, and an hour of computing | The stored RRT* runs in `docs/v2/r6/bench` change |
| 7 | **A Kalman filter that knows when it doesn't know**: ignore beams that brush a corner | The oval would be honest: today COCO is inside it 71 times in 100 instead of 95 | small, then the answer on position errors again | That answer and the localisation boards change |
| 8 | **`.gltf` and `.glb` shapes in Build** | Newer robot files (Drake, Isaac) show their real shape instead of a blue one | small | Larger downloads for that page only |
| 9 | **Upload a `.xacro`** | Most ROS robots are written in it; today the page asks people to expand it first | medium | xacro can run Python expressions: only a safe part of it could be read |
| 10 | **Drive an edited COCO** (first question below) | Build would lead somewhere: change the wheels, then feel it | large | The game's robot is fixed in many places; boards must stay with the original |

## Could COCO be driven in the browser with the changes made in Build?

Yes, for the wheels, and it could be honest. COCO's model has no forces: it knows how fast COCO may go and turn, how fast it may speed up, how large it is,
and where its laser sits. So it would have to know, for each wheel radius:

1. **The motor's limits instead of COCO's.** Larger wheels at the same motor speed are faster: 8.5 cm instead of 5.85 cm gives 1.45 times the speed. Gazebo
   agrees: told the same, COCO drove 1.50 m instead of 1.03 m.
2. **How it turns.** COCO turns by dragging its wheels sideways. How much of the turn gets lost depends on the wheels, and can't be worked out, only measured:
   40 drives in Gazebo for each of three or four radii, as was done for the original.
3. **How quickly it stops and starts**, from the same drives.
4. **The laser's height.** It rises with the wheels, and sees over what it saw before.

The longer arm is another matter. The model takes COCO for a circle of 22 cm and doesn't know that an arm can hit something. Until it does, a longer arm could
be driven only folded in, and the page would have to say so.

## What do people who bring their own algorithm miss first?

Asked of two agents without history who played doctoral students and brought 81 programs ([STUDENTS](STUDENTS.md)). Real visitors may miss other things. Their
lists, in their order:

1. **Python as they write it**: `from __future__ import annotations`, names from `typing`, `except ImportError`, `random.seed(42)`, `random.choices`. An ordinary
   file stopped at its first lines. Works now.
2. **A reason, where they look**: why was my answer refused, why has my path no cost? The page knew it and said it far down, or not at all. It says it under
   the picture now.
3. **A true number for what they made**: a smoothed path was measured by its squares. It has its own length now.
4. **A way to stop a run.** Still missing. A planner is stopped after 30 seconds, and until then the page is locked. It would be small.
5. **How near COCO came to a wall** when their own filter steered it. Stands there now.

NumPy is not on their lists: both tried it, were told at once that lists do the same, and went on. I would still expect it first from most people (proposal 2).
That is my guess and not a finding.
