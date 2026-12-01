# COCO Lab: independent audit of the live site

*Committed copy (V3): the report is the independent auditor's, unedited; the 33 screenshots it cites are kept as compressed JPEG copies in [audit1/](audit1/) (the full set of PNGs stayed on the laptop).*

- **Site:** https://gauthamcodes.github.io/coco-labs/ (build meta `coco-build` e69fe506…), audited 2026-12-01 between 04:30 and 05:45 IST.
- **Method:** I used only the live site and the files it links to on GitHub. Playwright drove headless Chromium (bundled build) with the shell of a first-time visitor: a fresh context every run, no storage, no cookies.
- **Sizes:** desktop 1280×900. **Emulated phone:** 412×915 (portrait) and 915×412 (landscape), DPR 2.625, isMobile and hasTouch on, an Android Chrome user agent.
- **Throttling not applied:** I did not apply CPU or network throttling. The emulated-phone times therefore reflect this laptop's CPU and network. They are not phone times.
- **Renderer:** WebGL ran on ANGLE (NVIDIA GeForce RTX 4050 Laptop GPU, OpenGL ES 3.2), driver 580.178.04. The first runs used SwiftShader and were 3–5× slower. I discarded them for timing.
- **Power:** AC online, power profile `balanced`. I did not change it.
- **Docker:** `ghcr.io/gauthamcodes/coco-ros2:latest` (digest sha256:38209d56…), pulled once because the site tells visitors to run it.
- **Files:** scripts, downloads and evidence copies are in this folder. Screenshots are in `screenshots/`.

## Time per persona (scripted, wall clock from first page load)

These numbers are script times. The script does not pause to read. "Reached" says what counted.

| Persona / goal | Desktop | Emulated phone landscape | Emulated phone portrait |
|---|---|---|---|
| 1. First-time visitor: from home to COCO moving under my control (in-game PLAY pressed, `/odom x` > 0.05 m) | **6.6 s**. Home tiles at 0.4 s; 5.8 s waiting for "COCO is awake" | **6.9 s**. I had to press SKIP on the tutorial first, because dragging did not drive (A-P0-3) | **Not reached.** The "Rotate your phone" gate blocks play; "PLAY IN LANDSCAPE" did not lift it in emulation (A-P1-1) |
| 2a. Student, Explorer track, Module 1 "A* against Dijkstra": all steps done, Check "Passed 16 of 16 ★★★", progress "1 of 20" | **23.3 s** (includes one failed Try at w=2, then w=3 passed) | **23.7 s** | **23.0 s** |
| 2b. Student, Builder "Write A*'s heuristic": octile heuristic typed, "Passed 12 of 12 ★★★" | **18.3 s** (the check itself took 15.7 s; the first check starts Python) | not run | **18.1 s** |
| 3. Researcher: experiment on depot-nav-100 (A* vs Dijkstra, 200 runs) → finished → link copied → zip exported → reproduced from link in a fresh context ("Reproduced exactly") | run finished 40.7 s; link 42.9 s; export 43.0 s; **reproduced 95.8 s** (re-run took 52.8 s) | run 81.7 s; export 84.2 s; reproduced 171.5 s. The page uses 2 workers on the mobile UA. I did not capture the landscape "Reproduced exactly" text, because my output was truncated | run 81.6 s; export 84.1 s; **reproduced 168.7 s**, "Reproduced exactly" seen |
| 3. Notebook | The Datasets tab links the `.ipynb` on GitHub (HTTP 200). I ran its code cells offline against my own export, with only the export path edited: checksums matched; "summary.json reproduced … largest relative difference 0.00e+00"; 3 figures | — | — |
| 4a. ROS developer: Studio → "Export as ROS 2 package" (zip downloaded) | **7.9 s** | **9.6 s** | **11.9 s** |
| 4b. Docker → Connect to ROS 2 → drive, goal, STOP | Pull 7 min 42 s (0.894 GB compressed); container READY ~35 s after start; Connect 0.2–0.3 s; drive, goal + GO (Nav2 drove) and STOP mid-motion all **reached** | Connect and stick drive reached; STOP reached; **goal not reached**: tapping the floor set no goal; AUTO said "Set a goal on the map first" | **Not reached** (same rotate gate as persona 1) |
| 4c. World editor: wall + goal → "Download as ROS 2 package" | **10.0 s** | **7.5 s** (after scrolling: tools and canvas do not fit together) | **8.3 s** |

## Defects

### P0: broken or misleading

**A-P0-1: Course claim "Nav2 drove it … to 60 of 60 goals" is contradicted by its own evidence**
- Persona and size: Student, all sizes.
- URL: `?view=learn&lesson=write-the-heuristic&step=ros2`
- Steps: open the Builder lesson and go to step 6, "In real ROS 2".
- The page says: *"R2 exported the A* starter and Nav2 drove it in Gazebo to 60 of 60 goals"*. The evidence card repeats it: *"60 of 60 goals reached"*.
- The linked evidence, [docs/v2/r2/R2_RESULTS.md](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r2/R2_RESULTS.md) line 136, says *"**60/60** plans; drives 4/5"*. That is 60 ComputePathToPose plans and 4 of 5 driven goals.
- The site's own Studio panel says the same as the evidence: "plans found 60/60 … driven to the goal 4/5".
- Expected: the claim matches the evidence. What happened: 60/60 plans is presented as 60/60 goals reached.
- Screenshot: `p2b_desktop_write-the-heuristic_ros2.png`; compare [`p4_studio_desktop_full`](audit1/p4_studio_desktop_full.jpg).

**A-P0-2: The LIVE result panel reports "0.00 m driven … stopped" while Nav2 is driving COCO**
- Persona and size: ROS dev, desktop (container running).
- URL: `?view=play&game=free&world=depot`
- Steps: Connect to ROS 2 with the control code → click the floor ("Goal set: tap GO or AUTO") → GO.
- What happened: within 0.9 s of GO the "MODEL vs LIVE same goal, same start" panel showed *"LIVE · Nav2 (RPP) in Gazebo: 0.00 m driven, 0.1 s (sim), stopped"*. Over the same seconds the HUD showed `/cmd_vel v 0.27–0.29` and `/odom x` going 1.88 → 2.16 m, and rosout said "passing navigation (/cmd_vel_nav)".
- The panel never updated. I reproduced this 3 times; the MODEL line said "0.34 m driven, 1.8 s, succeeded".
- Expected: the LIVE line reports what the stack did.
- Screenshots: [`p4goal_desktop_03b_before_stop`](audit1/p4goal_desktop_03b_before_stop.jpg), [`p4goal_desktop_stopmid_03b_before_stop`](audit1/p4goal_desktop_stopmid_03b_before_stop.jpg).

**A-P0-3: On the emulated phone, doing what the first tutorial card says does not drive COCO**
- Persona and size: first-time visitor, emulated phone landscape.
- URL: `?view=play&game=fetch_rush&seed=1`
- Steps: PLAY → card "1 / 4 Drag to drive: Put your left thumb anywhere on the left half and drag" → drag on the left half.
- What happened: `/cmd_vel` and `/odom` stayed at 0.00 through two separate drags of 3 s each, and the card stayed on 1 / 4.
- After pressing SKIP, the same touch drag drove at 0.50 m/s (odom 0 → 1.89 m).
- The game clock kept counting while the card was up (5:31 → 5:25).
- Caveat: these are touches dispatched through Chrome DevTools in emulation, not a real touchscreen.
- Screenshots: [`p1_landscape_06b_touch_drive_with_tutorial`](audit1/p1_landscape_06b_touch_drive_with_tutorial.jpg) (blocked), [`p1_landscape_06_touch_drive_holding`](audit1/p1_landscape_06_touch_drive_holding.jpg) (after SKIP).

**A-P0-4: Live Stack page default URL does not match the site's own Docker command**
- Persona and size: ROS dev, desktop.
- URL: `?view=live` (linked from About as "Live Stack (simulated)").
- Steps: with the container started exactly as the site says (`-p 8765:8765 -p 8766:8766`), press Connect.
- What happened: the default Server is `ws://localhost:8080/ws`, which gave "offline … no answer from http://localhost:8080/healthz". The page points to the "Docker quickstart", whose only command exposes 8765/8766.
- It worked only after I typed `ws://localhost:8766/ws`, which no visible text on this page tells you (connected, telemetry 5.0 Hz). `ws://localhost:8765` did not connect.
- The Play → Free Drive "Connect to ROS 2" sheet uses 8765 and works.
- Screenshots: [`p4_live_page_default_url`](audit1/p4_live_page_default_url.jpg), [`p4_live_page_ws_localhost_8766_ws`](audit1/p4_live_page_ws_localhost_8766_ws.jpg).

### P1: confusing or ugly

**A-P1-1: Play is portrait-blocked on the emulated phone**
- Persona and size: first-time visitor and ROS dev, emulated portrait.
- Every game shows "Rotate your phone" with "▶ PLAY IN LANDSCAPE". In emulation the tap does not remove the gate, and there is no "play in portrait" option.
- The game had already started behind the gate: the clock read 5:28.
- A real Android phone may rotate on that tap (orientation lock); I could not check this.
- Screenshots: [`p1_portrait_04_awake`](audit1/p1_portrait_04_awake.jpg), [`p1_portrait_04a_after_landscape_tap`](audit1/p1_portrait_04a_after_landscape_tap.jpg).

**A-P1-2: The Studio package README assumes the author's private paths**
- Persona and size: ROS dev, all sizes.
- In the exported `coco_user_planner_astar/README.md` the first command is `cd ~/coco_labs_ws/src/coco-labs && scripts/build_overlay.sh ~/coco_lab_ws`. There is no clone step.
- The world-editor package README, by contrast, starts with `git clone …`.

**A-P1-3: The Studio package cannot run in "COCO's image"**
- Persona and size: ROS dev, all sizes.
- Every node in the export imports `coco_lab` (`from coco_lab import api`), and `package.xml` exec-depends on it.
- In `ghcr.io/gauthamcodes/coco-ros2`, `python3 -c "import coco_lab"` gives `ModuleNotFoundError`. `ros2 pkg list` shows coco_config, coco_sim, custom_teleop and gazebo_models, but no coco_lab.
- The world package README says its path A works "In COCO's image (nothing else to install)" and tells you to put the Studio package beside it.
- I did not run a launch; the import test is what failed.

**A-P1-4: In landscape the Connect to ROS 2 sheet covers the controls and the floor**
- Persona and size: ROS dev, emulated landscape.
- The sheet covers the CAM, AUTO and GRAB controls, runs past the bottom of the screen, and scrolls the page: the top bar is cut and a black band appears.
- After closing it, tapping the floor set no goal, and AUTO said "Set a goal on the map first". The site never says how to set a goal by touch.
- Screenshots: [`p4goal_landscape_02_goal_set`](audit1/p4goal_landscape_02_goal_set.jpg), [`p4goal_landscape_c_02b_after_auto`](audit1/p4goal_landscape_c_02b_after_auto.jpg).

**A-P1-5: Benchmarks tab is stale and contradicts the evidence and other pages**
- Persona and size: researcher, desktop.
- URL: `?view=workbench&tab=benchmarks`
- The tab is titled "COCO-Bench v0 · a draft for R3" and says under depot-nav-100: *"No Gazebo + Nav2 recording exists for these scenarios yet (recording them is R3 work)"*.
- Against that:
  - [R2_RESULTS.md](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r2/R2_RESULTS.md) line 136 records "20 depot-nav-100 scenarios × 3 sessions" in Gazebo.
  - [R3_RESULTS.md](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r3/R3_RESULTS.md) line 22 describes "COCO-Bench v1 … 12 frozen suites" and Gazebo planning runs.
  - About's citation and "Reproduce this paper" say "COCO-Bench v1 baseline: depot-nav-100". The experiment's suite selector shows "depot-nav-100 v0" under the title "COCO-Bench v1 baseline".
  - The World list has "COCO Depot, cluttered (COCO-Bench v1)", yet only v0 suites are offered.
- Screenshots: [`p3_desktop_01_bench_depot_nav_100`](audit1/p3_desktop_01_bench_depot_nav_100.jpg), [`misc_reproduce_paper`](audit1/misc_reproduce_paper.jpg).

**A-P1-6: Medians and IQRs mix thousands separators inside one cell**
- Persona and size: researcher, desktop.
- In Benchmarks and the experiment results you see `68520 [43,186, 85830]`, `12870 [4,060, 22320]` and `1,651 [427.5, 6,340]`. Inside a bracket that already uses ", " as its separator, "43,186" reads as two numbers.
- Screenshots: [`p3_benchmarks_desktop_full`](audit1/p3_benchmarks_desktop_full.jpg), [`p3_desktop_05_results`](audit1/p3_desktop_05_results.jpg).

**A-P1-7: Internal milestone names leak into visitor text**
- All personas, all sizes.
- Examples:
  - The Play card title "**M5** Challenges".
  - "R2 exported…", "In R3…", "R1's statistics", "an R1 experiment run" in the LIVE panel.
  - "a draft for R3".
  - Datasets: "*The links point at the repository's main branch, so they work once R1 is merged.*" This is stale: the links return 200.
  - Recordings filter "Recorded real runs (Phase 1C)".
  - The package description "generated by COCO Lab R2".
  - "G2.9's scenario rule" in the container log and the world package README.
- Screenshots: [`view_play_desktop`](audit1/view_play_desktop.jpg), [`p3_datasets_desktop_full`](audit1/p3_datasets_desktop_full.jpg).

**A-P1-8: The home page undercounts the course**
- Persona and size: student, all sizes.
- The home LEARN tile says "Seven questions, guided". The Learn page says "Ten modules", "MODULE 1 OF 10" and "0 of 20 lessons".
- Screenshots: [`home_desktop`](audit1/home_desktop.jpg), [`view_learn_desktop`](audit1/view_learn_desktop.jpg).

**A-P1-9: Four different navigation systems and two visual styles**
- All personas, all sizes.
- The four navigation systems:
  - **Home:** no nav; only ⚙ ⓘ ?.
  - **Learn, Compare, Workbench:** "Play · Learn · Compare · Workbench".
  - **Play:** only a back arrow.
  - **Live:** "Play · Free roam · Compare · About", where "Play · Free roam" goes to `?view=arena`.
  - **Fleet:** "Compare planners · Free Drive · Workbench" buttons.
- Live and Fleet also use an older style: native grey selects and buttons, underlined links.
- About (and the What is real here panel's REMOTE line) send you to "Research" / "About › Live". There is no Research item; the recordings page is "Workbench › Recordings" at `?view=research`, titled "WORKBENCH · RECORDINGS".
- Screenshots: [`view_live_desktop`](audit1/view_live_desktop.jpg), [`view_fleet_desktop`](audit1/view_fleet_desktop.jpg), [`view_play_desktop`](audit1/view_play_desktop.jpg).

**A-P1-10: The meta description claims a real robot**
- All personas (search engines and link previews).
- `<meta name="description">` says *"…on a real ROS 2 robot's maps."* The site says "No physical COCO robot exists".

**A-P1-11: Course claim "the same A* file reached 77 of 80" does not match its evidence**
- Persona and size: student.
- URL: `?view=learn&lesson=write-the-heuristic&step=ros2`
- The page says "the same A* file reached 77 of 80". [R3_RESULTS.md](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r3/R3_RESULTS.md) line 64 and [r35/README.md](https://github.com/GauthamCodes/coco-labs/blob/main/docs/v2/r3/data/r35/README.md) line 16 say it "agrees with its ROS 2 node on 77/80 scenarios". Agreeing with the node is not the same as reaching the goal.

**A-P1-12: Compare on emulated portrait cuts off the B pane's metrics**
- The B (Dijkstra) metric card is cut at the right edge ("4.0 pat…", "0.2…").
- Screenshot: [`view_compare_portrait`](audit1/view_compare_portrait.jpg).

**A-P1-13: The Docker quickstart contradicts itself and the image**
- Persona: ROS dev.
- [docs/DOCKER.md](https://github.com/GauthamCodes/coco-labs/blob/main/docs/DOCKER.md) has a heading "Status: authored, not runtime-tested" directly above "built and driven, measured" sections.
- It says "the Depot's actors are not driven". The container's log said "actors: driven by the G2.9 scenario rule".
- It never explains how to connect the website. That text exists only in the Play sheet.

**A-P1-14: Studio page overflows sideways on emulated portrait**
- Persona and size: ROS dev, emulated portrait.
- URL: `?view=workbench&tab=studio`
- `scrollWidth` is 421 px on a 412 px viewport, so the page scrolls sideways by 9 px.
- Screenshot: [`p4_portrait_01_studio`](audit1/p4_portrait_01_studio.jpg).

**A-P1-15: The Challenges card's link is broken when opened directly**
- Persona and size: first-time visitor, all sizes.
- The card's `href` is `?view=play&c=`. Opening it in a new tab, sharing it, or reloading it shows only "Share link refused: Invalid c link field".
- A normal click works, because a script goes to `&list=challenges`.
- Screenshot: [`misc_challenges`](audit1/misc_challenges.jpg).

### P2: polish

- **A-P2-1: Touch wording on desktop** (first-time visitor, desktop). The tutorial says "Put your left thumb anywhere on the left half and drag" and "Tap GRAB". "DRAG TO LOOK AROUND WHILE COCO WAKES UP" stays on screen after "COCO IS AWAKE". Screenshot: [`p1_desktop_04b_playing`](audit1/p1_desktop_04b_playing.jpg).
- **A-P2-2: Escape does not close "What is real here"** (home, desktop). The popover stays open. It also lists only MODEL, STACK, REMOTE and HARDWARE, while About lists 7 classes. Screenshot: [`p1_desktop_09_tagline_info`](audit1/p1_desktop_09_tagline_info.jpg).
- **A-P2-3: Game chooser cut off on the edges** (Play chooser).
  - Desktop: the right-hand card is cut ("Lost &") with no scroll cue.
  - Emulated portrait: the "NEW · DEPOT" kicker is clipped, colour chips are cut ("GREEN · 24", "YELLOW · 32"), and about a quarter of the screen above is empty.
  - Screenshots: [`view_play_desktop`](audit1/view_play_desktop.jpg), [`p1_portrait_02_chooser`](audit1/p1_portrait_02_chooser.jpg).
- **A-P2-4: Check results table** (Learn).
  - The "See it" column is empty in every row, and is clipped on emulated portrait.
  - "What was measured" uses raw ids ("path_length_m … the astar's", "the h0's").
  - Screenshots: [`p2_desktop_04_try_checked`](audit1/p2_desktop_04_try_checked.jpg), [`p2_portrait_05_check_w3`](audit1/p2_portrait_05_check_w3.jpg).
- **A-P2-5: The course's Observe link leaves the lesson** (Learn → Observe). "Run it in the Workbench" opens in the same tab, and the Workbench has no way back to the lesson.
- **A-P2-6: Spelling and labels differ between pages.**
  - "Localisation" (Workbench) vs "Localization" (Compare).
  - "Greedy best-first" vs "Greedy".
  - Recordings outcome filter mixes "success / succeeded", "failure / follow_failed" and "found".
  - Page titles: "Learn · COCO Lab" and "Workbench · COCO Lab", but "COCO Lab · Play"; About, Compare, Live, Research and Fleet are all plain "COCO Lab".
  - Citation author "Gautham" vs credits "Gautham Anil".
- **A-P2-7: Learn's "Guided tours" link is incomplete.** It is `?view=compare&tour=` with an empty tour parameter and lands on plain Compare. Screenshot: [`misc_guided_tours_link`](audit1/misc_guided_tours_link.jpg).
- **A-P2-8: World editor layout and empty-level check** (desktop and landscape).
  - The tool row starts at x=0 with no side gutter.
  - In emulated landscape the 462 px canvas is taller than the 412 px viewport, so tools and canvas never fit together.
  - With no goals, the check says "every goal is reachable".
  - Screenshots: [`p4_editor_desktop`](audit1/p4_editor_desktop.jpg), [`p4ed_landscape_01_edited`](audit1/p4ed_landscape_01_edited.jpg).
- **A-P2-9: Workbench form labels and disabled export** (researcher, desktop).
  - Some Workbench controls have no label: the per-algorithm select with "default (8) / 4 / 8" and its text input.
  - "Export with traces" is disabled with no reason given.
- **A-P2-10: LIVE panel overlaps the joystick** (ROS dev, desktop). The "MODEL vs LIVE" panel sits on top of the joystick; "WASD / ARROWS" shows through it. Screenshot: [`p4goal_desktop_03b_before_stop`](audit1/p4goal_desktop_03b_before_stop.jpg).
- **A-P2-11: Home tiles have no side gutter** (emulated portrait). They run edge to edge. Screenshot: [`p1_portrait_01_home`](audit1/p1_portrait_01_home.jpg).

## Inconsistencies between sections (summary)

- **Course size:** home "Seven questions" vs Learn "Ten modules / 20 lessons".
- **COCO-Bench version:** v0 (Benchmarks, suite picker) vs v1 (About citation, "Reproduce this paper" title, a World entry).
- **A* starter in Gazebo:** "60 of 60 goals" (Learn) vs "plans 60/60, driven 4/5" (Studio and the evidence).
- **Live connection port:** 8080 (Live Stack page) vs 8765/8766 (Play sheet and the Docker command).
- **Navigation and style:** four navigation schemes; Live and Fleet in an older style. "Research" is named in About but not in the nav; it is "Recordings" under Workbench.
- **Spelling and naming:** Localisation vs Localization; "Greedy best-first" vs "Greedy"; page title order.
- **Package READMEs:** world package (clone, Docker path) vs Studio package (author's local path, needs coco_lab, which the image lacks).

## Claims checked against linked evidence

| Claim on the site | Evidence | Verdict |
|---|---|---|
| "On COCO's real costmap, Smac's raw search cost equalled coco_lab's optimum in all 36 comparable pairs, and A* returned Dijkstra's optimum in 50 of 50" (Learn, A* vs Dijkstra, step 6) | [conformance.json](https://github.com/GauthamCodes/coco-labs/blob/main/docs/data/lab1c/conformance/conformance.json): A* C1 cost == Dijkstra C1 cost on 50/50 pairs. Smac raw cost equals the optimum on exactly the 36 pairs with `endpoint_ok`; the other 14 end at a different cell | **Matches.** "Real costmap" means Gazebo's (the source topic is `/global_costmap/costmap_raw` from a gz launch) |
| "Nav2 drove it in Gazebo to 60 of 60 goals" | R2_RESULTS.md line 136: "60/60 plans; drives 4/5" | **Does not match** (A-P0-1) |
| "ROS 2 never found a path the model missed (0 of 480)" | R3_RESULTS.md line 64 | **Matches** |
| "the same A* file reached 77 of 80, median length ratio 1.001–1.008" | R3_RESULTS.md line 64: "agrees … on 77/80" | **Ratio matches; "reached" vs "agrees" differs** (A-P1-11) |
| Studio panel: plans 20/20 MODEL, 60/60 STACK, driven 4/5, stock 3/5 | R2_RESULTS.md line 136 | **Matches** |
| "No Gazebo + Nav2 recording exists for these scenarios yet" (depot-nav-100) | R2_RESULTS.md line 136; R3_RESULTS.md lines 22 and 64 | **Contradicted** (A-P1-5) |
| "Every experiment … gives the same counts on every run and every browser (hash-verified)" | My depot-nav-100 experiment gave digest a9b2af89… on desktop and both phone sizes; "Reproduced exactly" from the link; Verify re-ran 20 runs, all matching. "Reproduce this paper" gave e32dc88b… == the `d=` in its link | **Holds** for what I ran (Chromium only) |
| Benchmark reference A*/Dijkstra depot-nav-100 medians (12870 / 75900 expansions) | My own run produced the same medians | **Matches** |
| Datasets: "The notebook … recomputes the summary from results.csv, checks it against summary.json" | Ran it on my export: checksums match, largest difference 0.00e+00 | **Holds** |
| Docker sheet: "When it is ready its log prints CONTROL CODE"; "STOP always works" | Log printed `CONTROL CODE: ER7VWJS6`; READY about 35 s after `docker run`. STOP during Nav2 driving latched ("STOP latched: zero to the wheels") and `/cmd_vel` reached 0.00 within about 0.3 s | **Holds** |
| DOCKER.md: "the Depot's actors are not driven" | Container log: "actors: driven by the G2.9 scenario rule" | **Contradicted** (A-P1-13) |
| Learn: "Fully playable on a phone" (Explorer track) | Explorer lesson passed on emulated portrait and landscape | **Holds in emulation** |

## What I did not check, and why

- **Real phone:** none was used; every phone result here is emulation. I applied no CPU or network throttling.
- **Browsers:** Firefox and WebKit not tested; only Chromium. The real Local Network Access prompt was not seen: I granted the permission the way Allow would.
- **Colab:** not run, because it needs a Google sign-in. I ran the notebook's cells locally with pandas and matplotlib installed into this folder.
- **Exported packages in ROS 2:** neither the Studio nor the world package was built or launched; I only read them, and tested `import coco_lab` in the image.
- **Most of the course:** Researcher-track lessons, Modules 2–10, and Builder on emulated landscape.
- **Other pages:** Fleet runs, Compare tours, Leaderboard submissions, Recordings Case File content, the /v1 archive, the offline service worker.
- **Accessibility:** no screen reader or keyboard-only pass, beyond noting unlabelled controls.
- **Remaining claims:** the 165 recordings and the Learn fidelity numbers (1.2029×, 0.9986×) were not checked against evidence; there was no direct link next to them.
- **External links:** checked for HTTP status only (all 200), on about 450 unique links from 18 views. Their content was not read beyond the files cited above.

## Housekeeping

- The container `audit1-coco-ros2` was stopped and removed (`--rm`).
- **The pulled image `ghcr.io/gauthamcodes/coco-ros2:latest` (3.74 GB) is still on disk.** Free space on `/` is 8.2 GB (12 GB before the pull). Remove it with `docker rmi ghcr.io/gauthamcodes/coco-ros2:latest` if not wanted.
- The `pylib/` folder here (353 MB: pandas and matplotlib for the notebook) can be deleted.

## Summary

| Severity | Count |
|---|---|
| P0 (broken or misleading) | 4 |
| P1 (confusing or ugly) | 15 |
| P2 (polish) | 11 |
| **Total** | **30** |
