V6 · Real ROS 2 with no install, a simpler Play, and a URDF Studio

Run Codex in ~/coco_labs_ws/src/coco-labs, with the charger in. Your authority stays the same (merge, deploy, tag, release, revert on failure). New reserved item: anything that creates cloud resources or spends money or credit needs Gautham's explicit "yes" first. Prepare it fully, then stop and ask. To resume later, paste only: Continue COCO Lab V6: read docs/v6/V6_PROMPT.md and V6_STATUS.md, then carry on.

Start from main (3df8f3ad or later). Worktree ~/coco_labs_ws/worktrees/v6, branch v6/no-install. Save this prompt as docs/v6/V6_PROMPT.md, track progress in V6_STATUS.md, commit [V6.n] and push. Ship each step as its own PR, merged and deployed with the live smoke test.

Gautham's direction (2026-12-12: record it in STATUS and README)

The original goal is now the only goal: anyone can play with real ROS 2 and a real simulator from the website, with nothing to install: no Ubuntu, no ROS 2, no Docker. The site must look beautiful and serve two kinds of people:

Players: "I just want to drive a robot in a real simulator and see what ROS 2 is."
Learners: "I want to see exactly how algorithms change the way a robot moves, and learn by trying."

Plus a new feature: a URDF Studio, to see how robots are built, edit COCO's URDF, and import your own robot.

Simplify everything else. Play becomes one simple entry with a wider range of activities, not a menu of seven games. Anything that doesn't serve the two kinds of people moves behind "More" or "Advanced"; nothing is deleted.

Rules (unchanged)
Reuse before building, and list what exists first. Verify every package, API and command by running it.
Done means shown working. Keep an honest "not verified" list.
Labels: MODEL (the browser model), STACK (a recording), LIVE (real ROS 2 running now). Never call the model "ROS 2".
Never invent numbers. No unintended hash changes.
Disk ≥ 8 GB free. Measure performance on the real GPU.
Part 1 · Hosted ROS 2 sessions ("Try real ROS 2, nothing to install")

Today LIVE needs the visitor to run Docker. Make it work from the browser alone, by running the existing coco-ros2 container on a server, one short session per visitor.

Design and cost first (docs/v6/HOSTING.md, ADR 0016):
Target host: Gautham's existing Azure for Students subscription. Use the credit only after he approves. If it doesn't fit, compare 1–2 alternatives.
Measure how many concurrent sessions one VM size can hold at real-time factor ≥ 0.9 with headless Gazebo, and the cost per session-hour.
Session model:
a queue with a position and an estimated wait
10-minute sessions (configurable), automatically torn down
a cap on concurrent sessions
one session per visitor
a free bot check (for example Cloudflare Turnstile) to stop abuse
Isolation: one container per session, no outbound network, CPU and memory limits, a read-only image, nothing persisted, and no secrets inside.
Transport: a secure websocket (wss://) through a reverse proxy with automatic TLS. The domain must be free or Gautham's choice; ask.
When it's full or offline, the site falls back to the MODEL with an honest "real ROS 2 is busy; you're in the browser model" banner.
Budget guard: a hard monthly cap, and the service shuts itself down at the cap.
Build it as code:
a small session broker (create, queue, renew, tear down, health), deployable with one script
infrastructure files for the VM
monitoring through a status endpoint, and a status page on the site
load tests at the cap
security tests: escape attempts, egress blocked, resource exhaustion

Stop and ask Gautham before creating any cloud resource.

The website: "Try real ROS 2" is the primary button for Players. One click starts a session with no installs, no permission prompts and no Docker. The visitor drives COCO in real Gazebo + Nav2, sees real topics, TF and the ROS graph, and sets goals. STOP always wins, and every session starts with STOP on, explained by a clear banner. The local-Docker option stays under "Advanced".
Measure live: time to a driving session, the real-time factor, input latency, and behaviour at the cap, from a fresh browser.
Part 2 · Play, simplified, with a wider range of activities
One Play screen: pick a world (Depot, Proving Ground, the editor's levels) and drive. Activities appear as optional challenges inside the world instead of separate games: deliver an object, fetch a coloured rod, dodge forklifts, explore the dark, find a lost item. All of them work in the MODEL, and the ones the container supports work in LIVE.
Wider range: add simple activities, each tied to a concept. For example:
park precisely
follow a line of waypoints
map a room
race your own planner against Nav2
push the robot to its limits and watch the safety stop
Visually polished: reuse the G1 and G2 art direction, and make GAME and SIM views equally beautiful. On a phone, the world fills the screen with the controls on top.
Part 3 · Learn by changing algorithms (for Learners)

One focused "How algorithms move the robot" path:

the same start and goal, with a different planner, controller or parameter
the robot's motion shown side by side, with plain-language captions explaining why it moves differently
a "try it in real ROS 2" button, which runs the same comparison in a hosted session when one is available

Reuse the Concepts playgrounds, Compare and the lessons; reorganise them, don't rebuild them.

Part 4 · URDF Studio
See how COCO is built:
load COCO's real URDF (from the version the container uses)
a link/joint tree beside a 3D view
click a link to highlight it and show its XML
joint sliders that move the joints
toggles for visual, collision and inertia, and for the joint axes and frames
plain-language explanations of <link>, <joint>, <inertial>, <collision>, <visual>, joint types and limits
Edit:
an XML editor with the 3D view updating live
validation with clear errors: unknown parent link, a loop, missing inertia, bad limits
xacro support only if it can be verified to run in the browser (for example under Pyodide); otherwise accept plain URDF and say so
guided edits: change a wheel radius, add a sensor mount, extend an arm link, and see the effect
Import your own robot: upload a .urdf or a .zip with meshes (STL, DAE, OBJ).
Resolve package:// paths inside the zip, and preview the robot in 3D with joint sliders.
Enforce size limits, and parse untrusted files safely: no external fetches from inside the URDF.
Use a verified URDF loader library for three.js, and record its licence.
Simulate it:
In the browser: the kinematic preview and joint motion, labelled MODEL.
In a hosted session: spawn the imported robot in real Gazebo, and check it stands, falls or tips under gravity, with its joints movable.
Strip every Gazebo <plugin> except an allowlist; uploaded files must never load arbitrary plugins.
Driving is offered only for robots that match a supported differential-drive template, with the visitor marking the wheel joints. Otherwise say clearly that the robot is shown but can't be driven yet.
Share: a link to an edited COCO (with the diff), or a downloadable URDF.
Part 5 · Look and feel

One cohesive, beautiful visual identity across the home, Play, Learn, URDF Studio and Research. The home page speaks to the two kinds of people in one sentence each, with a live moving hero. Re-run the persona journeys (a Player on a phone, a Learner on a laptop, a URDF tinkerer) from fresh sessions on the live site.

Order
V6.1 The hosting design, cost, broker, infrastructure code and security tests. Stop for Gautham's approval before creating any cloud resource.
V6.2 The simplified Play and its challenges.
V6.3 The URDF Studio: view, edit and import, in the browser.
V6.4 The algorithms path for Learners.
V6.5 After approval: deploy hosting, add "Try real ROS 2", the URDF spawn in Gazebo, and live measurements.
V6.6 Look and feel, persona journeys, and the v6.0.0 release.
Stop and report if
Hosting would cost more than Gautham approved.
A session container could reach the network or the host.
An uploaded URDF could load an unapproved plugin or file.
A golden or model hash changes unintentionally.
The live smoke test fails and a revert doesn't fix it.
Final report
Hosting: design, VM size, sessions per VM, RTF, cost/session-hour, monthly cap, approval status, live measurements
Play: activities, phone/desktop look
Learn path: comparisons shipped
URDF Studio: view/edit/import features, robots tested (COCO + 3 public URDFs), Gazebo spawn results, plugin allowlist
Persona journeys: before → after
Not verified (honest list):
Tests, determinism, PRs, deploys, smoke:
Questions for Gautham:
