# COCO Lab: independent audit 2 (live site)

*Committed copy (V3): the report is the second independent auditor's (a fresh agent with only the live URL and the brief), unedited. The 21 screenshots it cites are in [audit2/](audit2/); its other screenshots, scripts and downloads stayed on the laptop. Fixes: [V3_STATUS.md](V3_STATUS.md) (re-audit rows) and [data/reaudit_fixes/](data/reaudit_fixes/).*

| | |
|---|---|
| Site | https://gauthamcodes.github.io/coco-labs/ |
| Build | `<meta name="coco-build">` = `4f1375f11c5ecf84038fdfaf116ba92bc99c080dce85b4cff2eee789da4c8a54` |
| Date / time | 2026-12-02, about 03:00–04:10 IST |
| Method | Scripted Playwright (Chromium HeadlessChrome 156.0.8078.4, headless), a fresh browser context with no storage for every run, as a first-time visitor. Timings are wall clock from the first `page.goto` of the home page. Scripts in `audit2/scripts/`, raw dumps in `audit2/dumps/`, downloads in `audit2/downloads/`, screenshots in `audit2/screenshots/` (JPEG q70). |
| Sizes | desktop 1280×900; emulated phone portrait 412×915 and landscape 915×412, DPR 2.625, `isMobile`, `hasTouch`, Android Chrome UA. Phone touch drags sent as CDP touch events. All phone results are **emulated**, not a real phone. |
| Renderer | `ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 4050 Laptop GPU/PCIe/SSE2, OpenGL 4.5.0)`, launched with `--enable-gpu --use-angle=gl --ignore-gpu-blocklist`; NVIDIA driver 580.178.04 |
| Power | `powerprofilesctl get` = balanced; `/sys/class/power_supply/AC*/online` = 1 (on AC). Not changed. No CPU or network throttling: **all times are this laptop's, not a phone's**. |
| Docker image | `ghcr.io/gauthamcodes/coco-ros2:latest`, image/digest `sha256:38209d568659f277a327a6135c5b0deeb270febf004a17f1f3378d6508bd5cc6` (already on disk; not pulled; `--pull never`). Run as the site says plus `-d --ulimit core=0 --name audit-ros2`; stopped (and auto-removed) afterwards. |
| Disk | `df -B1 /home` free: 8.29e9 at start, 8.24e9 at end (never under 8.0e9). |

## Time per persona

Times in seconds from first load of the home page (onboarding skipped with **Skip**). "Reached" is defined per row.

| Goal (what counted as reached) | Desktop 1280×900 | Emulated landscape 915×412 | Emulated portrait 412×915 |
|---|---|---|---|
| 1. First visit → COCO moving under my control (in-game ▶ PLAY pressed, HUD `/odom x` > 0.05 m while holding W / dragging the left half). Path: Skip → PLAY card → Free Drive "DEPOT" → wait for "COCO IS AWAKE" → ▶ PLAY → drive | **7.7** (PLAY enabled 6.9, pressed 7.0, x = 0.06 m at 7.7) | **8.0** (PLAY 6.9; x = 0.42 m at 8.0) | **8.5** (a "Rotate your phone" sheet appears; chose **Play in portrait** at 7.4; x = 0.22 m at 8.5). "▶ PLAY IN LANDSCAPE" in emulation stays on the rotate sheet (cannot rotate an emulator; not a defect). |
| 2a. Explorer, Module 1 "A* against Dijkstra": Predict (answered "Neither", feedback "Yes."), Observe, Explain, Try (w = 3), Check "Passed. 16 of 16 checks ★★★", In real ROS 2; My progress shows the lesson with ★★★ and Course shows "1 of 20 lessons passed." | **15.7** (check passed 13.9; progress 15.1; "1 of 20" 15.7) | **15.7** (passed 13.8) | **15.3** (passed 14.1; progress page ★★★ at 15.3) |
| 2b. Builder "Write A*'s heuristic": octile heuristic typed into the editor, **Check my code** → "Passed. 12 of 12 checks. ★★★" | **20.7** (first check ~17.5 s: Python start) | **21.1** | **20.8** |
| 3. Researcher: depot-nav-100, A* vs Dijkstra, 200 runs complete → Copy link → Export results (zip) → link opened in a fresh context shows "Reproduced exactly … (digest 637199ac68f3e433…)" | run done **55.5**, link 56.1, zip 56.2, reproduced **115.3** (same digest) | done 85.7, link 86.4, zip 86.4, reproduced **172.7** | done 86.7, link 87.3, zip 87.4, reproduced **173.7** |
| 4a. ROS dev: Workbench → Algorithm Studio → **Export as ROS 2 package** (zip `coco_user_planner_astar.zip` downloaded) | **6.3** | **7.5** | **6.2** |
| 4b. ROS dev LIVE: container already READY (measured once: `docker run` → log "READY" in **36.3 s**). Then: Play Free Drive → ▶ PLAY → plug → Connect to ROS 2 (code entered) → LIVE badge → drive (odom moved > 0.05 m) → floor click + **GO** (Nav2 moving, odom moved > 0.10 m, HUD "Nav2 (RPP)") → **STOP** mid-motion (v 0.19/0.25 → 0.00, 0.000 m drift over 2 s) | connected 11.8, drove 12.3, GO 15.9, Nav2 moving 17.4, STOP 18.5 → stopped | connected 11.1, drove 12.0, GO 15.5, Nav2 moving 19.6, STOP 20.8 → stopped | connected 11.0, drove 12.0, GO 15.4, Nav2 moving 16.9. **STOP not reachable: no visible STOP control in portrait** (R-P0-1); not reached |
| 4c. World editor: draw a wall (drag), place a goal, check says "every goal is reachable", **Download as ROS 2 package** (`coco_level_editor_my_level.zip`) | **7.0** | **6.6** | **6.5** |

Notes on the table:
- These are scripted lower bounds with known answers. For 2a a real student must find a weight: w = 1.2, 1.3, 1.5 and 2.0 each failed one or two hidden checks (e.g. w = 2: "15 of 16", hidden expansions 0.532× > 0.5×); w = 3 and 4 passed.
- 4b on desktop: the first attempt's GO/STOP failed because of my script's locators; the second attempt (same container) is the one timed above.
- The 6–7 s before ▶ PLAY is the model's wake-up (Worker, Pyodide, coco_lab, Arena) on this laptop.

## Defects

### P0 (broken or misleading)

**R-P0-1 · No STOP control in portrait Play (MODEL and LIVE).**
Persona 1 and 4b, emulated portrait. URL `?view=play&game=free&world=depot` → "Play in portrait" → ▶ PLAY.
Expected: the STOP button the site promises ("STOP always works, code or not" in the Connect sheet; guide: "Press SPACE or STOP at any time: STOP always wins").
Happened: both `button.g1-stop` elements have a 0×0 box in portrait; no STOP is visible or clickable. With LIVE connected and Nav2 driving after GO, the only stop path on a phone without a keyboard is absent. (Desktop and landscape show STOP and it stopped Nav2 within 0.4 s.)
Screenshots: `p1-portrait-moving.jpg`, `p4b-portrait-nav.jpg`, `p4b-portrait-connected.jpg`.

**R-P0-2 · Live Stack page labels a LIVE connection "MODEL · kinematic".**
Persona 4b, all sizes. URL `?view=live`, container running, press Connect.
Expected (onboarding: "every view says if it is the browser MODEL, a recorded STACK run, or your own LIVE stack"): a LIVE label.
Happened: page shows "connected to ws://localhost:8766/ws, telemetry 4.6 Hz … Health HEALTHY" and the only evidence badge on the page is the header's **MODEL · kinematic** (same badge also before connecting). Play's own LIVE view correctly switches to "LIVE · ROS 2 in Gazebo".
Screenshot: `live-page-connect.jpg`, `crawl-live-desktop.jpg`.

**R-P0-3 · Lesson claim "within 1e-15" is contradicted by its evidence.**
Persona 2a. URL `?view=learn&lesson=astar-vs-dijkstra&step=ros2`, first evidence card (MEASURED): "SmacPlanner2D's raw search cost equalled coco_lab's optimum (within 1e-15) in all 36 pairs".
Evidence `docs/RESULTS.md` › "COCO Lab Phase 1C": the pre-registered tolerance was 1e-4 (36/36 within it) and the relative gap was "max **1.08e-15**", i.e. above 1e-15. The claim overstates the precision; the evidence supports "within 1e-4" or "≤ 1.08e-15".
Screenshot: `lesson-astar-vs-dijkstra-desktop-step5.jpg`.

**R-P0-4 · Lesson presents "60 of 60 vs stock 42 of 60" as a comparison its evidence explicitly disclaims.**
Persona 2b. URL `?view=learn&lesson=write-the-heuristic&step=ros2`: "found a plan for 60 of 60 goals (stock Nav2's planner: 42 of 60); Nav2 then drove COCO to the goal in 4 of 5 (stock: 3 of 5)."
Evidence `docs/v2/r2/R2_RESULTS.md` (row: "stock Smac 42/60 (… Nav2 refuses a start/goal in inflated cost, COCO Lab snaps them — **a convention, not a better planner**)") and `docs/v2/r2/data/r27/README.md` ("Stated so the 60 vs 42 is not read as 'the starter beats Smac'"); R2_RESULTS decision row: stock "snapped 60/60". The numbers are correct; the lesson omits the caveat its evidence requires, so the reader is invited to the reading the evidence rules out. (The stock 3/5 drive also includes s061 = 208 NO_VALID_PATH, one of the same six.)
Screenshot: `lesson-write-the-heuristic-desktop-step5.jpg`.

### P1 (real obstacle for a persona)

**R-P1-1 · Unknown `?view=` values silently redirect to the v1 archive.**
All personas, desktop. `https://gauthamcodes.github.io/coco-labs/?view=nonexistent` → `/coco-labs/v1/?view=nonexistent`: the old v1 site (light theme, "COCO Lab search, replayed from evidence", Lab 1–5 tabs), with no "archive" banner and no link back to the current site. Expected: the current home page or a "not found" message. (Unknown `game=`, `lesson=`, `tab=` values are handled in place, e.g. "No lesson 'nosuch'.")
Screenshot: `bogus-_view_nonexistent.jpg`.

**R-P1-2 · STOP rules contradict each other between Play and the Live Stack page.**
Persona 4b. Play's Connect sheet: "STOP always works, code or not"; container log: "STOP needs no code". Live Stack page (`?view=live`) after Connect: "You are watching … Who holds control: nobody — enter the control code to drive" and the button reads **"STOP — driver only"**.
Screenshot: `live-page-connect.jpg`.

**R-P1-3 · Portrait Play HUD overlaps and clips.**
Persona 1 / 4b, portrait, Free Drive. The title "FREE DRIVE · DEPOT" is covered by the pause/plug/network buttons; CAM and AUTO overlap the speed gauge (and "STOPPED" overlaps AUTO); the `/cmd_vel … /odom …` line is cut at both screen edges; the INFO/WARN log box overlaps it; the LIVE banner "…CO's ROS 2 stack, running now. Tap or click the floor for a goal." is cut at both ends.
Screenshots: `p1-portrait-moving.jpg`, `p4b-portrait-connected.jpg`.

**R-P1-4 · In-game tutorial card covers the robot and the floor, and does not advance on desktop.**
Persona 1 / 4b. The "1 / 4 Drive with W A S D" card sits in the screen centre over COCO. On desktop it was still "1 / 4" after 3 s forward (≈1.5 m) plus 1 s turning, in GAME and in SIM. In landscape (LIVE) it had advanced to "2 / 4 Tap GRAB when the can glows" and my floor tap for a goal at 62 %/38 % of the screen hit the card, so no goal was set ("GO buttons: 0"); tapping at 75 %/55 % worked. The guide's step "Click (or tap) the floor and press GO" therefore fails where a visitor naturally taps, until SKIP is pressed.
Screenshots: `p1-desktop-moving.jpg`, `playsim-desktop-sim.jpg` (the landscape failing-tap screenshot was overwritten by the successful rerun).

**R-P1-5 · "What is real here" omits LIVE.**
Persona 1 / 4b, home → ⓘ "What is real here". It lists MODEL, STACK, REMOTE ("About › Live") and HARDWARE, but not **LIVE** (your own Docker stack), which the onboarding, About and the guide name as one of the three things every view can be. It also calls STACK "the real ROS 2 stack", while the Recordings page calls STACK recordings "simulations in Gazebo".
Screenshot: `home-btn-Whatisrealhere.jpg`.

### P2 (polish)

- **R-P2-1** Landscape onboarding: the dialog is translucent; the COCO·LAB title and tagline show through and sit under the Skip button. `onboard-landscape-1.jpg`.
- **R-P2-2** Page titles inconsistent: "COCO Lab" only on the Play game view, Challenges, `?view=arena`, World editor, Benchmarks, Leaderboard, Model vs ROS 2, Fleet, Datasets and `?view=fleet`; others use "X · COCO Lab" (Play, Learn, Compare, Workbench, Algorithm Studio, Recordings, Live Stack, About). `dumps/crawl.tsv`.
- **R-P2-3** Navigation is not one site map: home has no nav bar (only ⚙, ⓘ and an unlabeled "?" that opens About); Play chooser and games have only a back arrow; Learn's sub-nav "Guided tours" jumps to the Compare view; Workbench's "Recordings" tab is a separate view (`?view=research`) with a different heading style; `?view=arena` ("Inspect the full robot loop") is yet another layout under Compare; `?view=fleet` duplicates Workbench › Fleet. Three parallel teaching structures exist: Learn's 10 modules, Compare's "Guided tours" ("Six questions … Each mission…"), and Play's Challenges. `crawl-*-desktop.jpg`.
- **R-P2-4** Play chooser, portrait: the "NEW · DEPOT" kicker is cut off at the top of the Fetch Rush card, about 40 % of the first screen is empty, and Free Drive is off-screen in the horizontal carousel. Desktop: clicking the "Free Drive" title or card does nothing; only its "DEPOT"/"PROVING GROUND" chips are links. `crawl-play-portrait.jpg`.
- **R-P2-5** Compare, portrait: the "B · Dijkstra" pane label overlaps the map; no "3D view" button is visible in portrait. `crawl-compare-portrait.jpg`.
- **R-P2-6** Workbench › Fleet has no side gutter: text starts at x = 0 on desktop and phone, and the "Free Drive" toggle touches the right edge in portrait. In the 3D SIM, robots and frame labels are small and only two of four robots are in frame at the default camera. `fleet3d-portrait-3d.jpg`, `fleet3d-desktop-3d-later.jpg`.
- **R-P2-7** Lesson Check table, portrait: the last column ("See a failure") is cut off at the right edge. `p2a-portrait-check.jpg`.
- **R-P2-8** Code editor on phone: horizontally scrolled code shows through at the left of the line-number gutter. `p2b-portrait-typed.jpg`.
- **R-P2-9** Statistics are shown rounded to 4 significant figures with no indication: A* median expansions shown "12870 [4060–22320]" vs `summary.json` 12872.5 [4060–22323.75]; Dijkstra–A* Hodges–Lehmann shown 55920 / BFS–A* 54970 vs 54974.5 in the reference notebook output. `wb-run-desktop.jpg`.
- **R-P2-10** Evidence class wrong on one lesson card: "NavFn … use_astar = false by default … tolerance (0.5 m)" is labelled **MEASURED** ("A number from a committed run or measurement"), but its evidence `docs/v2/r4/SOURCES.md` › navfn is a source-code reading (marked VERIFIED there). The value itself is supported.
- **R-P2-11** "Real" vs "simulation" wording: Play cards say "RACE NAV2 · REAL ROS 2 RECORDING", Workbench says "real Gazebo + Nav2 recordings", Leaderboard says "STACK results (real ROS 2 in Gazebo + Nav2)", the Connect sheet says "COCO's real ROS 2 stack"; elsewhere the same evidence is "a simulation, not a physical robot". Not wrong, but the word "real" is applied to simulation recordings inconsistently.
- **R-P2-12** Settings › Key bindings says V = "Back to the follow camera"; in Play, V toggles GAME/SIM and the About guide line says "press V for the SIM view". `home-btn-Settings.jpg`.
- **R-P2-13** User guide drift: `docs/guide/student.md` says Observe uses "the Compare view replays both searches", but the lesson's Observe step links to the Workbench; it describes the Researcher track as "design an experiment and read its statistics" while Learn says "Write a whole algorithm, benchmark it, submit it to the leaderboard and run it in ROS 2".
- **R-P2-14** Benchmark versions are confusing: the Workbench suite selector offers "depot-nav-100 v0"; About's "Reproduce this paper" opens "COCO-Bench v1 baseline: depot-nav-100" (spec `version: 1`); Benchmarks says "COCO-Bench v1: 12 frozen suites" but lists four suites "as v0"; the guide says "COCO-Bench v1, 12 frozen suites".
- **R-P2-15** Home, landscape: the card subtitles ("Drive COCO in the Depot", …) are hidden. `home-landscape-after-skip.jpg`.
- **R-P2-16** Algorithm Studio's Browser-vs-ROS 2 table cites `docs/v2/r2/data/r27/README.md` as plain text, not a link (lesson evidence paths are links).
- **R-P2-17** Live Stack page: the heading reads "Live Stack COCO's ROS 2 stack, connected" also when not connected; "Replay recorded runs" links to the home page `/coco-labs/`, not to Recordings; the intro still describes "a scheduled demo … on the owner's machine" while connected to the visitor's own container. `crawl-live-desktop.jpg`, `live-page-connect.jpg`.
- **R-P2-18** Play SIM view (desktop, Depot) at the default camera shows the frames only: no walls, LiDAR or costmap are visible around COCO, and the tutorial card covers the robot. The guide promises "frames, LiDAR, costmaps, the planned path". `playsim-desktop-sim.jpg`.
- **R-P2-19** The LIVE control code is shown in plain text in the Connect sheet's input (not masked). (Screenshots showing it were deleted from this folder.)

## Inconsistencies between pages (summary)

- Evidence labels: the header badge says "MODEL · kinematic" on every page with a nav bar, including Live Stack (R-P0-2); Recordings shows "STACK" instead; the home page shows none. "What is real here" lists REMOTE but not LIVE (R-P1-5); onboarding and About list MODEL/STACK/LIVE.
- STOP: "always works, code or not" (Play sheet, container log) vs "STOP — driver only" (Live Stack page) (R-P1-2); absent in portrait Play (R-P0-1).
- Titles and navigation: two title patterns, four navigation styles (none / back arrow / top nav / v1), duplicate routes (`?view=fleet` = Workbench › Fleet), Learn › "Guided tours" lands in Compare (R-P2-2, R-P2-3).
- Versions: suite "v0" vs paper "v1"; benchmark v1 "12 suites" vs 4 shown (R-P2-14).
- Planner lists differ by page (Compare: 6 planners; Workbench/Studio: 11; Play auto-planner: 5). Defensible, but unexplained.
- Key V: "follow camera" (Settings) vs GAME/SIM toggle (Play HUD, About) (R-P2-12).
- Guide vs site: Observe step location; Researcher track description (R-P2-13).

## Claims checked against linked evidence

| Claim (site wording, shortened) | Where | Evidence opened | Verdict |
|---|---|---|---|
| Smac raw cost = coco_lab optimum "(within 1e-15)" in all 36 comparable pairs | Lesson A* vs Dijkstra › In real ROS 2 | `docs/RESULTS.md` Phase 1C; `docs/data/lab1c/conformance/conformance.json` | **Contradicted** on the tolerance: max gap 1.08e-15 (36/36 within the pre-registered 1e-4) → R-P0-3 |
| A* returned Dijkstra's optimum in 50 of 50 | same | RESULTS.md Phase 1C ("C1 A* cost equals C1 Dijkstra cost on 50/50") | Supported |
| NavFn vs Smac: median +0.57 %, −3.1 % to +11.1 %; smoothed Smac median 2.9 % shorter | same | RESULTS.md Phase 1C (+0.570 %, −3.134 … +11.074 %; −2.883 %) | Supported |
| NavFn use_astar false by default, tolerance 0.5 m (MEASURED) | same | `docs/v2/r4/SOURCES.md` › navfn (source quote, VERIFIED) | Value supported; label MEASURED is wrong → R-P2-10 |
| A* starter 60/60 plans (stock 42/60); drives 4/5 (stock 3/5) | Lesson Write A*'s heuristic › In real ROS 2 | `docs/v2/r2/R2_RESULTS.md`; `docs/v2/r2/data/r27/README.md` | Numbers supported; comparison disclaimed by the evidence ("a convention, not a better planner"; snapped stock 60/60) → **misleading**, R-P0-4 |
| ROS 2 never found a path the model missed (0 of 480); same A* file 77/80, median ratio 1.001–1.008 | same; Model vs ROS 2 tab | `docs/v2/r3/R3_RESULTS.md`; `docs/v2/r3/data/r35/README.md`; per-suite tables on the tab (18+19+20+20 = 77; ratios 1.005/1.001/1.008/1.008) | Supported |
| Smac 2D 62/80 as given, 78/80 snapped | Model vs ROS 2 tab | r35 README; tab tables (17+10+18+17; 19+19+20+20) | Supported |
| Studio table: MODEL 20/20 vs STACK 60/60; median length 31.490 / 30.061 m; +0.232 m (n = 60); vs stock 0.551 m (n = 42); planning 1.252 s balanced; 4/5 vs 3/5 | Algorithm Studio | r27 `README.md`, `summary.json`, `stack.json` (31.49005…, balanced check "1.25 s") | Supported |
| Odometry presets: uncalibrated 1.2029× "from 40 recorded runs", calibrated 0.9986× | Learn, fidelity note | `docs/v2/r6/R6_STATUS.md` (not linked from the note; found via CHANGELOG) | Supported |
| Same counts on every run and browser, hash-verified; a link reproduces | Workbench intro; researcher guide | Own runs: 3 sizes, each fresh-context reopen → "Reproduced exactly … digest 637199ac68f3e433…"; About's "Reproduce this paper" (600 runs, 160 s) → "Reproduced exactly … digest e32dc88b25aebfee…" | Supported (Chromium only) |
| The notebook recomputes the summary from results.csv and checks it against summary.json | Datasets; guide | `docs/v2/r1/notebooks/analyse_experiment.ipynb` (read); its logic re-implemented in pure Python (pandas is not installed here) on my export: all 4 manifest checksums match; Wilson intervals and type-7 median/q1/q3 for every metric match, largest relative difference 0.0. The notebook's default data (committed depot-nav-100 reference) has identical status/expansions/path length for all 200 A*/Dijkstra rows as my export (only the spec-dependent `chain` differs). | Matches the export. The notebook was not executed in Jupyter/Colab. |
| Studio package: algorithm.py "unchanged", sha256 31ba4f66… | exported README | sha256sum of the extracted file | Supported |
| Docker: READY in about 35–40 s on a laptop | `docs/guide/docker-live.md`, `docs/DOCKER.md` | measured 36.3 s | Supported |
| Welcome "does not come back" once skipped | `docs/guide/first-visit.md` | reload after Skip / Play now / Escape: not shown, all sizes | Supported |
| "Every view says if it is MODEL, STACK or LIVE" | Onboarding step 1 | Live Stack page connected → "MODEL · kinematic" | **Contradicted** → R-P0-2 |
| "Ten modules, three tracks" / 20 lessons | Home, Learn, student guide | Learn page lists 10 modules, 20 lessons | Supported |
| STOP always works (code or not) | Play Connect sheet; guide | Desktop/landscape: yes; portrait: no STOP; Live page: "driver only" | **Contradicted** in portrait → R-P0-1, R-P1-2 |

## What I did not check, and why

- A real phone (not requested; emulation only), Firefox and WebKit, light theme, accessibility, the service worker/offline behaviour.
- Building or running the exported Studio and world packages inside the image (`colcon build`, `run_goals`): skipped for disk (free space ≈ 8.2e9 bytes) and time. I checked the zip contents and the README's checksum only.
- The Live Stack page's "Take control" flow with the code, Teleop/Nav2/Autonomous modes there.
- The other 18 lessons, the Glossary content, the Teachers assignment/dashboard flow, Fetch Rush / Fetch by colour games, Race Nav2 ghosts, the six Challenges, Leaderboard submission, "Verify (re-run a random 10 %)", "Export with traces", rosbag/MCAP export.
- Running the notebook in Jupyter or Colab (pandas/matplotlib not installed and no installs allowed on this disk); I re-implemented its checks instead.
- The image's first-pull size claim (0.9 GB download / 2.7 GB unpacked): no pull allowed. Locally `docker images` reports 3.74 GB (containerd store), which the guide warns may be larger.
- Every claim on Recordings, Datasets, the paper and RESULTS.md beyond the rows in the table above.

## Summary

Every persona goal was reached on desktop and both emulated phone sizes except one: in **portrait, the ROS developer cannot STOP** because Play renders no STOP control in portrait. Times on this laptop: about 8 s to drive COCO, 15–16 s for the first Explorer lesson (with a known answer), 21 s for the Builder heuristic, 55–87 s for a 200-run experiment plus another 60–87 s to reproduce it from its link, 6–8 s for each ROS 2 package export, and 11–21 s to connect to the Docker stack, drive, send a Nav2 goal and STOP (after a 36 s container start). Reproducibility claims held exactly (three fresh contexts and the 600-run paper link), and the notebook's checks agree with the export. The evidence problems are on two lesson cards: an overstated tolerance (1e-15 vs a measured 1.08e-15) and a 60-vs-42 comparison that its own evidence says is not a planner comparison. The rest is consistency: an evidence badge that says MODEL on the LIVE page, contradictory STOP wording, an incomplete "What is real here", four navigation styles, and phone layout clipping.

**Counts: P0 = 4, P1 = 5, P2 = 19.**
