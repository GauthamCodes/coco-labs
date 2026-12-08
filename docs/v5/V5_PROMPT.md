Codex prompt — V5 · Production-ready product for curious people

Run Codex in ~/coco_labs_ws/src/coco-labs. Your V4 authority stays the same (merge, deploy, tag, release, revert on failure; the same few things reserved for Gautham). To resume later, paste only: Continue COCO Lab V5: read docs/v5/V5_PROMPT.md and V5_STATUS.md, then carry on.

Gautham lifts the V4 feature freeze (record this in STATUS, dated 2026-12-08). Start V5 from main at v4.0.0 (af0488d3) or later, in worktree ~/coco_labs_ws/worktrees/v5, branch v5/product.

Baselines: use the V4 live numbers in docs/v4/V4_RESULTS.md and the v4.0.0 live audit:

the 12 matched first goals
the persona checks
Play at 60.19 fps
the landscape research journey at 155.1 s

Every V5 timing is live against live, on AC, compared with these.

Carry-overs from V4, fixed early in V5.1:

Learn regression: the repeated desktop median rose from 0.50 s to 1.19 s once the course data and page code began loading together. Show the Learn page first and load the course data in the background, or split it per module. Target: back to ~0.5 s or better, without slowing the first goal.
Still pending, not blocking: the physical phone run (Gautham), local real-container driving timings, and remote ROS 2 forwarding.

Save this prompt as docs/v5/V5_PROMPT.md. Track progress in V5_STATUS.md, commit [V5.n] per step and push. Ship each step as its own PR, merged and deployed with the live smoke test.

Gautham's direction (2026-12-07: record it in STATUS and README)

The paper isn't the priority now. The product is. COCO Lab must become a production-quality website that satisfies anyone curious about robots:

someone who just wants to play
a student who wants to understand
a researcher who wants answers

It must be completely easy to understand, with enough hands-on features to explore many robotics concepts, not just navigation. If a feature doesn't help a curious person understand or explore, simplify it or hide it behind "Advanced".

Rules (unchanged)
Reuse before building. Verify every package, API and command by running it.
Done means shown working. Keep an honest "not verified" list.
Keep the MODEL, STACK and LIVE labels. Never invent numbers. No unintended hash changes.
Keep at least 8 GB of disk free.
Timing measurements on AC, live against live.
1. Concept Playgrounds (the core of V5)

Today, concepts are spread across the game, the lessons and the Workbench. Build a Concepts hub: a map of robotics topics, each with a small interactive playground that gives an "aha" within 60 seconds, plus links to the matching game level, lesson and experiment.

Playgrounds, built from the existing model code wherever it exists (check first):

Area	Playground: what you do and see
Robot motion	Differential-drive kinematics: drive wheel speeds and see the arc; odometry drift building up
Sensing	LiDAR: rays, range and noise; dropout; what the robot "sees" vs what's really there
Maps	Occupancy grid building from scans; costmap layers; inflation with a draggable obstacle
Localisation	Particle filter: particles spread, converge and get kidnapped; EKF vs MCL side by side
Planning	Draw walls, move the goal, and watch BFS/Dijkstra/A*/Theta*/RRT search live, with the cost of each
Control	Pure pursuit (lookahead slider), DWA (candidate trajectories), PID (step response: gains vs overshoot)
Dynamic world	Moving forklifts: replanning, yielding, safety stop
Exploration and SLAM	The frontier explorer revealing a dark map
Manipulation	Grasp Assist: reach, the gripper window, why a grasp is refused (from the existing grasp model)
Multi-robot	2–4 robots: independent vs prioritised vs CBS, and a deadlock you can cause
ROS 2 basics	Topics, messages, TF frames and the Nav2 flow, shown on the running robot (the existing panels, in a guided view)

Each playground:

One question as its title ("How does a robot know where it is?").
One main control, with "Advanced" for the rest.
A plain-English caption that updates with what you do.
MODEL/STACK labels, and "how real ROS 2 does this" with real evidence where it exists.
Works on a phone in landscape at 60 fps.
Share link, and reset.
2. Make the whole site effortless
One home that works for all three kinds of visitor: "Play · Explore concepts · Learn · Research · Connect ROS 2", with a 10-second hero showing a robot doing something real.
One navigation model and one design system everywhere. Empty, loading and error states are always helpful; no dead ends.
Plain language first: every technical word has a tooltip from the glossary. Copy reviewed for clarity, at about a 9th-grade level.
Help, everywhere: a "?" on every page (what this is, what to try first); an FAQ; a searchable glossary; a getting-started tour per visitor type, skippable and remembered.
Play stays fun: quick restart, clear goals, sound and haptics settings, and progress you can see.
3. Production quality bar (each item measured on the live site and recorded)

Performance on the emulated mid-range phone and on desktop:

Largest Contentful Paint ≤ 2.5 s on 4G (emulated)
Interaction to Next Paint ≤ 200 ms
Cumulative Layout Shift ≤ 0.1
Play at 60 fps
no long tasks over 200 ms during interaction

Reliability:

Error boundaries on every page, with a friendly recovery.
A "Report a problem" button that opens a pre-filled GitHub issue (the visitor sees and edits the diagnostic text first; nothing is sent automatically).
A daily scheduled live smoke test that opens a GitHub issue if it fails.

Compatibility: a support matrix (latest Chrome, Firefox, Safari/WebKit, Chrome on Android, Safari on iOS) that is tested or labelled honestly. Graceful fallbacks when WebGL, WebAssembly or workers are missing.

Accessibility: WCAG 2.2 AA. Keyboard paths through every page, reduced-motion support, screen-reader labels on all controls.

Installable and offline: a PWA, with the cached app working offline for Play, Concepts and Learn.

Sharing: proper titles, descriptions and Open Graph images per page, so links look good in WhatsApp and LinkedIn; a sitemap; a 404 page.

Trust pages:

About, with what's real (MODEL, STACK, LIVE) and what isn't
a privacy page: no tracking, what's stored locally, how to clear it
licences and credits
version and changelog visible in the footer

Release process:

semantic versions
a staging deploy for every PR (a separate GitHub Pages repository or path; report which works without cost)
one-command rollback, documented in docs/RELEASING.md
4. Proof it works for real people
Persona journeys: fresh-session agents run the personas again (curious kid or teen, student, researcher, ROS developer, phone-only visitor). Targets:
first "aha" in under 60 s
each persona's goal finished without help
every first goal no slower than V4 live (the 12 matched goals, under the same 10% rule)
Human test kit for Gautham: a printable 15-minute script, five tasks, and a one-page results sheet. Add an optional in-app "Was this clear? 👍/👎 + note" on each playground. It is stored only in the visitor's browser and exportable; nothing is sent.
5. Order and release
V5.1 Concepts hub, plus 4 playgrounds (motion, sensing, planning, localisation).
V5.2 The remaining playgrounds.
V5.3 The home, navigation, help and plain language.
V5.4 The production quality bar.
V5.5 Persona journeys and fixes, then release v5.0.0 (tag, GitHub release, GHCR 5.0.0, changelog, citation), plus a refreshed demo video and README.
Stop and report if
A golden or model hash changes unintentionally.
A playground would need a fake behaviour the model doesn't have; say so instead of faking it.
The live smoke test fails and a revert doesn't fix it.
Final report
Steps done, PRs, deploys, smoke:
Playgrounds: list, phone fps, time-to-aha per playground
Production bar: LCP/INP/CLS per device, browsers tested, a11y, PWA offline, daily smoke
Persona journeys: before (V4 live) → after
Release: v5.0.0 tag, release URL
Not verified (honest list):
Tests, determinism, parity, disk:
Questions for Gautham:
