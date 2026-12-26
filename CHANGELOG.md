# Changelog

COCO Lab: a browser robotics lab for COCO, a small differential-drive robot with an arm and a magnet gripper.
Every number below comes from a committed record; follow the links. Labels: **MODEL** (the browser model, also run
natively), **STACK** (COCO's full ROS 2 stack in Gazebo), **LIVE** (the browser connected to a ROS 2 stack the
visitor runs). No physical robot exists.

## v8.0.0 — 2026-12-27

A simulator that you step into. What was checked, and how: [V10 status](docs/v10/V10_STATUS.md) for the look and the speed, [V9 status](docs/v9/V9_STATUS.md) for the rest.

**What changed for a visitor**
- **You are in the warehouse at once.** Home shows the Depot, first as a picture and a few seconds later live, with COCO's laser running. (With data saving or on
  a slow line the picture stays until you press; without 3D it stays a picture.) **Drive COCO** flies the camera in behind it, with no loading page in between.
- **The colour is what the robot measures and computes:** every beam of its laser by its distance, the squares a search has checked by how far they are from the start,
  the floor near walls by its cost, the filter's guesses by their weight. One scale for all of it, with a legend and its numbers.
- **It is dark on every page**, and the hall is lit by its own lamps. (The archived first version under `/v1/` stays as it was.) What you see COCO measure, search and plan is the model's own or
  a recording's. COCO's raised arm, on Home and in a few other pictures, is only a pose.
- **Fewer choices.** The site has five places: **Drive** (two worlds, three challenges), **Learn** (a book of 14 chapters, and ten pages to write code on), **Build** (COCO beside its own
  file), **Research** (seven questions, answered by runs that your browser can repeat) and **Real ROS 2**. The other pages, challenges and tools are under **Help → All pages**. A few things
  are gone, such as the guided tours, the stars and Compare's 3D view (the list is in the [V9 status](docs/v9/V9_STATUS.md), "Gone on purpose").
- **On a phone one drives sideways**, and every other page can be held upright. Gautham tried it on his own phone on 26 December: the screen turns, driving is smooth, and it goes back
  upright. Nothing was measured there.
- Where COCO drives, the screen says what drives it: **Browser model**, **Recorded ROS 2** or **Live ROS 2**.
- **Run real ROS 2**: you create a codespace on GitHub and answer two questions there, and the page changes over by itself. In one test each, before the new look, that took 3.5 minutes
  (20 December) and 3.9 with a link copied by hand (18 December). Where GitHub had no copy ready (16 December), ROS 2 was running after 8.8 minutes ([tests](docs/v8/V8_STATUS.md)).
- Old links still open. The browser model did not change: a browser repeated 428 of the stored runs behind the questions in Research, and each of them
  [came out exactly the same](docs/v9/data/answers/browser_time.json).

**Faster** (measured on a laptop against the site as it was on 25 December, not against v7.1.0: a window the size of a phone's, 10 Mbit/s, drawn without the graphics chip; [measurements](docs/v10/V10_STATUS.md#times))
- From **Drive COCO** until COCO moves: 0.2 s after ten seconds of reading, where it was 6.8 s. On a second visit, pressed at once: 3.0 s instead of 5.7.
- A link straight into a drive shows the warehouse after 2.0 s instead of 7.4.
- With a graphics chip it kept 60 pictures a second in 12 seconds of driving in the Depot: on both chips of that laptop, and on one of them in a window like a sideways phone's with the
  processor slowed to a quarter.

**Repaired**
- With real ROS 2, a key or a thumb that drove in the same moment as STOP could undo it, and COCO drove on (in Gazebo: 4 of 4 tries before, none of 4 now; [record](docs/v10/data/release/stop_race.json)).
- When real ROS 2 was disconnected, the browser model could drive on with a key that had been held when the connection began. And a gamepad's stick kept COCO driving in a tab that
  nobody saw any more.
- When the page stood still for a moment, a short tap could release STOP, and a long hold could be refused ([record](docs/v8/data/flaky/)).
- In the Depot the browser model's COCO got stuck in [28 of 60 drives](docs/v9/data/goals_beside_things.json) to a goal 10 to 20 cm from a shelf or another solid thing. Such a goal now moves to the
  nearest place with 30 cm of room. In 120 drives there to places with that much room COCO never got stuck; one did not arrive in time.
- In a private window an experiment sometimes had no first result after 20 seconds (1 of 3 tries before, none of 3 now): two parts of the page asked for the same file at the same moment.
- A round's clock ran while one was still reading what to do. Now it begins with the driver. And a thumb that scrolls past a slider in a chapter no longer moves it.
- The tests of three exercises could never finish in a browser. They do now, and so do [all ten pages on which one writes code](docs/v10/data/release/exercises.json).
- The Depot could turn black when the browser lost the graphics chip for a moment, and without a fast chip the page could stand still for seconds.
- "Clear what this browser keeps" left your progress in the open page, and the next answer wrote it back.
- In the 45 recorded drives in which COCO knows its place, the laser was drawn 10 cm off the walls on average (now 2). And ten recorded drives counted as a success although a person had walked
  through COCO; chapter 9 says so now.

**Still not good**
- Whoever opens a link straight into a drive for the first time sees the world after 2.0 s, but can drive only after 7.3 s on a line of 10 Mbit/s, no sooner than before: Python alone is 4.7 MB.
- Reading Home now fetches about 6.5 MB, where the site of 25 December needed 1.4, because it gets the drive ready. With data saving on, or on a slow line, it waits until you press.
- On a real phone only turning, driving and the way back were tried. How it looks in daylight and how warm the phone gets were not checked.
- Real ROS 2 in a Codespace runs at about half of real time ([0.52 by hand, 0.54 with Nav2](docs/v8/V8_STATUS.md)), and COCO sometimes stops for a moment there. With the new look it was
  tried on a laptop, not in a Codespace.
- The browser model is not ROS 2. With the same planning code both found a route, or both found none, on 77 of 80; ROS 2's own planner agreed on 62 of 80. In driving they ended the same way on
  only 25 to 39 of 70, depending on the steering method ([results](docs/v2/r3/R3_RESULTS.md)).
- Nobody who is new to the site has tried it yet, and nobody has tried it in Safari by hand.

## v7.1.0 — 2026-12-17

Faster to start, honest about speed. Measurements, failures included: [V8 status](docs/v8/V8_STATUS.md).

- **The link comes first.** The Codespace's terminal prints the link back to COCO Lab 4 s after the container
  starts, not when the stack is ready. Play shows each real stage (Codespace, container, Gazebo, Nav2, connected)
  while you drive the browser model, labelled MODEL, in the same world, and switches to LIVE by itself. In a real
  2-core Codespace the stack was ready 2 min 47 s after the container started (v7.0.0: 3 min 14 s); GitHub's own
  build still took 5 min 48 s. [Real test](docs/v8/data/codespace-real/)
- **Simulation speed: target missed in a real Codespace.** A lighter physics step (8 ms) lifts Gazebo to 0.99 of
  real time while driving on GitHub's CI runners capped at 2 cores (from 0.79–0.82), with the round gate 10/10.
  In a real 2-core Codespace it ran at **0.49–0.53 while driving**: the 0.8 target is not met there, because the
  Codespace's older cores starve every process, not only the simulator.
- **A port that was lost is fixed.** The real test found GitHub's port forwarding dropping the control port when
  it changed hands at start-up, so the page never went LIVE. The port now never closes (checked in CI on every
  change), and the terminal checks the public address and says exactly what to click if it is unreachable.
- **"How did it go?"** A five-minute first-visitor script and a GitHub form that asks nothing personal.
  [Script](docs/v8/FIRST_VISITOR_TEST.md)
- **The Codespace runs the 7.0.0 image**, pinned by digest.

## v7.0.0 — 2026-12-15

Real ROS 2 from the website, free and with nothing to install: COCO's full stack runs in the visitor's own GitHub
Codespace. This release also carries V6 (never released on its own). Measurements, failures included:
[V7 status](docs/v7/V7_STATUS.md), [V6 status](docs/v6/V6_STATUS.md).

- **Run real ROS 2 in your own free Codespace.** "Run real ROS 2" opens a guide; one click creates a Codespace that
  starts COCO's stack (Jazzy, Gazebo Harmonic, Nav2, the safety arbiter) and prints a link back to Play, connected
  LIVE. Tested in a real 2-core Codespace from the public site in Chromium and Firefox: drive, a Nav2 goal, STOP, a
  spawned URDF that stood upright, and an unsafe URDF refused. It took 5 minutes to build and 3 more to be ready; Gazebo
  ran at 0.52–0.54 of real time. It uses the visitor's free hours (120 core-hours a month on GitHub Free; nothing is
  charged without a payment method). [Results](docs/v7/data/codespace-real/) · [GitHub's terms](docs/v7/CODESPACES.md)
- **Spawn your own robot in Gazebo.** Boxes, cylinders and spheres only; meshes, plugins, sensors and file references
  are refused. The page says whether it stands upright.
- **Honest labels.** Wherever the browser model drives, the page says "Browser model, not ROS 2" with one tap to the
  real thing; telemetry, clock and console say MODEL or LIVE. [Audit](docs/v7/V7_STATUS.md#v71-honest-labels-audit)
- **No paid hosting.** V6.5's on-demand Azure host is destroyed; the Live tab, which worked only while the owner's
  laptop served it, now opens Run real ROS 2 (the code stays).
- **Built to last.** Every Action pinned by commit, base images by digest; grouped monthly dependency updates merged
  only when every check passes; a daily live smoke and monthly Codespace and arm64 checks open an issue when they
  fail. [Dependencies](docs/v7/DEPENDENCIES.md) · [Maintaining](docs/MAINTAINING.md)
- **Free hosting investigated.** Oracle Always Free needs a card and reclaims idle servers: not pursued. COCO's stack
  builds and runs on arm64 (all 12 gateway checks). [FREE_HOSTING.md](docs/v7/FREE_HOSTING.md)
- **V6: a simpler site for Players and Learners.** One door each on the home page: Play (worlds and challenges),
  how algorithms move the robot (a step-by-step comparison path) and URDF Studio (view, edit and import a robot in the
  browser). [V6 status](docs/v6/V6_STATUS.md)

## v5.0.0 — 2026-12-11

COCO Lab is now a site for anyone curious about robots: play, explore eleven concept playgrounds, learn, research or connect your own ROS 2. Live measurements, failures included, are in [V5 status](docs/v5/V5_STATUS.md).

- **Explore robotics concepts.** Eleven interactive playgrounds connect motion, sensing, maps, localisation, planning, control, dynamic obstacles, exploration, grasping, multi-robot routes and ROS 2 messages with lessons, games, experiments and evidence.
- **Find a place to start.** The home page offers Play, Concepts, Learn, Research and Connect ROS 2. Contextual help, a searchable glossary and skippable tours are available from the main views.
- **Keep learning offline.** Install COCO Lab to use Play, Concepts and Learn after the offline files download. Check the privacy and credits pages for information about the browser's local files and project assets.
- **Share and report problems.** Public playground links include preview metadata. The problem report shows editable diagnostic text before opening GitHub. The optional playground feedback is stored in the browser and can be downloaded.
- **Verify and recover.** GitHub Pages hosts pull-request previews for same-repository branches. The release runbook describes daily production smoke checks and the Pages rollback command.
- **Trust research answers about equal costs.** Paired tests treat differences smaller than floating-point rounding as ties. Before this fix, "Do A* and Dijkstra find paths with the same cost?" reported a significant difference of 1.4e-14. Experiment digests are unchanged. [Independent audit](docs/v5/data/v55-independent/REPORT.md)
- **See what each playground is doing.** A concept's caption appears with the page and says when the model is starting or working on your change. On an emulated phone, Concepts now paints its largest content in under a second (it took 11.6 s).
- **Faster first clicks.** The home preloads its own code, so it becomes clickable about 0.5 s sooner at 170 ms latency. A Learn link fetches its first question alongside the Learn code: desktop Learn's first goal now takes 0.404 s live, against 1.121 s before and 0.559 s for v4.0.0 on the same CDN. [Measurements](docs/v5/V5_STATUS.md)
- **Clearer Play and Connect.** Play names the obstacle it sees, says when COCO reaches your goal, and keeps its explanations clear of the STOP button. Connect my ROS 2 robot gives the Foxglove Bridge commands.

## v4.0.0 — 2026-12-07

COCO Lab helps you understand, compare and test robot navigation in the browser. Use the browser MODEL, inspect recorded STACK runs or connect to a LIVE ROS 2 stack.

- **Start with a goal.** Play, Learn, Research and Test your own algorithm each open a guided path. The full directory is available from the home page. [Intent paths](https://github.com/GauthamCodes/coco-labs/pull/60)
- **Ask a research question.** Choose from eight templates. Each answer reports computed results, figures, failed runs and replay links. The original experiment can be repeated, downloaded as Markdown or printed to PDF. On phones the guided Depot question defaults to Quick and shows measured outcomes as they arrive. [Research reports](https://github.com/GauthamCodes/coco-labs/pull/61) · [Phone research](https://github.com/GauthamCodes/coco-labs/pull/63)
- **Inspect a failure.** Diagnosis verifies the original run chain before explaining its recorded decisions. The turning-in-place rule brings coverage from 64 to 80 of 109 observed no-progress failures. The other 29 stay unknown. [Diagnosis](https://github.com/GauthamCodes/coco-labs/pull/62) · [Coverage](docs/v4/data/diagnosis-coverage/)
- **Start from a working example.** Use Workbench presets, the guided A* starter, a world template or the local COCO container connection checklist. [Workbench, Studio, editor and wizard](https://github.com/GauthamCodes/coco-labs/pull/63)
- **Play through a navigation problem.** Rush Hour, Fog Scout and Lost & Found lead to lessons and experiments about moving obstacles, mapping and localisation. Play offers a retry if the model takes a long time to start. [Games](https://github.com/GauthamCodes/coco-labs/pull/64) · [Startup recovery](https://github.com/GauthamCodes/coco-labs/pull/67)
- **Connect your ROS 2 stack.** Foxglove Bridge supplies motion, laser, transform, map and plan data. The connection starts read-only. The viewer reports compatibility and compares a recorded LIVE route with a MODEL run. [ROS 2 setup and measured fixture](docs/v4/ROS2.md) · [External ROS 2](https://github.com/GauthamCodes/coco-labs/pull/65)
- **Check the first visit.** A fresh browser session exercised the four paths on desktop and both phone orientations. Play now shows the confirmed STOP state, and its portrait controls clear the telemetry. The A* starter package downloads before the Python runtime starts. [Independent audit](docs/v4/data/independent-audit/REPORT.md) · [Refreshed live demo](docs/launch/DEMO_V4.md)

## v3.0.0 — 2026-12-02 (v2 → v3)

The v2 line (M0–M5) built the lab; v3 is everything since the v2 Arena: a game look, the simulator's identity,
the research workbench, bring-your-own-algorithm, a benchmark and paper, a course, LIVE ROS 2, fidelity, more
algorithms and a fleet — then an independent audit and a coherence pass (V3).

### V3 · Coherent, independently checked, release-ready (2026-12-01 to 2026-12-02; PRs #53–#57)

- **An independent audit.** A fresh agent, given only the live URL, used the site as four kinds of visitor on
  desktop and an emulated phone, and found **30 defects: 4 P0, 15 P1, 11 P2** ([AUDIT.md](docs/v3/AUDIT.md)).
  - **Fixed:** every P0 and P1, and the cheap P2s.
  - **Listed:** the rest, in [V3_STATUS](docs/v3/V3_STATUS.md).
  - **Claims:** every contradicted claim was corrected to its evidence. Examples: the course says 60/60 plans and
    4/5 driven; "agrees with its ROS 2 node on 77 of 80".
- **A second independent audit** (another fresh agent, on the site after the fixes) found **4 P0, 5 P1, 19 P2**
  ([AUDIT2.md](docs/v3/AUDIT2.md)). Every P0 and P1 is fixed and checked in a browser: STOP in portrait Play, the
  Live Stack page's LIVE/REMOTE badge, two lesson claims corrected to their evidence ("within 1e-4", and the
  42/60 caveat), unknown views open home, the STOP words now say what the gateway does (only the driver's STOP
  counts with a control code), the portrait HUD, the tutorial card, and LIVE in "What is real here".
- **LIVE's result panel ended a leg at once** when a STOP was still latched from before GO. A STOP now counts only
  after release. Against a real coco-ros2 container: LIVE 0.89 m, 3.7 s, succeeded.
- **The coco-ros2 image can build exported packages again.** It regains `colcon` and imports `coco_lab`. CI now
  builds a world package and a Studio package inside the image and drives them (STACK): 2 of 2 goals SUCCEEDED.
- **Phone fixes (emulated):**
  - the tutorial lets your drag through;
  - "Play in portrait";
  - tap-to-goal;
  - Compare and the Studio fit 412 px.
- **One site map.**
  - The top bar is Play · Learn · Compare · Workbench, and the Live page uses it too.
  - Fleet is a Workbench tab; `?view=fleet` still works.
  - One page-title pattern.
  - A three-step first-visit welcome: skippable and remembered in this browser only.
- **Multi-robot in the 3D SIM view (MODEL).** Each COCO's namespaced TF frames, footprint and plan are drawn in
  its own colour. With 4 robots on an emulated Nothing Phone (1), landscape, 4× CPU throttle, default tier:
  **60 fps** median ([data](docs/v3/data/b_sim3d/)).
- **Performance re-check.** The title's critical JavaScript had grown 14.6 % over M5. It is now 282,716 B gzip
  (+4.0 %): the 3D loader and post-processing load on first use. Model ready, Play fps and the Studio show no
  regression ≥ 10 % ([data](docs/v3/data/b_perf/README.md)).
- **User guide** in [docs/guide/](docs/guide/README.md), and a Guide section on the site's About page.
- **The leaderboard says how each entry was verified.**
  - Entries checked on a sample are labelled "sample-verified (k of n runs)".
  - A weekly scheduled full re-verify runs every run of every entry, sharded so each job stays under an hour.
    Standard GitHub runners are free for public repositories; nothing was bought.
- **The paper stays focused on COCO-Bench v1** (12 suites, 450 scenarios), with R6 as "since then". It has not
  been submitted.
- **Release:** v3.0.0, `CITATION.cff` 3.0.0, and the image `ghcr.io/gauthamcodes/coco-ros2:3.0.0`.

### R6 · Follow-ups, fidelity, more algorithms, multi-robot (2026-11-28 to 2026-12-01; PRs #47–#52)

- The coco-ros2 image trimmed 3.80 → 2.68 GB with every check passing.
- LIVE's 2 m truth offset was ours (the map origin); fixed: truth equals Gazebo's pose within 0.00004 m on a test
  route. Actors move in the image and in level packages.
- Localisation v1.1 "active" suites (stop and turn until localised): every built-in and the 2,000-particle MCL
  reference still fail; kept.
- The leaderboard re-verify became a matrix: one job per entry, each under an hour.
- Fidelity knobs (MODEL): LiDAR dropout, odometry presets with Gazebo-measured factors, command latency,
  acceleration limits — off by default with every golden and hash unchanged.
- Six more built-ins written through the public algorithm API: Lazy Theta* (Gautham Anil's leaderboard entry), RRT,
  RRT*, PRM, a forward-only Hybrid-A* and an EKF with scan matching, with COCO-Bench baselines (negative results
  kept: PRM in the Depot; the scan-matching EKF below the plain EKF).
- Multi-robot (MODEL): independent A*, prioritised planning and CBS for fleets of 2–4 COCOs, a `multi-depot-30`
  suite, the Workbench family and a Fleet view.
- Records: [R6 status](docs/v2/r6/R6_STATUS.md).

### R5 · Live ROS 2, Run it in ROS 2, world editor (2026-11-27; PRs #44–#46)

- The public site connects to a ROS 2 stack the visitor runs (the coco-ros2 Docker image) through foxglove_bridge:
  drive, goals, STOP (LIVE). Browsers ask before a website reaches localhost.
- Level packages: a level exported as a ROS 2 package. A world editor.
- Records: [R5 results](docs/v2/r5/R5_RESULTS.md).

### R4 · Learn course (2026-11-10 to 2026-11-24; PRs #38–#43)

- Ten modules, 20 lessons in three tracks (Explorer, Builder, Researcher), 39 exercises graded exactly by one Python
  grader in the browser and natively, a teacher's dashboard, a glossary.
- Records: [R4 results](docs/v2/r4/R4_RESULTS.md).

### R3 · COCO-Bench v1 and the paper (2026-11-09; PR #36)

- 12 frozen suites (450 scenarios) with tiers and datasheets; held-out scenarios from a secret; MODEL baselines for
  every built-in; Gazebo + Nav2 baselines (STACK); a paper whose every number is regenerated from data, and a
  "Reproduce this paper" link reproduced exactly on the live site. Not submitted.
- Records: [docs/paper](docs/paper/), [R3 status](docs/v2/r3/R3_STATUS.md).

### R2 · Bring your own algorithm (2026-11-06; PRs #31–#35)

- The algorithm API (`coco.algorithm.v1`), a locked-down in-browser Algorithm Studio, native parity, a verified
  leaderboard (the first community entry: Lazy Theta*), and the same file run as a ROS 2 node in Gazebo + Nav2.
- Records: [R2 status](docs/v2/r2/R2_STATUS.md).

### R1 · Research Workbench (2026-11-04; PR #30)

- Experiments in the browser with honest statistics; links that reproduce exactly in three browser engines and
  natively; COCO-Bench v0; exports and a notebook; Compare on every world.
- Records: [R1 results](docs/v2/r1/R1_RESULTS.md).

### G2 · Sim identity (2026-10-28; PR #28)

- GAME | SIM views, an RViz-style SIM with telemetry and /rosout, a rosbag2 (MCAP) export, a real Gazebo + Nav2
  ghost; every ROS-looking element labelled MODEL or STACK. Odometry calibrated (turn 1.20 → 1.00).
- Records: [G2 results](docs/v2/g2/G2_RESULTS.md).

### G1 · Game look (2026-10-23; PR #27)

- The game's look and feel; four-engine determinism with 0 mismatches.
- Records: [G1 results](docs/v2/g1/G1_RESULTS.md).
