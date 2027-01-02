# How the pull requests of 28 to 30 December were put together

Branch `integrate/overnight` from main `73114fdb`, PR #154. Merged in Gautham's order, with the tests of each part after each merge:
#141, #144, #146, #148, #149, #150, #151, #152, #153, #145, #142, #147, #143. #153 is newer than his list and stands on #152.
On 31 December the [second round of #142](#the-second-round-of-142) followed: ten more commits, which had come after the first ten.

On 1 January 2027 two updates came into `main` by themselves ([Dependabot](../MAINTAINING.md), merged when every check had passed), and they are in too: #155, the base image of the Codespace, 7.0.0 to 7.1.0, and #156, GitHub's own step that packs the site,
5.0.0 to 5.0.1. One conflict, in `lab.yml`: #143 had moved that step into another job, so the new version stands there. The sources of the two images differ only in files that the Codespace replaces with this repository's own; its check and its ten rounds passed with the new one.

Each pull request was read by a second reader against the plan (no new features, no redesign but for Drive's, which Gautham asked for, no stored result changed) and the
rules of [V10's design](../v10/DESIGN.md), and what that reader flagged was checked by a third. No stored result, golden file or recording changes in any of them.

## What went in

| PR | What it is | Judgement |
|---|---|---|
| #141 | v8.0.1 itself: the order's table, and the sweep of the rest of the site | the base |
| #144 | 26 faults: driving, boards, world editor | good. #141 had repaired the same faults on its own: one repair of each was kept |
| #146 | 21: challenges, "Look inside COCO", facts of Learn and the Case Files | good but for one number: "about 25 cm" in chapter 7 went back to 30 |
| #148 | 13: Recordings, Datasets, Research, Drive's data | good. A shown count changes: around corners DWA did better on 21 drives and Regulated Pure Pursuit on 6, not 11 and 5, because a drive that only one of them finished counts now |
| #149 | 12: Build, Learn's exercises | good, but it said that Gazebo takes every rod without thickness |
| #150 | 15: Fleet, Compare, "Test your own method", Live | good |
| #151 | 11: shared links, the course's checker | good, but "Run it" and "Test it" ran different files |
| #152 | 6: the ROS 2 packages, the record | good |
| #153 | 11: delivery rounds, Case Files | good, but a second try at Park could never be a best |
| #145 | 29 faults outside Drive | good. It was cut from main, and #141 rewrites the same pages |
| #142 | Drive's controls: instruments, stick, gamepad; 20 repairs. Then Drive in the game look of v4 to v7.1.0, and on a phone sideways only | good. Gautham asked for both. Orange went back to what V10 keeps it for. The new look had to be repaired for tablets and small windows |
| #147 | the model starts faster | good. Bit for bit the same maps, distances and hashes |
| #143 | the Lab workflow in parallel jobs | good. No check is lost; two deploys can no longer run side by side |

**Left out:** one step of #142 in `lab.yml`, "Pictures of Drive's controls, before and after (for review only)". It passes or fails nothing, opens the public
site in every pull request run and may take eight minutes. The tool (`lab_web/tools/v10/controls_shots.mjs`) and its pictures are in.

## The conflicts

### #141 into main
None.

### #144 (sweep: driving, boards, world editor; 26 files)
Both sides had repaired the same 26 faults. One repair of each was kept, and the tests of both sides hold it.
| Files | Kept | Why |
|---|---|---|
| `world/ramps.ts`, `PlayGame.tsx`, `Worlds.tsx`, `AllPages.tsx` (ramps that stop COCO) | #144's `stoppedByRamp`, words on the card | knows the ramp's footprint at the laser's height; mine only knew the drawn ramp |
| `game/session.ts` (the pace while somebody steers) | #141's | gives the time back 10 ms at a time, so no gap is seen; #144's waited up to 185 ms at once. #144's two tests run against it: "ahead by one step" became "ahead by two", as this one allows |
| `world/day.ts`, `flat.ts`, `day_view.ts`, `GameRenderer.ts` (a click on the raised floor) | #144's `floorHit` and `surfaces` (knows which look draws the ramps), with #141's treatment of a deck's side inside it | one function instead of two; a click on the side of the deck lands at its edge and not behind it |
| `PlayGame.tsx` (motor in Pause) | both: silent when Pause is pressed, and a step that arrives late does not start it again | |
| `activities.ts` (a goal that had to be moved) | #144's `movedWords`, with "metres" written out | |
| `editor/model.ts`, `words.ts`, `WorldEditor.tsx`, `level_check.py` | #144's | names all wrong goals at once, trims walls that were drawn backwards, leaves doors flush with an end alone. Added from #141: how a phone takes a door away |
| `level_package/*`, `ros2_package/README.md.tmpl` | #144's | #152 builds on them |
| `tools/r2/leaderboard.py` | #141's `rank()` | #144's turned a median of 0 into "none" |
| `Leaderboard.tsx`, `Benchmarks.tsx`, `sets.tsx` | #141's sentences for how an entry is checked (now with "or the verifier", from #144) and for what is kept back; #144's words for the ramps that are not drawn and for the three equal rounds | |
| `leaderboard/CONTRIBUTING.md` | #144's | says more exactly what the second secret draw does |
| `docs/v8.0.1/STATUS.md` | #141's rows, plus the page #144 names (Theta* on the Leaderboard) | |
| tests (8 files) | the tests of both sides, with the kept words | none removed, none loosened |

### #146 (third look; 4 files)
| Files | Kept | Why |
|---|---|---|
| `InspectPage.tsx` | both: #141's sentence for a goal that had to be moved, #146's words for a search | they stood side by side |
| `activities.ts` (race clock, straight lines) | #146's (`origin`; a tick before the first when there was none) | the same repair twice |
| `v6_activities.test.ts`, `v9_rounds.test.ts` | #146's | the same expectations as #141's |

### #148 (fourth look; 2 files)
| Files | Kept | Why |
|---|---|---|
| `research/recordings.ts` | #148's line for the two tours, #141's for the long drive (its outline is AMCL's belief, not the truth) | neighbouring lines |
| `workbench/Datasets.tsx` | #148's heading and #141's paragraph about the November files | |

### #149 (fifth look)
None.

### #150 (sixth look; 3 files)
| Files | Kept | Why |
|---|---|---|
| `CompareWorkspace.tsx`, `useCompare.ts` | both: #141's sentences for a place without room, #150's names and settings of a run from the results table, and two panes for a table with one method | they stood side by side; the room is now judged with the experiment's own radius when the run is from the table |
| `InsideRos2.tsx` | both imports (#141's Safari sentence, #150's pause before asking again) | |

### #151 (seventh look; 1 file)
| Files | Kept | Why |
|---|---|---|
| `useCompare.ts` | both imports | |

### #152 (eighth look; 1 file)
| Files | Kept | Why |
|---|---|---|
| `docs/v8.0.1/STATUS.md` | #152's table of the looks, #141's exact list of what is still not checked | #152 only pointed to the PR texts |

### #153 (ninth look, newer than the list; 2 files)
| Files | Kept | Why |
|---|---|---|
| `research/recordings.ts` | one text from both: which COCO is the truth (#153), and that the distances below cannot be read from the picture (#141) | the same fault repaired twice |
| `test_casefiles.py` | the tests of both sides | |
| `v801_inside.test.ts` (no conflict) | the outline ends 11.7 m off, not 11.6 | since #153 it goes along with COCO's own motion after AMCL's last message |

### #145 (faults outside Drive; from main, so it did not know #141's version of the same pages; 5 files)
| Files | Kept | Why |
|---|---|---|
| `experiments.py` | one check each: #141's "varied twice", #145's 0 to 1000 for the lengths; #145's refusals of a setting that no method has and of no rod or round ticked | |
| `Builder.tsx`, `form_rules.ts`, `sweep.ts` | the rules of a sweep live in `sweep.ts` only: #145's order (common settings first) and whole numbers, #141's fresh values when the setting is changed and no setting twice | #145 kept the old values, which the planner then refused |
| `Experiments.tsx`, `useExperiment.ts` | #141's saving of the files (progress, all workers, an old error goes away), #145's "nothing else starts meanwhile", its token for a stopped run and its button text; no traces for a fleet | |
| `Small.tsx` | #145's keyboard place with #141's sentence | |
| `qa_2026_12_29.test.tsx` | its two tests that read the source now read the place the code moved to | none removed |

The two faults that #145 left in `Results.tsx` for #141: the line of a sweep joins its values in the order of the scale (#141, `charts.tsx`), and a fleet's failed run offers
"Replay", not "Replay from … s" (repaired here).

### #142 (Drive's controls; 1 file)
| Files | Kept | Why |
|---|---|---|
| `PlayGame.tsx` (what COCO touched) | all three: #144's sentence for a ramp, #142's words for a forklift or person within 30 cm, and from #141 (never pushed): with a wall as near, it is not said that it was the forklift | |
| `v801_sweep_drive.test.ts` | reads the joined line | |

**Left out of #142:** the step "Pictures of Drive's controls, before and after (for review only)" in `lab.yml`. It passes or fails nothing, opens the public site in every
pull request run and may take 8 minutes in the longest job, which #143 has just made shorter. The tool (`tools/v10/controls_shots.mjs`) and its pictures are in.

### #142, the second round (1 file)
| Files | Kept | Why |
|---|---|---|
| `docs/v10/DESIGN.md` (what stands over the world) | both: the instruments with who drives, the goal's distance and direction; now the speed on a dial, and ROS 2, View and Map | neighbouring sentences |

What git did not see stands [below](#the-second-round-of-142).

### #147 (faster start of the model, parallel site data)
None. Checked here: the site data of the old and the new builder are the same in all 357 files but for the build time in 13 manifests.

### #143 (parallel CI)
No text conflict. #141's three browser checks (`tools/v801/*.mjs`) had landed in the three-browser job, the longest one. They need Chromium only and moved to
"pages, part 2", the shortest. Compared by command: nothing that `lab.yml` ran before is missing, nothing runs twice. #143 and #147 agree: the site data is built by
#147's builder in every job (`test_deploy_gate.py`, `deps_gate` tests pass).

## What the review found, and what was repaired here

Each has a test that failed first, most of them in `lab_web/test/v801_joined.test.tsx`.

| Where | What was wrong | Now |
|---|---|---|
| Drive, every stick | let go, it could leave a last small push behind: COCO crept on at about 1 cm/s after 1 in 10 releases of a gamepad's stick | letting go always counts |
| Drive, gamepad | a second one took the wheel by trembling; one that dropped out while B was held let COCO drive when it came back | the one in use keeps the wheel; a lost one holds nothing |
| Drive, low windows | the instruments covered the top of the stick between 480 and 650 px | they end above it (`tools/v801/controls_check.mjs`) |
| Drive, buttons | shrank under the mouse, so a press at the edge was let go beside them | they darken |
| Drive, the look | orange for the arrow to the goal, held keys and the stick's knob | light. Orange is COCO, its path and the main button |
| Drive, putting down | broken off by STOP it said "COCO has it.", with the sound of a grab | nothing after STOP; "COCO still holds it." after a drive key |
| Park, "Do it again" | no best was kept from there on, and the one-second bests of v8.0.0 stood in the way | the clock starts when COCO is as far away as the start is; those old bests are ignored |
| "Connect your own robot" | the merge of #144 had lost the exact edges of the visitor's map | back, with a test on 40 passages |
| Chapter 7 | "about 25 cm" (the controller's setting) | "about 30 cm": measured on the 105 grey moves that the page draws, up to 29 cm |
| The course, "Your own guess for A*" | "Run it" ran the visitor's whole file, "Test it" only their `heuristic()`: "It found no path" and "It passes" for one file | both run the same, and the page says that the rest is given |
| Build | "ROS and Gazebo take it" for every inertia with a moment of zero | Gazebo refuses about every second one that stands aslant, and it is said, with what helps ([gz_edge.txt](data/gz_edge.txt)) |
| Experiments | a number that cannot be read under "Make the robot less perfect" was refused without its name; the random seed stood where it changes nothing; an empty column "Watch it"; a fleet's failed run said "Replay from … s" and began at the start | said, gone, renamed, "Replay" |
| Research | "No clear winner, when both arrive" beside a bar of 21 against 6 | "But DWA arrived 27 times in 30, the other one 18 times." |
| Compare, "Look inside COCO" | one method alone could still be refused on one way back; the Localise tab said "Both ways" when another tab had switched it off | repaired |
| ROS 2 data, LIVE | the notes about the speed spoke of the browser model | they say where it is from in either |
| The service worker | a new version of the site could wait half a minute for an open page (the red "Every run passed" on GitHub) | it asks a second time: 9 of 12 runs hung before, none of 12 now ([sw_takeover.txt](data/sw_takeover.txt)) |
| CI | each deploy had a group of its own, so an older one could finish last and be the public site | one group: a newer one takes the older one's place |

## What only the laptop could show

The authors of the pull requests had no browser with 3D and no ROS 2. Here six testers used the joined site as visitors do, one part each, in Chromium on the laptop's
own graphics chip, and a second reader tried to refute what they reported. 34 faults held, my own checks on GitHub's slow machine found the last two in the table, and the look at all 567 pages in three sizes (`look.mjs`) the one with the maps. After that it has no finding. Each was made to happen again before it was repaired, and has a test or a browser
check that failed first. Most of them were in v8.0.0 already.

| Where | What was wrong | Now |
|---|---|---|
| Drive, gamepad | A opened the map, and no button of the gamepad closed it; Start laid Pause over it | Start closes the map first, as Esc does |
| Drive, a goal that was only set | the first press of a drive key took it away, the next ones left it | it stays, with its arrow; only a drive that COCO does itself ends |
| Drive, STOP under a finger | sliding off the sign and lifting beside it let COCO drive again | sliding off ends the hold, as with a mouse |
| Drive, a key held since before STOP | after R it was lit, and COCO stood | dark until it is pressed again. A click on the stick's ring does not end a drive by key |
| Drive, small phones held upright | in a challenge the STOP sign lay over the sentence that says how to drive again; "5 m" and "3 m" ran together | the sentence stands above the sign; the 3 m is left out. (Since the second round of #142 a phone is only driven on its side) |
| Drive, "How to drive" | "The arrow points to the goal", also with the camera turned round | "seen from COCO: up is straight ahead" |
| Look inside COCO, any tab | guesses, estimate, moves and a given path stayed on the picture after they had been switched off, or COCO had gone on without them | only what runs is drawn. The model speaks at every tick while it drives, and a filter in the tick that switches it on (measured) |
| Look inside COCO, COCO dropped against a wall | a Python traceback that stayed | "COCO has no room there, so it was not put down." |
| Look inside COCO, the search for the rod | the squares of a path search appeared after the first bay, and the ring of an old goal stayed | neither; the ring stands where COCO is going |
| Look inside COCO, "Let it find its place with the laser" | the filter begins where COCO really is, so nothing was found | "Let it keep track with the laser", and the line above says where it begins |
| Recordings, a mapping tour | the key named a mark that is never drawn | no such line |
| Recordings, the table of the maps on a phone held upright | wider than the screen since it had a column for the round (#148) | the round stands beside the tour |
| Learn, chapter 1 | for wheels that run backwards: "The left wheels run faster and go further, so COCO turns left", above "COCO turns towards its slower side" | "COCO backs up, and its left wheels go further. So its back swings to the right, and its front turns left." The rule is for driving forwards |
| Learn, chapter 11 in a browser without 3D | the picture never changed, without a word, and a black strip was named that it does not show | it says that the picture stands still, and speaks of no black strip |
| Learn, the link with one's answers | "There is nothing to show yet. Finish one first", also to who had finished chapter 1, 2, 11 or 12 | those four have no answer that can be tested again, and it is said |
| Park, begun half a metre outside the bay | 2.2 seconds became the best | the clock starts when COCO is as far away as the start is |
| Follow the waypoints | "Straight lines would be 9.21 m", and COCO drove 8.5 | and that a ring counts from 30 cm away |
| The end of a round, with another planner than A* | A*'s route as "Its planner's route" | nothing |
| Set up an experiment, "Stop here" | did nothing for a minute when the workers were still starting | ends the run at once |
| Set up an experiment, as text | a slip such as "scenaros" took the whole page away, and the text | the slip is named, and the text is still there. The same check reads links |
| Set up an experiment, typed values and routes | "5, 1o, 20" ran with two values, and a line with a slip in it was left out | "One of the values of … is not a number.", "Route 2 needs four or five numbers" |
| Set up an experiment, refusals | "N is 1 to 1000.", "-6 runs" | "“How many” is 1 to 1000.", 0 runs |
| Set up an experiment, while it runs | the table stood at "1 of 4" beside "3 of 4 done"; "from 1 runs" | never more than a quarter of a second behind; "from 1 run" |
| Test your own method, a link with a full stop or a bracket at its end | opened other code without a word | "This code link is damaged or was cut." |
| Compare, a link to a run that is not there | "IndexError: list index out of range." | "We cannot read this link." |
| Compare, RRT* | "0 squares checked" | "–", as in the table below it |
| Compare, a run from an experiment | "COCO's place, and a goal you choose" over the experiment's route | "The route of the experiment" |
| Research, a question's link with something added to it | the tab had another page's title | the question's own |
| World editor, on a phone held upright | the plan jumped up under the finger, and a piece landed a metre lower than where it was let go | it lands under the finger |
| World editor, a floor over 45 m on a phone | made the whole page wider than the screen | fits |
| World editor, a goal where COCO stands | "about 1 m to drive" | "less than 1 m to drive" |
| The ROS 2 package of a drawn world | "the forklifts and people move", and a package to install for them | "this level has none that move" |
| Drive, on a computer too slow for ten steps a second | when it was late, it still waited for its next timer before it asked for a step, unless somebody steered: 3.7 and 6.6 steps a second on GitHub's machine | it asks at once. One that draws only a picture a second still shows the world in slow motion |
| Drive, a click on the floor on such a computer | did nothing when a picture came between press and release: the time was read when the page got round to it | the input's own times count |

**ROS 2** ([ros2_path_b.txt](data/ros2_path_b.txt)): a planner, a controller and a localiser from the page and the Depot from Drive, built and started exactly as the README of
#152 says under "On your own ROS 2 Jazzy install". All three brought COCO to the goal, and so did COCO's own Nav2. The README now names the key that opens the
page with "Download this world".

**The start of a drive** ([start.json](data/start.json)): with #147 COCO drives after 7.0 s on a first visit and 2.7 s on a second one, without it after 7.5 and 3.3 s.

**The suites on the joined version** (Node 24.21.0, Python 3.12.3): 1,778 tests of the web part, 1,794 of the model and 531 of the tools pass, none is skipped. Python and Pyodide give
the same value everywhere (`native_gate.mjs`, `r1/parity.mjs`, `r2/parity.mjs`). 783 stored runs, among them all 660 behind the seven questions, came out [as they are stored](data/stored_again.txt).

**Not tried:** a real phone, so also not whether it vibrates: none was connected. A real gamepad. (Drive connected to real ROS 2 was, on 31 December: [below](#the-second-round-of-142).)

## The second round of #142

On 30 December, just before the merge, a check of every pull request showed that #142 was not all in: ten commits of 29 December (`57c7c197` to `cb6c34ac`) had come after it had been read. They bring
Drive back in the game look of v4 to v7.1.0, in V10's colours: a dial for the speed, round buttons under the right thumb, a button for the ROS 2 data, Pause as a menu in the middle, and a phone that is
driven sideways only. Gautham: "B and resolve all conflicts".

It had been tried on a computer and on a phone on its side. Measured at 24 window sizes, parts of the screen lay over each other at 19. Then six readers and testers who had not seen it before went over it
(the code, a phone, a computer with keys and a gamepad, tablets and small windows, a stand-in for the ROS 2 gateway, the words and documents), and a second one tried to refute each finding: 49 of 52 held,
44 different ones, 22 of which v8.0.0 has too. All are repaired.

| Where | What was wrong | Now |
|---|---|---|
| Tablets held upright, small windows | the world's name lay over "Browser model", a challenge's text over the dial, the instruments over the label | one line, in one place; where three things do not fit side by side it stands one row lower |
| Every phone | what loads, and the open ROS 2 data, covered the label that says what drives COCO | clear of it |
| Phone, turned upright while driving | the Pause page showed through "Turn your phone sideways"; Esc or a gamepad's Start closed it, and COCO drove on behind the words | only the words and STOP; nothing else does anything |
| Phone, both thumbs | View, Map, ROS 2, the main button and Pause did nothing while the other thumb held the stick (v8.0.0 has it too) | they count when the finger lifts |
| Phone, a slow start | Map locked the controls, and hid "It could not start" | it does nothing until there is a map |
| Tablet, the map with a goal on it | the legend lay over Close, and Close did not work (v8.0.0 has it too) | the legend stands under the map |
| STOP with real ROS 2 (all of it in v8.0.0 too) | a page that stood still for over two seconds, or reports that came later than that, let a thumb on the stick undo STOP. A STOP that could not be sent was not told. STOP right after letting go did nothing | the gateway's own answer to this STOP counts, not a clock. The page says when COCO does not answer, and sends STOP again when the line is back |
| Real ROS 2, letting go of STOP | a key pressed at once afterwards did nothing for as long as it was held | it drives as soon as Gazebo says that STOP is off |
| By keyboard | no goal could be set on the map, "Where is COCO?" could not be finished, and the keyboard's place was lost when something closed | the arrow keys move a cross, Enter chooses; the place comes back |
| A page enlarged to 200 % and 400 % | Pause was wider than its box, or a strip of 100 px; the map and the data had no room at all | they use the room that STOP leaves |
| The start of a drive without a graphics chip | from the press on Home until COCO moved 0.95 s, because the first picture had too much to draw at once; before the new look 0.3 to 0.9 s | [0.24 s](data/start_look.json), each time: the dial is drawn on a sheet of its own, the little map in ordinary memory |
| "How to drive", Help, the first-visit guide, `docs/DOCKER.md` | a bar for the speed, cameras behind Pause only, a way to real ROS 2 that is not there | what stands on the screen |

And from the review that Codex left on this pull request: an export of an experiment with a visitor's own file did not say by which rules it had been run, and v8.0.1 repaired those. It carries their number now, and
one from before that comes out differently is told why. The number of the interface itself could not be raised: 385 stored runs carry it.

**On COCO's real ROS 2 software** in Gazebo, [31 December](data/live/README.md): four goals with Nav2, STOP by key, by finger and with Pause open (on after 0.10 to 0.21 s, 3 to 10 cm further, then no movement at all), and
the cases above that a stand-in had shown first. This run found one more: on a phone the sentence about Gazebo's speed took four lines and reached the stick. It says the number only there.

## What a visitor reads now that was different

Beside the sentences of #141, which stand in [STATUS](STATUS.md#sentences-and-numbers-on-the-site-that-changed). Each quoted one was looked up in the code of both versions.

| Where | Said | Says now |
|---|---|---|
| Drive, a forklift or a person that COCO bumped into | "COCO touched something", when it was 25 to 30 cm from the forklift's own shape | "COCO and a forklift touched." |
| Drive, going on after waiting | "has stopped, so COCO goes on.", also when it had not | "COCO goes on: the forklift will stop for it." |
| Drive, putting down broken off | "COCO has it." | "COCO still holds it." |
| The Proving Ground | "ramps in the way", "Its ramps are only in the way" | "ramps that stop COCO like walls", "Its ramps stop COCO like walls" |
| The race | a tie read as won by 0.1 s, and the first step did not count | a tie is a tie, and times are 0.1 s longer |
| Park, begun in the bay | a new best after about one second | "COCO is in the bay already. Drive 2 metres away, then park again: the clock starts there." |
| Follow the waypoints, map the hall | the straight line left out the way to the first point; the percentage was rounded up | with it; rounded down |
| Drive's data: the plot, /cmd_vel, the saved recording | "the commanded speed" | the speed "COCO actually moved at", and that it is not the command |
| Look inside COCO, a search's square | the two numbers "in all" | "The search ranks it at 6.4" |
| Look inside COCO, random guesses | "Nothing fits as well as it did, so COCO adds … random guesses", always | "random guesses, as it always does." where that is so |
| Look inside COCO, a person in the Gazebo recording and in the model | "Lab 5's Gazebo actors had no collision body", for both | "Here they have a body: the laser sees them, and COCO cannot drive through them." in the model |
| Learn, searching the bays in any order | "On average that costs more than nearly any order you would think of." | "On average it costs as much as a typical order. A good order is cheaper, but some orders are worse." |
| Learn, following a path | "with DWA 33 and 52 times" | "With DWA it arrived 33 times in the browser, and with Nav2's DWB 52 times in Gazebo." |
| Learn, closing a loop | nothing about Cartographer | "Cartographer's maps were worse with it on both drives, every time", "17 to 19 with it, 88 to 91 without" |
| Learn, your own guess for A* | nothing about what counts | "The rest of the file is given, and changing it changes nothing." |
| Home and Research, the picture of Dijkstra's search | "nearly all of the free floor" | "more than half of the free floor" |
| Research, who takes less time around corners | a bar of 11, 5 and 14 drives | a bar of 21, 6 and 3: a drive that only one of them finished counts for that one |
| Research, the lead of an answer | "were also recorded in ROS 2" | "can be compared with ROS 2" |
| Recordings, a drive that does not count | "Not counted: the recorder did not start." | "Not counted: recorders left running from earlier drives blocked the start, so COCO never set off." |
| Recordings, a drive for mapping | "The maps drawn from it are below." There were none. | "Two mapping programs drew maps from it." |
| Download the data | "The results and the recordings, as files." | "The results of the runs behind every answer and every set of routes, as files." |
| Build, a rod or a plate without thickness | impossible | possible, and only for one that stands aslant: "Gazebo works the moments out with some rounding, and refuses about every second robot like this." |
| Build, the command for Gazebo | worked only in one folder | "Run it in the folder that holds the copy:" |
| Compare, a run from an experiment | "the random numbers (seed 1)", and sliders at values that the run did not have | "the random numbers: they share the route's own seed", "These are the experiment's own settings, set in its form, so there are no sliders here." |
| Fleet, a run that did not work out | the program's word for it | "No way to a goal", "No room to start or stop", "The run went wrong" |
| A cut or changed link | opened something else without a word | "This code link is damaged or was cut. Copy the whole link.", "This link names a route that doesn't exist" |
| Real ROS 2, the last minute | in 0 minutes | "The session ends in less than a minute." |
| World editor and Drive, the package for ROS 2 | a map with squares of 10 cm; buttons that do not exist | 5 cm, as in our own runs; "Download it for ROS 2", "Download this world" |

## Still open

- A fleet's replay begins with its frame at 0.1 s, not with the start (#150).
- Some settings of the experiment form reach methods that ignore them, such as `connectivity` for PRM (#145): to refuse them would change stored descriptors.
- `error_code_name_prefixes` in the frozen `nav2_params.yaml` is not read by Jazzy's `bt_navigator` (#152): harmless.
