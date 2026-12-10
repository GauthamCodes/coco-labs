<!-- Saved verbatim by the orchestrating Claude Code session from the independent auditor's final hand-back on 2026-12-11. The auditor's own attempt to write this file was refused by the harness; it wrote every other file in this directory itself. -->

# COCO Lab: independent first-visitor audit (V5.5)

Audited site: https://gauthamcodes.github.io/coco-labs/, on 2026-12-11.
Auditor: a fresh session that read no earlier audits, STATUS files or repository docs. Nothing was edited, committed or deployed.

## Conditions
| Check | Result |
|---|---|
| Simulators (`ps aux \| grep -Ei 'gz\|gazebo\|isaac\|fr3'`) | none running |
| `/sys/class/power_supply/ACAD/online` | 1 (on AC); power profile `performance` |
| Free disk (`df -B1 /home`) | 8,797,286,400 B at the start; 8,712,249,344 B at the end (above 8 GB throughout) |
| Launcher | `audit_browser.mjs` `launchAudit(chromium)`, G1_GPU=nvidia, HeadlessChrome 156.0.8078.4 |
| Renderer (launcher and each journey page) | `ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 4050 Laptop GPU/PCIe/SSE2, OpenGL ES 3.2)` in all five journeys |
| Build ID | `ba9948120f49817c72baea4410160afb69cada1db50f81d5eb4a12b32c5a9c2b` at the start and end of every journey, including the researcher's second context. It never changed. |
| Console errors or warnings | 0 in all journeys |

How the runs were done:
- **Each journey is one scripted run** in a fresh browser context with no storage.
- **Phone results are emulated.** The profile is the Nothing Phone (1) viewport, touch and user agent, with no CPU or network throttling and an RTX 4050 rather than an Adreno GPU.
- **Reading pauses are scripted**, at 1 to 15 s, and appear in the logs. All times are indicative: one sample each, over a public CDN.
- **Reconnaissance came first.** Scripts `x01`–`x24` opened pages by URL to learn the site. The scored journeys `v1`–`v5` only click or tap from the home page; the one exception is noted under Researcher.

## Per visitor
| # | Visitor (profile) | Goal finished without help | First aha (s) | Build start → end |
|---|---|---|---|---|
| 1 | Kid (emulated phone, landscape) | yes, with friction | 36.8 (named the wrong cause; first correct one at 48.8) | ba9948120f49… → ba9948120f49… |
| 2 | Student (desktop) | yes (★★★ at w=3) | 25.1 | ba9948120f49… → ba9948120f49… |
| 3 | Researcher (desktop) | yes; reproduced bit-for-bit, but the site's verdict is wrong (D1) | 38.0 | ba9948120f49… → ba9948120f49… |
| 4 | ROS developer (desktop) | yes, with friction | 25.6 | ba9948120f49… → ba9948120f49… |
| 5 | Phone-only visitor (emulated phone, portrait) | yes (★★★ on the phone) | 25.3 | ba9948120f49… → ba9948120f49… |

## 1. Kid (emulated phone, landscape)
| t (s) | Action / observation |
|---|---|
| 0 | Home page loads. |
| 3.7 | Taps the **Play** card. |
| 4.5 | ▶ PLAY appears. Loading tip: "The magenta line is the plan COCO's planner found." |
| 6.6 | Taps **▶ PLAY**. |
| 10.0 | Tutorial 1/4: "Drag to drive". |
| 10.1 | Thumb-drags forward. COCO drives at 0.50 m/s and the card advances by itself. |
| 15.9 | Card 2/4 → NEXT. |
| 19.2 | Card 4/4 → NEXT. |
| 22.6 | Taps **AUTO**: "Set a goal on the map first". |
| 23.3 | Taps the round map. |
| 25.4 | Taps a point about 4 m ahead: "Goal set: tap GO or AUTO". |
| 26.6 | Taps **GO**. COCO drives along a magenta line. |
| 33.7 | COCO stops. |
| **36.7** | **Toast "Forklift ahead!" (first aha).** The obstacle on screen, and in the log line "walker_…", is a walker, not a forklift (D2). |
| 39.8 | COCO resumes. |
| **48.8** | **"AUTO: waiting for the forklift"** plus "WARN local_controller: forklift_east_west in the path ahead: holding". This is the first correctly named cause. |
| 61.9 | COCO is at its goal and switches to IDLE, with no "arrived" message (D7). Toast: "The walker stopped for COCO". |
| 77 | Taps AUTO: no response. |
| 81 | Taps the MODEL chip. Its popover is partly under the STOP button (D3). |
| 85 | Taps SIM: RViz-style frames. |
| 88 | Help says "press N to restart" on a phone (D9). |

Outcome: the kid found fun, made COCO act, and learned that COCO waits when something is in its path. The first message named the wrong cause. Finished without help: yes.

## 2. Student (desktop)
| t (s) | Action / observation |
|---|---|
| 0 | Home page loads. |
| 3.8 | Clicks Explore concepts. |
| 7.1 | Opens Path planning. |
| 11.7–14.8 | Dijkstra "checked 112 places. Route cost: 20.00"; A* "checked 21 places". The effect is shown but the page never says why (D14). |
| 18.4 | Clicks Open the lesson. |
| 22.5 | Predict: picks "A*'s: it is guided towards the goal". |
| **25.1** | **Feedback (first aha):** "Being guided changes how MUCH A* searches, not what it finds. With a heuristic that never overestimates, A* returns an optimal path -- the same cost as Dijkstra's." |
| 28.6 | Observe opens the Workbench in a new tab and runs by itself: 6 of 6 runs. |
| 42.6 | Explain gives a real explanation (g + h, admissible heuristic). |
| 61.5 | Try: w = 1.5 → Not yet 15/16 (0.633× expansions; check took 7.9 s, including Python start-up). |
| 76.2 | w = 2 → Not yet (0.532×). |
| 88.4 | w = 3 → **Passed 16/16 ★★★** (check took 5.3 s). |
| 94.2 | Row p3: weighted A*'s path is shorter than "optimal" A*'s, unexplained (D6). |
| 99.8 | My progress shows ★★★. |

Finished without help: yes.

## 3. Researcher (desktop)
| t (s) | Action / observation |
|---|---|
| 0 | Home page loads. |
| 3.2 | Clicks Research. |
| 6.4 | Picks "Do A* and Dijkstra find paths with the same cost?". No presets are offered for this question. |
| 7.9 | Clicks Run (100 runs on fixed map `coco_depot_v1`, world sha256 1f912fcd…). |
| **38.0** | **Finished in 28.6 s (first aha).** Expansions: A* median 12105 against Dijkstra 67902; 50/50 succeeded each, with Wilson intervals. |
| 38.1 | "Failures only": "Every run met the success condition". The page states its limits (MODEL counts; wall-time compute; rejected scenario draws reported). |
| 39.6 | Verify: "10 randomly chosen run(s) re-run; every hash chain and count matches." |
| 41.7 | The answer paragraph reports a significant difference for a 1.4211e-14 difference (D1). |
| 41.7 | Export zip: spec.json, results.csv, summary.json, runs.jsonl, manifest.json; digest aa39998dd37a51b5…. |
| 42.9 | **New fresh context:** Research → Build your own experiment → Edit as JSON. |
| 51.5 | Pastes the exported spec.json (the one action that used the exported file; no URL typed) → Apply → Run 100 runs. |
| 83.6 | Re-export: **identical digest** aa39998dd37a51b5ec2739daee1fd12735d1086f3c58a0ac16b2e92e9d02fbd2, identical spec_sha256, 0 of 100 rows differ apart from compute_ms. |

Also seen: choosing "Does A* check fewer places than Dijkstra?" yields a result and export titled "Is A* always faster than Dijkstra?" (D5).

Finished without help: yes. Reproducibility is genuinely strong.

## 4. ROS developer (desktop, no Docker)
| t (s) | Action / observation |
|---|---|
| 0 | Home page loads. |
| 3.2 | Clicks Connect ROS 2. A **LIVE** badge shows while the page says "not connected" (D10). There is a Docker checklist with a `docker run` command; the scheduled demo is offline. |
| 8.3 | Clicks "Connect my ROS 2 robot": "Open a Foxglove Bridge on your ROS 2 network." No command, and the Connect control is an unstyled 24 px button (D4). |
| 19.0 | FAQ: "MODEL is the browser model. STACK is data recorded from ROS 2 in Gazebo. LIVE comes over a connection from a ROS 2 process that is running now." |
| **25.6** | **Research → Model vs ROS 2 (first aha):** "'Model only' = the model succeeds where ROS 2 fails (the model is optimistic)". Suite names say 50, 100 or 30, but the rows show n = 20 (D12). |
| 30.6 | Studio → **Export as ROS 2 package** → `coco_user_planner_astar.zip`: ament_python package with package.xml, setup.py, node.py, launch file, BT XML and a good README. |

Two limits on the starter package:
- **It does not stand alone.** It depends on `coco_lab`, `gazebo_models` and `custom_teleop`, so it needs COCO's own overlay.
- **It was not built.** Only its structure was inspected.

Finished without help: yes, with friction.

## 5. Phone-only visitor (emulated phone, portrait)
| t (s) | Action / observation |
|---|---|
| 0 | Home page loads. No horizontal overflow. |
| 3.3 | Taps Explore concepts. |
| 7.1 | Taps Path planning. Grid cells are 24.25 px. |
| 9.7–13.7 | Dijkstra 112 places, A* 21 places. |
| 13.7 | Taps three squares to build a wall on the route. |
| 16.6 | The route visibly moves, but the line still reads "A* checked 21 places. Route cost: 20.00" (D14). |
| 16.6 | Taps Open the lesson. |
| 22.3 | Predict: taps "It depends on the map". |
| **25.3** | **Feedback (first aha):** "It would depend on the map only if the heuristic could overestimate. COCO's never does…" |
| 25–41 | Next → Observe → Explain; the figure fits. |
| 41.0 | Finger-drags the slider to w = 3. |
| 42.3 | Taps Check. |
| 52.7 | **Passed 16/16 ★★★** (check took 9.4 s). The table scrolls sideways inside its own box. |

Layout notes:
- No page-level horizontal overflow on any screen.
- Text links are 19 px tall (D13).
- The header wraps to three rows (D15).

Finished without help: yes.

## Defects (sorted by severity)

**D1 (P1), researcher and student: significance reported for floating-point noise.**
- Defect: "significant difference (p = 0.000061035)", effect size 1, for a cost difference of 1.4211e-14 with identical medians and IQRs. The answer to the same-cost question is wrong and contradicts Learn's TESTED claim.
- Reproduce (desktop): Research card → choose "Do A* and Dijkstra find paths with the same cost?" → Run this experiment → read the paragraph under the question.
- Screenshots: `x24_verdict_paragraph.png`, `v3_researcher_17_verify.jpg`.

**D2 (P2), kid: Play names the wrong obstacle.**
- Defect: toast "Forklift ahead!" while the obstacle is a walker; the log reads "WARN local_controller: walker_…".
- Reproduce (phone landscape): Play → ▶ PLAY → NEXT through the tutorial → tap the map about 70 px above COCO → GO → wait 7–10 s. Actors move on a schedule, so the timing may vary.
- Screenshot: `v1_kid_30_forklift_ahead.jpg`.

**D3 (P2), kid: STOP button covers an explanation.**
- Defect: on landscape phone, the "What is real here" popover is overlapped by the STOP button (68×68 px), hiding part of the text.
- Reproduce: Play → ▶ PLAY → tap the "MODEL · kinematic" chip.
- Screenshot: `v1_kid_51_chip_popover.jpg`.

**D4 (P2), ROS developer: no bridge instructions.**
- Defect: the own-robot page gives no Foxglove Bridge install or launch command, and the Connect control is unstyled at 24 px.
- Reproduce: Connect ROS 2 → Connect my ROS 2 robot.
- Screenshot: `v4_rosdev_07_own_robot.jpg`.

**D5 (P2), researcher: the export carries the wrong hypothesis.**
- Defect: the question "Does A* check fewer places than Dijkstra?" produces a result and exported spec.json titled "Is A* always faster than Dijkstra?".
- Reproduce: Research → default question → Quick · 20 runs → Run.
- Evidence: `x18_res_00_result.jpg`, `x22_unz/*/spec.json`.

**D6 (P2), student: "optimal" path beaten without explanation.**
- Defect: the Check table shows weighted A*'s path shorter than A*'s "optimal" path ("23.87 is 0.9897x the A*'s 24.12"), unexplained. The grader measures length; optimality is about cost.
- Reproduce: Learn → Try → w = 3 → Check → row public p3.
- Screenshot: `v2_student_46_check_w3.jpg`.

**P3 polish items:**
- **D7, kid:** no "Arrived" feedback. COCO silently switches to IDLE and AUTO then does nothing (`v1_kid_49_after_auto_again.jpg`).
- **D8, kid:** "Choose a goal" links to the home page; the home Play card skips the game chooser and Challenges (`x09_menus_00_choose.jpg`).
- **D9, kid on phone:** help says "In a model run, press N to restart." (`v1_kid_57_help.jpg`).
- **D10, ROS developer:** the LIVE badge shows on Connect pages while not connected (`v4_rosdev_04_connect.jpg`).
- **D11, all:** the "MODEL · kinematic" badge appears on pure grid-search pages (`v2_student_05_concept.jpg`).
- **D12, ROS developer and researcher:** Model vs ROS 2 suite names (-50, -100, -30) do not match the n = 20 rows (`v4_rosdev_18_gap.jpg`).
- **D13, phone:** text links are 19 px tall: "Open the lesson", "Play Free Drive", "← All concepts" and others (`v5_phone_07_concept.jpg`).
- **D14, student and phone:** the concept page gives no cause sentence, and a drawn wall moves the route while the numbers stay the same (`v5_phone_16_wall.jpg`).
- **D15, phone:** the portrait header wraps to three rows (about 200 of 915 px).
- **D16, student:** double hyphens instead of dashes in Learn copy.
- **D17, kid:** the Beat the planner result is a developer table ("cost ratio", "astar expansions", "Result hash eb28e4739e10", raw "docs/v2/CHALLENGES.md"). The rule "darker is worse" is shown on yellow and blue fields (`x14_btp3_01_scored.jpg`).

## Wording a 14-year-old would trip on (quoted exactly)
- "💡 Tap SIM to see the same moment as RViz would draw it: TF frames, LaserScan, costmaps, the plan."
- "INFO cmd_vel_arbiter: passing navigation (/cmd_vel_nav)"
- "WARN local_controller: forklift_east_west in the path ahead: holding"
- "/cmd_vel v 0.30 ω 0.00 · /odom x … θ … · sim …"
- "MODEL · kinematic" and "planar kinematics with the robot's real speed and acceleration limits, its real LiDAR geometry"
- "MODEL · MoveIt-style. Grasp Assist decides each pick from COCO's own reach envelope and gripper limits."
- "SIM · RViz-style view of the browser model"
- "Shortest path, guided by the distance still to go (octile)."
- "RACE NAV2 · A RECORDED ROS 2 RUN IN GAZEBO"
- "☆☆☆ · Set your first best"
- "★☆☆ cost ratio: 1.2082", "astar expansions … (counted, not timed)", "Result hash eb28e4739e10"
- "Neither: with a heuristic that never overestimates they cost exactly the same"
- "Show a hint: a nudge (recorded: 2 stars)"
- "Grade digest 944ea87536f641df…"
- "In a model run, press N to restart." (on a phone)

## Claims not checked, or that overreach MODEL / STACK / LIVE
- **Learn "In ROS 2", labelled MEASURED:** "On COCO's real costmap, Smac's raw search cost equalled coco_lab's optimum in all 36 comparable pairs, and A* returned Dijkstra's optimum in 50 of 50." Not checked. "Real costmap" overreaches: it is a Gazebo simulation (STACK).
- **Learn Explain, labelled TESTED:** "A* returns exactly Dijkstra's cost, on every map the property tests generate." The CI tests were not checked, and the live Research verdict (D1) contradicts it.
- **"What is real here":** "the robot's real speed and acceleration limits, its real LiDAR geometry" sits next to "No physical robot exists". "Real" overreaches the MODEL label.
- **Model vs ROS 2 tables:** STACK recordings, not re-runnable without Docker or Gazebo.
- **Starter package README:** "Path A is checked on every build of COCO's image (CI builds this package…)". Not checked.
- **Learn:** "No account, no analytics, no tracking." Network traffic was not audited.
- **Workbench estimate:** "About 7 seconds on the reference laptop" (the Quick run took about 5 s here).
- **Live:** "Live Stack (simulated) … runs during scheduled demos". No demo was scheduled.
- **The LIVE label** shows on disconnected pages (D10).
- **Verified rather than taken on trust:** Verify's "every hash chain and count matches" agrees with my fresh-context reproduction (identical digest). The lesson grader agreed with its own printed thresholds in 4 of 4 checks.

## Three changes that would most help a curious first-time visitor
1. **Make Play's "why" messages true and kid-sized.**
   - Name the obstacle actually seen ("Someone is crossing: COCO waits") instead of a wrong "Forklift ahead!" (D2).
   - Say "Arrived!" at the goal (D7).
   - Move the `/cmd_vel`, `/odom` and `INFO cmd_vel_arbiter` lines into SIM view or behind a toggle.
2. **Put one cause sentence next to every number in Explore concepts,** for example "A* checked 21 places instead of 112 because it tries squares closer to the goal first". Make the visitor's own edits visibly change the numbers (D14).
3. **Make Play open the game chooser** with Beat the planner and Challenges up front, and make "Choose a goal" open it instead of the home page (D8). Rewrite the challenge result as a plain sentence instead of a hash-and-ratio table (D17).

For researchers, the most important single fix is D1: treat cost differences below a numerical tolerance as ties before running the paired test.
