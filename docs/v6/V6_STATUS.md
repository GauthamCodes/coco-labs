# COCO Lab V6 · status

[Prompt](V6_PROMPT.md) · started 2026-12-12 from main `3df8f3ad` · worktree `~/coco_labs_ws/worktrees/v6` · branches `v6/no-install` (V6.1, PR #86), `v6/play` (V6.2, PR #87), `v6/urdf` (V6.3).

## Gautham's direction (2026-12-12)

The original goal is now the only goal: anyone can play with real ROS 2 and a real simulator from the website, with
nothing to install (no Ubuntu, no ROS 2, no Docker). The site must look beautiful and serve two kinds of people:

- **Players:** "I just want to drive a robot in a real simulator and see what ROS 2 is."
- **Learners:** "I want to see exactly how algorithms change the way a robot moves, and learn by trying."

Plus a **URDF Studio**. Play becomes one simple entry with a wider range of activities. Anything that doesn't serve the
two kinds of people moves behind "More" or "Advanced"; nothing is deleted. **New reserved item:** anything that creates
cloud resources or spends money or credit needs Gautham's explicit "yes" first. Recorded in README §1, AGENTS.md and
docs/STATUS.md.

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V6.1 Hosting design, cost, broker, infra code, security tests | **done; merged #86 and deployed; stopped for approval** (broker fix in #90) | [HOSTING.md](HOSTING.md), [ADR 0016](../v2/adr/0016-hosted-ros2-sessions.md), `docs/v6/data/hosting/` |
| V6.2 Simplified Play and challenges | **done: merged #87, live** | `docs/v6/data/play/`, `lab_web/tools/v6/play_check.mjs` |
| V6.3 URDF Studio (view, edit, import) | **done: merged #88, live** | `docs/v6/data/urdf/`, `lab_web/tools/v6/urdf_check.mjs` |
| V6.4 Algorithms path for Learners | **done: merged #89, live; path check passes on the live site** | `docs/v6/data/algorithms/`, `docs/v6/data/live/algorithms-desktop.json` |
| V6.5 Deploy hosting (after approval), Try real ROS 2, URDF spawn, live measurements | **LIVE on the website (#94, 2026-12-13): from the live site a visitor reaches LIVE · ROS 2 in Gazebo in ~69 s and drives (0.874 m in 2 s, stack telemetry); on demand, the host switched itself off 20 min after the last session**; URDF spawn not built | `docs/v6/data/hosting/live-e2e/README.md`, `docs/v6/data/hosting/vm/README.md` |
| V6.6 Look and feel, persona journeys, v6.0.0 | **part 1 merged #91, live; journeys and portrait HUD pass on the live site**; further look and feel, hero and release wait | `docs/v6/data/journeys/`, `docs/v6/data/live/` |

## What exists (reuse before building)

Hosted sessions build on what already runs LIVE today (verified end to end on 2026-12-12, PR #85,
[`live_play.json`](../v5/data/qa-2026-12-12/live_play.json)):

| Piece | Where | What it already does |
| --- | --- | --- |
| coco-ros2 image | `docker/coco-ros2/` (entrypoint, levels, `check.py`, `gw_probe.mjs`); GHCR `coco-ros2:5.0.0` | Headless Gazebo + Nav2 + arbiter + gateway + read-only Foxglove bridge in one container; prints READY and a control code |
| Control gateway | `coco_web/platform_server.py` | coco.v1 only; `remote:=true`, `access:=code`, `origins`, `session_cap_s`, `session_idle_s`, `max_clients`; publishes only `safety.PUBLISH_ALLOWLIST` (never the wheels); STOP latch |
| Read-only topics | `foxglove_bridge` (`client_topic_whitelist: ["(?!)"]`) | Topics, TF and the ROS graph to the browser; clients cannot publish |
| Browser LIVE | `lab_web/src/live/live_source.ts`, `game/hud/LiveConnect.tsx`, `ui/LiveView.tsx`, `live/ConnectChecklist.tsx` | Play and Connect ROS 2 drive the stack; STOP wins (#85). The gateway URL is derived as "bridge port + 1, /ws": a hosted session needs a path-based URL instead |
| Public remote precedent | `docs/live/` (Tailscale Funnel, Cloudflare runbooks) | A scheduled public LIVE ran through a tunnel to the owner's machine; retired in favour of cloud sessions (M9 gate) |
| Azure precedent | another project of Gautham's runs on Azure for Students (a B-series VM with a free `*.cloudapp.azure.com` name) | Shows the subscription can host a VM and a free DNS name; nothing of it is reused here |

## V6.1 results (2026-12-12)

- **One hosted session needs 3 CPUs** (laptop, software GL like a server): the released image misses RTF 0.9 under
  software rendering even uncapped (0.65–0.70 driving: the camera's rendering holds every step). The **hosted profile**
  (camera sensor removed, 4 ms physics step; `hosting/image/`) runs at RTF 0.994–1.001 pinned to 3 CPUs, peak 1.4 GB,
  READY in 43 s, command-to-motion 186–232 ms. A Docker-style CPU **quota** halves RTF (0.43–0.48): sessions are
  **pinned** with `--cpuset-cpus` instead. Table: HOSTING.md §3.
- **Azure for Students fits one F4s_v2 (4 vCPU) in Central India:** 0.17 USD/h, so **0.175 USD per session-hour**
  (derived; one session per VM), **13.85 USD/month at 2 h a day**. The subscription has no v5/v6 quota and 3 spot vCPUs.
  The existing `leadscan` VM spends ≈ 4.66 USD/day on the same credit, and the balance isn't readable here.
- **Broker** (queue, cap, one per visitor, 10 min, renew, teardown, status, proof-of-work bot check, budget guard that
  deallocates the VM) and **infrastructure** (`deploy.sh plan|apply|verify|destroy`, cloud-init, Caddy TLS, internal
  network, host firewall, systemd hardening): 41 broker tests; **15/15 isolation attacks blocked** on a real Docker
  daemon (CI runs them every PR); load test at the cap (40 visitors) holds every rule. `deploy.sh plan` ran; **no cloud
  resource was created.**
- Site: `?view=status` says honestly that hosted sessions are not running yet (fetches nothing until deployed).

## V6.2 results (2026-12-12)

- **One Play screen** (`?view=play`): pick a world (Depot, Proving Ground, your own levels), DRIVE, and the world's
  challenge cards. Every older game is still there: on its card or under "More ways to play" (`&menu=all`, the old menu).
- **Four new in-world activities**, pure TypeScript (`lab_web/src/game/activities.ts`, 15 tests) on the browser model
  (MODEL · kinematic): **Park** in a bay (≤ 0.15 m and 15°, then hold still 1 s), **Waypoints** (5 rings), **Map the
  world** (the LiDAR marks floor; 60 % of the reachable floor), **Safety zones** (the collision monitor's three zones,
  read from COCO's own `nav2_params.yaml` and tested against it). A flag button opens a challenge sheet in the world.
- **Driven in a real browser** through the page's own keyboard controls (`play_check.mjs`, RTX 4050, desktop):
  Park 0.1 cm / 4° in 8.1–8.4 s; Waypoints 5 rings, 7.21 m straight line, 22.0–22.6 s; Map 60 % in 142.7 s (Proving
  Ground) and 424.4 s (Depot); Safety all three zones, 0 contacts. Emulated phone (Nothing Phone 1 viewport): Park
  5 cm / 6.3° in 8.1 s, Safety 3 zones. 0 page errors. JSON and screenshots: `docs/v6/data/play/`.
- The first two full runs reported Waypoints as failed in both worlds: a race in the check (it read the activity before
  the first tick), not in Play. Fixed in the check; both worlds then passed (`waypoints-rerun-*.json`). Both runs kept.
- **Correction:** an early note said the LIMIT zone's 0.4 m/s cap sits above COCO's top speed. That holds only for the
  planner (0.3 m/s). Teleop reaches 0.5 m/s, so LIMIT does cap manual driving (0.5 → 0.4); the activity says so and a
  test checks it.

## V6.3 results (2026-12-12)

- **URDF Studio** (`?view=urdf`, in the top bar): COCO's URDF (`tools/assets/coco_robo2.urdf`, generated from the xacro
  the v5.0.0 container uses, unchanged since `a6731ac8`) as a 3D robot, a link/joint tree, an inspector and the XML side
  by side. Click a link (in the tree or in 3D) to highlight it and select its XML; sliders move the joints; toggles for
  visual, collision, inertia (equivalent boxes) and frames/axes; plain-language explanations. Labelled MODEL · kinematic.
- **Edit:** CodeMirror XML editor; the 3D rebuilds as you type when there is no error, and keeps the last good robot
  (with the error and its line) when there is one. Validation names unknown parent/child links, loops, two parents,
  several roots, missing inertia on a moving link, impossible inertia, bad limits, leftover xacro. Guided edits on COCO:
  wheel radius (cylinders, meshes, inertia, base height), a sensor mount, a 5 cm longer arm. "Changes" shows the diff.
- **Plain URDF only:** xacro in the browser was not verified, so xacro is named and refused with the command to expand it.
- **Import:** a .urdf or a .zip (STL, DAE, OBJ), limits checked before inflating (25 MB zip, 80 MB inflated, 30 MB a file,
  400 entries, 2 MB URDF); `package://` and relative paths resolve only inside the zip. Nothing is fetched by a robot: a
  sealed loading manager, textures removed, the CSP. Lights and cameras inside CAD files are dropped (TurtleBot4's
  bumper DAE carries a light that washed the robot out to white).
- **Share and download:** a link carrying the URDF in its #fragment (never sent to a server), the URDF, and a
  "Gazebo-ready copy": only allowlisted plugins (`gz-sim-joint-state-publisher`, `-joint-position-controller`,
  `-odometry-publisher`, and `-diff-drive` only with the drive template), no sensors, no ros2_control, no textures, no
  mesh outside the upload; the sanitiser re-checks its own output. Driving is said plainly to need V6.5.
- **Library:** urdf-loader 0.13.1 (Apache-2.0, © California Institute of Technology), recorded in DESIGN_ASSETS.json
  with its checksum and licence file; `@codemirror/lang-xml` and `@lezer/xml` added to the CodeMirror entry.
- **Found on the way:** COCO's committed URDF begins with a comment containing `--`, which XML forbids and browsers
  refuse. The Studio changes only that comment when loading; the committed file and its recorded sha are unchanged.
- **Checked** (`urdf_check.mjs`, real Chromium on the RTX 4050; desktop and emulated phone): COCO 16 links / 15 joints,
  every mesh drawn; the three guided edits valid; a broken edit named at its line with the last good robot kept; the share
  link reopens identical text; the download equals the editor. Public robots (ROS 2 Jazzy install, Apache-2.0, not
  committed; README says how to rebuild them): TurtleBot3 Waffle 13 links (its 4 meshes are reported missing: the
  installed URDF names `models/X.dae`, the files are in `models/turtlebot3_model/meshes/`), TurtleBot4 (expanded by ROS's
  xacro) 32 links with every DAE mesh, RRBot 6 links. A hostile zip (URL meshes, a texture URL, `../../etc/passwd`, a
  `/tmp/evil.so` plugin): drawn, warned, and its Gazebo copy keeps only the allowlisted plugin. **0 requests left the
  site in any run; 0 page errors.** 25 unit tests (reader, validation, sanitiser, zip, edits, diff, share).

## V6.4 results (2026-12-12)

**What:** `?view=algorithms`, "How algorithms move the robot", linked from the top of Learn. It builds no new engine;
it is a path through what exists. Three core steps (planner A* vs Dijkstra, controller DWA-style sampler vs pure
pursuit, parameter: the inflation radius) and one more (MCL with and without recovery). Each step opens the existing
Compare through its existing lesson preset (same map, start, goal and seed; one thing changed), plus a link to the
recorded-Stack tour and the Concepts playground. Inside Compare, `&path=` shows a step strip with "why do they
differ?" in plain words and "Next →". "Try it in real ROS 2" is shown, disabled, with the reason (hosted sessions are
V6.5) and a pointer to Connect ROS 2; it fetches nothing. `lessonPreset` moved unchanged out of `Tours.tsx` so a test
proves the path names exactly the algorithms Compare runs.

**Checked in a browser** (`algorithms_check.mjs`, RTX 4050 ANGLE, desktop 1440×900 and emulated Nothing Phone (1)
viewport, both pass, 0 page errors): Learn → path → each step's Compare finishes with the two named algorithms and the
caption; "Next" reaches the next step; the four "Try" buttons are disabled; no horizontal overflow on the phone.

**Correction found by the check:** my first parameter caption said a bigger inflation radius "pushes paths away from
walls and can close a narrow gap". The run disagrees: on the find-a-path preset, inflation radius 0.5 → 1.2 m changed
the cost 80.04 → 83.74 and A* expansions 1,362 → 1,858, but the path got shorter (4.00 → 3.97 m) and the minimum
clearance fell (0.25 → 0.24 m) (`docs/v6/data/algorithms/desktop.json`, same on the phone run). Only the robot radius
(lethal band) can close a gap. The caption now says that, and tells the Learner to check the numbers.

**Phone layout fixes:** the step strip starts folded on a phone and sits below Compare's toolbar; Compare's controls
sheet starts closed when opened from the path (it covered the strip); Learn's phone CSS hid the path link
(`workbench.css` hides header paragraphs) and now keeps it.

## V6.6 (part 1) results (2026-12-12)

**Portrait phone top row (found reviewing the journey screenshots; a V6.2 regression on top of an older overlap):** the
top-right buttons ran over the minimap and the help button (412 × 915: Pause at x 66–110 on the minimap's 12–124, the
flag on help's 132–176; at 360 × 740 all of them). Now the icons keep row 1, GAME/SIM wraps to row 2, help sits under
the minimap, and the chip, title and challenge card each move down a step. `tools/v6/portrait_hud_check.mjs` (in CI
next to `chase_hud_check`): 0 overlaps and no overflow at both sizes (`docs/v6/data/portrait-hud/`); the phone
journeys were re-run on this layout and pass (`docs/v6/data/journeys/phone.json`).

**Home:** the first screen now has one door for each kind of visitor, each saying in one sentence what it does today:
**Play** (`?view=play`: pick a world, drive, try a challenge; "MODEL · kinematic in your browser. Real ROS 2 in Gazebo,
nothing to install: coming (hosted sessions)" while `HOSTED_SESSIONS` is null), **How algorithms move the robot**
(`?view=algorithms`) and **URDF Studio** (`?view=urdf`). Every door says MODEL · kinematic. Nothing was removed: the five
earlier cards sit below under "More ways in" with their `intent-*` ids, then the footer links. A test
(`test/v6_home_doors.test.ts`) pins the doors, the labels and the "coming" sentence.

**Journeys** (`journeys_check.mjs`: from the home page by clicking, or tapping on the phone; fresh context each, no
tutorial pre-dismissed; RTX 4050 ANGLE, on AC; 1-minute load recorded per milestone: desktop 6–11 (other sessions' browser
checks running), phone 1.7–2.3 (re-run on the portrait top-row fix below, 13:10 UTC); times are what a visitor waited here, not budgets). Both profiles pass with 0 page errors, 0 console
errors, 0 requests to another origin, no horizontal overflow, all three doors wholly on the first screen
(desktop door bottoms 826/900 px; phone 465, 649, 833/915 px):

| Journey | Desktop 1440×900 | Emulated Nothing Phone (1) portrait |
| --- | --- | --- |
| Player: home → Play → Depot → Park → PLAY → driving with the Park card | 4 clicks, 5.6 s (Play home 0.5 s, Park loaded 4.2 s) | 4 taps, 4.8 s (Play home 0.6 s, Park loaded 3.5 s; the 4th tap is "Play in portrait" on the rotate card) |
| Learner: home → path → step 1 Compare ready → Next → step 2 ready | 3 clicks, 15.8 s (step 1 5.1 s) | 3 taps, 14.3 s (step 1 4.7 s) |
| Builder: home → URDF Studio → COCO loaded (16 links, 15 joints, all drawn) | 1 click, 0.9 s | 1 tap, 1.0 s |

Evidence: `docs/v6/data/journeys/desktop.json`, `phone.json` and JPEG screenshots per milestone.

**Defect found and fixed:** on the portrait phone the Park card sat on the "FREE DRIVE · DEPOT" title and under the
tutorial card. In portrait the card now spans the width below the title and the tutorial card moves below it
(`game/game.css`, portrait only). **Check defects found on the way (not the site):** reading the folded "why" caption
on the phone waited out Playwright's 30 s default for an element that is not there (it inflated the phone's step 1
time in the first runs); and "Next" was read before the new page committed. Both fixed in the check before the recorded runs.

**Not verified:** a real phone (emulated viewport only, no CPU throttle); the journeys on the live site (needs this
merged and deployed); hosted sessions ("Try real ROS 2", V6.5); phones narrower than 412 px and landscape phones (a
quick look at 360 × 740 and 915 × 412 showed the doors starting on the first screen but not wholly on it; not part of
the check); the Player journey on landscape phones (V6.2's `play_check` covers landscape activities).

## V6.5 preparation (2026-12-12, no cloud resource)

The browser half of hosted sessions is built and tested against the real broker on this machine (HOSTING.md §7b):
`src/live/hosted.ts` (proof of work exactly as `botcheck.solve`, queue polling, token only in a header, memory only),
"Try real ROS 2" at the top of Play's Connect sheet with words for busy, closed, one-per-address and offline (the
browser model keeps running), the time left while LIVE, and `?live=hosted` from the Learners' path buttons. The CSP
gains exactly the broker's https: and wss: origins once `HOSTED_DEPLOYED` is set (tested). Nothing changes on the
live site while it is null. **Security defect found and fixed in the V6.1 broker:** a repeat request from a shared
address returned the open session's token (now refused; see HOSTING.md §7b).

## Not verified (honest list)

- On the VM: driving under load (RTF was measured with a visitor connected but not driving), user-namespace remapping,
  internet latency from India, the budget-cap deallocation itself (the same deallocate call was exercised by the
  nightly unit), and the Azure budget alert (not created: it needs an e-mail address given to Azure).
- The browser half against the real host (the site does not point at it; the same API path was driven from Python,
  and the real bridge answered over wss).
- V6.2 on a real phone (only the emulated viewport ran), and Map on the phone (desktop only).
- The URDF Studio on a real phone (emulated viewport only); OBJ meshes (only STL via COCO's pipeline and DAE were
  loaded in a browser; OBJ is parsed by three's OBJLoader but no public OBJ robot was tried).
- Spawning an uploaded robot in Gazebo, and driving it (V6.5, needs the hosted session).
- The Learners' path on a real phone (emulated viewport only), and with keyboard and screen reader beyond the
  Playwright role queries it uses.
- The four activities are marked as able to run on LIVE (`challenges.ts`), but none was run against a LIVE stack.

## V6.5 deployment (2026-12-13)

Gautham said yes to the host, asked for `leadscan` to be stopped, and for the credit to be checked
(`docs/v6/data/hosting/vm/README.md` has every number):
- **Credit:** estimated balance 11.83 USD (current 65.19, December's pending charges −53.36, nearly all `leadscan`,
  which was running as B4as_v2). **`leadscan` is deallocated**; its IP and disk still bill a little.
- **Region and size:** the subscription allows only five regions (Central India refused), and F4s_v2 had no
  capacity in any of them. Host: **Standard_D4s_v4, Malaysia West, 0.216 USD/h, cap 7 USD/month** (under the
  approved 15, to stay inside the credit). Azure's auto-shutdown doesn't exist there; an on-VM timer deallocates the
  VM at 17:30 UTC through its deallocate-only identity (exercised: the VM deallocated itself).
- **Security:** 15/15 isolation tests on the real session network. The first run failed `host_service` because the
  test used a network the firewall does not guard; the real network blocked it (`probe_host.sh`). The broker stayed
  closed until the corrected run passed. Stop condition checked, not met by real sessions.
- **A real session** through the public API: READY in 58.8–65.5 s (4 runs); the real foxglove bridge answered over
  wss; idle sessions end after 90 s.
- **RTF 0.811 / 0.814 / 0.811** with all 4 vCPUs, visitor connected, not driving. **Below the 0.9 condition** V6.1 set
  for pointing the site at the host, and no larger or faster size fits this subscription. So main still has
  `HOSTED_DEPLOYED` null; branch `v6/host-site` holds the one-line switch, tests updated.
- **The VM is deallocated.** Metered 0.515 VM-hours by the broker (≈ 0.85 h actual, ≈ 0.18 USD).

## Real ROS 2 from the website (2026-12-13)

`docs/v6/data/hosting/live-e2e/README.md`: after #94 deployed, the host was opened, updated to main and verified again
(15/15). From https://gauthamcodes.github.io/coco-labs/ Play reached **LIVE · ROS 2 in Gazebo in 69.3 s**, W for 2 s
moved COCO **0.874 m** (the stack's telemetry), a second visitor was refused in words, Disconnect ended the session;
20 minutes later the VM **deallocated itself** (idle close). One earlier run stalled at "waiting for COCO's pose"
(unexplained, recorded). Fixed on the way: `deploy.sh open/close/update` only printed their commands; a switched-off
host made the page wait for the TCP timeout (now 8 s).

## Gautham's decisions (2026-12-13)

1. **RTF 0.81 accepted**; "choose the method which consumes least": **on demand**. The VM is deallocated unless opened
   (`hosting/infra/deploy.sh open --ssh-key ~/.ssh/coco_v6_ed25519.pub`); the broker deallocates it after 20 minutes
   with no live or queued session (`idle_close_s`), the on-VM timer at 17:30 UTC, the budget guard at 7 USD. While it
   is off the site says it is switched off (it runs on demand) and Play stays in the browser model. No auto-start
   identity, no schedule: nothing more to pay for.
2. **`leadscan` stopped for now:** VM deallocated. Its static IP (≈ 3.65 USD/month) still bills: deleting it was
   refused by this session's permission check and needs Gautham's explicit go (data stays; the FQDN can be recreated).
3. **Budget alerts created** (e-mail to Gautham, given to Azure only): `coco-lab-v6` 650 INR/month (7 USD) and
   `whole-subscription` 1,115 INR/month (12 USD), at 80 % and 100 % of actual cost. Budgets are in the billing
   currency (INR, 92.909 per USD).

## Live (2026-12-12)

Merged with merge commits under the gate: #87 9727def2, #88 fe96aa41, #89 d2423eef (deploy run 48983103572, live smoke
48988440573 pass); #90 f50fedd5, #91 b5e75ba7 (deploy 48988940645, live smoke 48994512684 pass). One deploy covered
#87–#89 and one #90–#91, instead of one per PR: each deploy re-runs the full test gate (about 70 min). On the live site
(`docs/v6/data/live/`): the Learners' path check passes (desktop); the persona journeys pass on desktop (Player 4 clicks
7.0 s, Learner 3 clicks 17.0 s, Builder 1 click 2.0 s) and emulated phone (4 taps 4.9 s, 3 taps 13.8 s, 1 tap 3.0 s),
0 errors, 0 foreign requests; the portrait HUD check passes at 412 × 915 and 360 × 740. Times are what this laptop
waited over the internet, not budgets.

## Next

V6.5 waits for the answers above. The rest of V6.6 (look and feel, hero) can continue; v6.0.0 waits for V6.5.
Laptop disk: 9.8 GB free after removing six merged, clean worktrees and two unused Claude Code versions;
`/var/log` (2.7 GB) needs sudo.
