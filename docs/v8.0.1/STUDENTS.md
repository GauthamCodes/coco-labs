# Four students and eight reviewers without history

27 December 2026. Two agents that had never seen the project got the site's address and an hour each, one for "Test your own method", one for Build, with the
order to do what a robotics student would: ordinary code, ordinary robot files, ordinary mistakes. They could not read this repository's documents. Each finding had
to rest on something else than the site: a formula, SciPy, ROS's own `check_urdf`, Gazebo's own reader.

They brought 65 Python files of their own and 134 robot files, and came back with 44 findings. Every one was checked here before anything was changed. 43 were
right; one number turned out to be right after all (m5). Each repair has a test that failed first: `test_user_homework.py`, `test_course.py`,
`v801_student.test.ts`, and `right_check.mjs`, which does the same in a real browser.

## "Test your own method"

| | What they found | Checked | What was done |
|---|---|---|---|
| m1 | A localiser gets COCO's speed without any error, so adding it up gives a nearly perfect position | true: `odom.twist` was the model's true speed, while in ROS 2 speed and place come from the same wheels | the speed has the wheels' error now. The same file is 20 cm off after 6 m and COCO does not arrive; before it was 2 cm off. No stored run used it |
| m2 | A smoothed path is measured from square to square: 17.8 m were told as 18.9 m | true | its length and its turns are those of its own points |
| m3 | The route could be changed during a run, and the old route's drive stood under the new number | true | locked during a run, like every other choice |
| m4 | The page broke down once | true, same cause as m3: the second method wrote into a list that had been emptied | locked, and a run that is no longer shown writes nothing |
| m5 | "Least room beside COCO's body" takes 25 cm for a planner and 22 cm for a drive | the 3 cm cancel with half a square: on the Proving Ground the number is right to 5 mm, in the Depot 2 to 4 cm too large | the API document says how it is measured |
| m6 | "Why did it fail?" said "Cause unknown" although the reason stood further down | true | the reason stands at the top, where one looks after pressing Run |
| m7 | A missing `return` was only "Found no path" | true | "plan() gave back None … look for a missing return" |
| m8 | A path without a cost gave no reason | true | it says which of the two reasons it is |
| m9, m12 | `typing.Iterator`, `NamedTuple`, `collections.abc`, `functools.wraps`, `from __future__ import annotations` stopped an ordinary file | true, and a `@dataclass` with the type `'Node'` in quotation marks did too | they work |
| m10 | `except ImportError`, `NameError`, `RecursionError` did not exist | true | they exist. A built-in that is not offered (`input`, `open`) is named as such |
| m11 | `random.seed(42)` stopped the file | true | it works and does what it says; so do `choices`, `randrange(a, b)`, `normalvariate`, `triangular`, `expovariate` and `random.Random(7)` |
| m13 | A heading of `nan` was accepted | true | refused, with the place |
| m14 | Under a new file the last search was still on the floor | true | the floor is empty until the new file runs |
| m15 | `plan()` with three values: an error without a line | true | told at the line of the `def`, with the four values it gets |
| m16 | The ROS 2 package answered a mistake with Python's own traceback | true | the same short message as before a run |
| m17 | A copied link left out what the file was compared with | true | it is in the link |
| m18 | With two localisers the table was wider than the page | true | it fits |

## Build

| | What they found | Checked with | What was done |
|---|---|---|---|
| b1 | One `floating` or `planar` joint left the whole picture empty, without a word | ROS reads it, Gazebo refuses it | drawn, and said |
| b2 | Shape files that are in the ZIP but broken were called missing | – | "cannot be read" |
| b3 | What was missing for one robot stayed under the next | – | gone with it |
| b4 | Of two `<origin>` the last was drawn. ROS and Gazebo read the first | both readers | the first, and said |
| b5 | `<Origin>` was drawn. ROS and Gazebo do not know it | both readers | not drawn, and said |
| b6 | Tabs and line breaks between numbers: ROS refuses the file when they are in a joint, and leaves out the shape or the mass when they are in a part | both readers | said, with the line |
| b7 | The command for Gazebo broke on a name with a space | – | the file's name has none |
| b8 | The copy for Gazebo needs the shape files, and nothing said so | tried in Gazebo: without them the robot is unseen, or falls through the floor | said |
| b9 | A joint that follows itself gave a programmer's message | Gazebo refuses it; ROS's joint_state_publisher stops at a circle | drawn, and said with the line |
| b10 | A joint that follows a fixed one | Gazebo refuses it | said |
| b11 | Gazebo's usual engine does not make joints follow | tried in Gazebo, which says so itself | said beside the copy for Gazebo |
| b12 | An empty first line stopped the picture | ROS and Gazebo read it, Python's own reader does not | drawn, and said |
| b13 | A forgotten `</link>` was told at the end of the file | – | told at the link that was left open |
| b14, b15, b16 | Degrees, millimetres and grams were taken as radians, metres and kilograms; an inertia copied from another part | geometry: no mass in a shape can have more | asked about, with the number that was probably meant |
| b17 | Slips in names (`<colision>`, `xzy=`) were ignored in silence | both readers ignore them too | said, with the likely word |
| b18 | A joint that can never move | tried in Gazebo: effort 0 moves nothing | said |
| b19 | A second robot in a ZIP | – | named |
| b20 | `package://` with a wrong package name | ROS goes by the name in `package.xml` | said |
| b21 | ROS warns about a mass on the first part | `robot_state_publisher` | said beside the copy for Gazebo: it does no harm |
| b22 | Names in `<gazebo>`, plugins and `<ros2_control>` that belong to nothing | – | said |
| b23 | The slider of a joint stopped one step short of its end | – | it reaches the end |
| b24 | "Undo" took everything back, and opening another robot threw COCO's changes away | – | it is called "Undo all"; "Back to COCO" leads to COCO as it was left |
| b25, b26 | A `.xacro`, an `.sdf` and a file in UTF-16 were turned away without a reason | – | each says what it is and what to do |

The new warnings were tried on 44 robot files by other people. COCO, TurtleBot 4, UR5 and iiwa have none; where Fanuc, PR2, Panda, SO-100 or Kinova have some, they are
true. Warnings about small placeholder boxes, about ANYmal's own extra limits and about Go2's repeated colours were taken out again.

## The second round: five reviewers and two more students

When those were repaired, five reviewers without history read the whole change, one side each, and another one tried to refute what each of them found: 48 of 51
stood. Two more students, a doctoral student for "Test your own method" and an engineer with ten years of URDF for Build, used the repaired pages for 40 minutes
each, with 16 Python files and 154 robot files of their own: 19 findings, several of them the reviewers'. Every one was checked again, tested and repaired
(`v801_second_look.test.ts`, `v801_big_test.test.ts`, more in `test_user_homework.py`, `right_check.mjs --only trial,second`). Some were faults of the first
round of repairs, and some were sentences written that day which said more than the data.

| Where | What was wrong | What was done |
|---|---|---|
| The big test on every route | Started for another file, the old one went on, and at its end wrote its results under the new name | it ends with its file |
| | Its end opened the page while a single run was going on, and the page could break | it leaves the run alone |
| | After another choice of routes "Watch it" showed another route than the row | it goes back to the row's own, and the table says whose it is |
| Test your own method | A controller's moment without a safe way was given as the reason of an end ten seconds later | only the answer that ended a run is |
| | COCO's own RRT* was stopped after 30 s: "a call to your algorithm" | COCO's methods have their own time |
| | A smoothed path's cost is that of its squares, and nobody said so | said, with their length |
| | A filter that drove COCO's body into a wall was a plain success | the least room and what it means stand there, as for a controller |
| | A heading of `None`; a decorator whose inner function is called `plan`; `import collections.abc` | they work |
| | `functools.wraps`, new that day, led past the guard; a class that a file changed (`Sequence.index = …`, `dataclass(Pose2D)`) stayed changed for the next | closed; put back whole |
| The ROS 2 package | `map:=~/gen/…` in its README cannot start: a shell writes out `~` only at the start of a word | `$HOME` |
| | A controller that keeps its first path drives an old one, because Nav2 plans every second | said |
| | Its comments gave the wrong action to the other kind | right |
| Build | A tab in a part's numbers does not cost the robot, only that shape or mass | said so, and the picture leaves it out too |
| | A joint and a part of one name, `::`, `__x__`, two materials or two sensors of one name, a base without mass on a "world", an `<axis>` without numbers: Gazebo refuses the robot | said. Tried in a running Gazebo: none of them is there |
| | Sensors that stand where Gazebo does not look are lost | said |
| | "Bigger wheels" and "Longer arm" after a change by hand: wheels in the air, a piece of "26 g" that weighed 333 | worked out from the file as it is |
| | After a file with a mistake COCO stood under that robot's name; blue collision shapes stayed on the next robot | gone |
| | An axis with a space before its first number made the part vanish | drawn, as ROS has it |
| | A joint that follows one that follows another was warned about wrongly | its reach is worked out along the chain |
| | A mass a hundred times too large for its inertia | asked about, from twenty times on |
| Learn | Chapter 1: at "10%" a COCO that turned on the spot was half a metre off, though each side had rolled only 60 cm | 6 cm |
| | Chapter 7: whoever followed the advice beside the PID sliders got nowhere from 126 of 168 settings | "Add up less" was missing (and more: third round) |
| | Chapter 9: "neither gets through" stood beside a drive in which COCO gets through | each meeting has its own sentence |
| | "COCO reached the goal on all three that we let it drive": it had been five | the sentences say which routes ROS 2's map leaves out |
| Research | "in ROS 2 both methods arrived every time": in two of three tries at least, which is what counts there | said so |

**Found by accident, when a package was fetched from the page while the computer was busy:** the page stopped COCO's own starter filter. The five seconds that a visitor's
controller or filter may take for one call were counted from the start of the run. But the model first builds its world and plans the route, which takes 1 to 2.6 s
in plain Python on this laptop, several times that in a browser, and more on a phone. Then the page said "a call to your algorithm ran longer than 5 s", and that
call had not begun. The clock runs only while the visitor's code does now.

Two of the reviewers' findings were refuted, one belongs to no sentence of ours (a map that is turned), and one part of another did not come out: the reasons are
in the workflow's record.

## The third round: three reviewers read the repairs

On the night of 28 December three more read only what had been repaired since the second round, each again with somebody who tried to refute it: 29 findings, 23 stood.
Of the other six, five were true too, only older than the repairs. All 28 are repaired, each with a test that failed first (`v801_third_look.test.ts`,
`test_user_homework.py`, `test_user_code.py`, `v9_chapters.test.ts`, `right_check.mjs --only stops`). What ROS and Gazebo do was asked of both again
(23 more files at the end of `data/urdf_odd.txt`, four more in a running Gazebo, `data/gazebo_facts.txt`).

| Where | What was wrong | What was done |
|---|---|---|
| Test your own method | A loop that never ends, hidden in what a file gives back (a property), was stopped after 15 minutes instead of 5 s. That came with the repair of the clock the same evening | reading an answer counts as the file's time, and what it raises is the file's error, with its line |
| | `try: import … except ImportError` and `if TYPE_CHECKING:` were refused | they are left to run: the import fails, and the file goes on as it says |
| | `@wraps(f, updated=())`; `random has … current, own …`; `Sequence.register(dict)` reached the next file | right; not listed; undone |
| | Without a connection the big test locked the page for good, and one sandbox that did not start left it running for ever | it says that Python did not start, and can be pressed again; the others do its share |
| Build | Two joints that follow each other, and a fixed joint that follows: "Gazebo refuses this robot". It takes both | a warning; nothing |
| | A joint that follows the joint of a part without mass: Gazebo refuses it, and nothing was said | said, with the line |
| | A space after a number in `<safety_controller>` and `<calibration>`; a tab in the axis of a fixed joint | an error, as in ROS; none |
| | One colour name with two colours was drawn in two. ROS and Gazebo use one of them everywhere: Kinova's arm has such a name | drawn in that one, and said |
| | "Bigger wheels" when a wheel had been given a cylinder, a small box or another place by hand; "still stand on the floor" of a tilted COCO | worked out from where each cylinder's lowest point is |
| | "Longer arm" on an arm without mass wrote `NaN` into the file | it does not |
| | "Back to COCO" showed the other robot when COCO had been left with a mistake | gone |
| | A file of nearly 1 MB with a space too many everywhere took 8 s to draw | 0.3 s |
| Learn | Chapter 7: from some settings the advice said "Push harder" with the slider at its end | one thing at a time, and one that can be done: to the line from all 150 settings tried, in steps of 0.1 and in steps of 0.3 |
| | Chapter 9, at the crossing: "the forklift stops, COCO looks for a way round". In that drive it does neither | what happens there |
| | "five of its paths": on one of the five routes there was no path | "five routes" |
| These documents | "tried in a running Gazebo", of one name that was not; a sum that counted some findings twice; a list for the paper with three gaps | corrected, or tried |

## The rest of the site

The order's table has fourteen lines, and the site has more pages. In the night to 29 December eight checkers without history held those against something that is not our
code: the poses, the map and the stored files worked out again, ROS 2's and Nav2's own documentation and source, a rasteriser and a WebSocket server of their own. Each had
somebody behind it who tried to refute what it found. (A usage limit stopped four of them; they were sent again.) They held 117 things against something and reported 63
faults; 60 were right. What is right is in [STATUS](STATUS.md). What was wrong, each repaired with a test (`v801_sweep.test.ts`, `v801_experiments.test.ts`,
`v801_inside.test.ts`, `rest_check.mjs`, and where the last column says so):

| Where | What was wrong | What was done |
|---|---|---|
| Driving | Every small movement of the stick started a step of the model at once, and the time was never given back: the whole world ran up to four times as fast on a quick computer, with the right speed on the screen | the game counts how far it is ahead of the clock (0.2 s at most) and gives it back unseen; one press is still answered at once, and STOP waits for nothing (`g1_session_pacing.test.ts`) |
| | A click on the Depot's raised floor set the goal up to three metres behind | where one clicks |
| | The ramps of the Proving Ground stop COCO like a wall, half a metre up, and nothing said so | said on its card, in "All pages" and when it happens |
| | The motor hummed on in Pause; "the goal is right beside it" was up to 1.7 m away | silent; the distance |
| The games | "Where is COCO?": the small map had the laser's dots at their true places | it hasn't |
| | The race's clock began a step late (0.1 s); 4 cm off was "0 cm"; the straight lines through the rings left out the way to the first | right |
| | Safety zones: "COCO may go at full speed" one metre from a wall, where a fourth rule of its real software already slows it | what each zone does by itself, and that there is a fourth |
| | Parking: 15 cm and 15° read as the tolerance of COCO's software | that has 25 cm and 14°, and it is said |
| The world editor | A goal inside a box: "COCO can get to the goal". It got stuck | "Goal 1 is in something, or too close to it" (`test_level_check.py`) |
| | Half a metre between two walls was wide enough in some places and not in others, by the last digit of a sum | everywhere (`test_editor_gaps.py`) |
| | Remove on a door took the whole wall; a chosen door could "be dragged and turned"; a turned wall wandered off; walls were drawn 7.5 cm too long at each end | right |
| | A name of more than 80 letters lost the drawing in its link, and a damaged link showed an empty room without a word | cut to 80; told |
| The leaderboard | Methods that find equal paths stood in the order of the last digit: Dijkstra above A\* | by the rule that the page explains: fewer squares (`test_r2_leaderboard.py`) |
| | Theta\* as a ROS 2 node still counted the routes on the raised floor; "re-verified on each change"; times of the arrivals only, without a word | as counted now; when it really happens; said |
| | The sets: "passages" with a wall on one side only, ten rounds of which three are the same, routes "kept back" where there are none, ramps that are not drawn | said |
| | The guide for sending in a method knew nothing of the secret second set; the datasheets gave the robot's radius as the inflation radius | right |
| "Set up an experiment" | An experiment with one route could hang for half a minute and lose its results: two methods add up one path in another order, the lengths differ in the last digit, and the scale of the drawing never came to an end | such lengths are one length |
| | "Name in the results" never appeared there; "Vary a second one" offered the first setting again; the values to begin with were refused; a setting that no method has went on being varied; values not in order gave a line that ran back | right |
| | Whatever the form refuses stood there as a Python traceback; the example of a route was one of another floor | one sentence; one that works on the floor chosen |
| | "How long do … take to arrive?" counted drives that gave up as quick ones; "Export with traces" worked for minutes without a sign, on one processor | said; it says how far it is, and uses all |
| | `verify` called a download with 20 runs turned into failures "20 match, 0 differ" | it compares the files with their checksums, the number of runs and every outcome (`test_experiments.py`) |
| Compare, "Look inside COCO" | D\* Lite counts from the goal and does not know what a square cost from COCO. It was painted as nothing | a colour without a meaning on that scale, and why |
| | A goal inside a shelf: "It found a path", to a place 1.25 m away | how far away the paths end, or that COCO goes somewhere else |
| The recordings | "A long drive": "The outline is where COCO really was" | where it believed it was |
| | 26 recordings began with 45 to 50 s in which nothing had been recorded, and COCO was drawn there all the same | they begin where the recording does |
| | Found on the way: in five drives the person walks through COCO after Nav2 has given up, and the text stopped before that; run 15 stood 3.45 m from where it believed it was, said as 3.4 | said; 3.5 (`test_casefiles.py`) |
| Data to download | Found on the way: the tests in three sets of November count rounding as a difference, so A\*, Dijkstra and D\* Lite "differ significantly" where their paths are equal | the files stay; the page beside them says it |
| Privacy, Licences, guides | "The next page you open begins a new copy": nothing is fetched until one drives or runs the model | said |
| | React, three.js and nine smaller libraries were in the site without their licence texts, and most of the smaller ones were not named; the list of pictures was not where the page said | [one file](../../lab_web/public/licenses/libraries.txt) with all texts, held to `package-lock.json` by a test |
| | Two commands that fail as written, a button that is called otherwise, "hold R" where a tap is enough | right |
| What is said about ROS 2 | Safari cannot reach `localhost` from a website at all. The site said: allow it | said, wherever the site connects to the reader's computer |
| | "the wheels listen to nothing else"; "a robot usually has three frames"; `base_link` for `base_footprint`; a keepout zone as "very expensive floor"; the browser's map numbers as those of slam_toolbox; AMCL's way of copying guesses; a node as "one running program" | as ROS 2 has them |

## What they missed first

The first two students' own lists, in their order. For "Test your own method": the modern imports, `random.seed` and `random.choices`, a reason where they asked for one, the true
length of a smoothed path, a way to stop a run. All but the last are done.

For Build: being told when a number cannot be meant that way, a word where ROS reads the file differently from the picture, the shape files with the copy for
Gazebo, a list of their own slips, an undo for one step, a choice when a ZIP holds two robots, and correcting the file on the page (which works, and they did not
notice). The first four are done.
