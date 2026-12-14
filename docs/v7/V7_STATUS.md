# COCO Lab V7 · status

[Prompt](V7_PROMPT.md) (Gautham, 2026-12-14). V6 history: [V6 status](../v6/V6_STATUS.md).

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V7.0 Record the prompt; free disk | **done** | this file; 487 MB of my own rebuildable scratch and builds freed (11 GB free) |
| V7.1 Honest labels ("Browser model, not ROS 2") | **done (PR, below)** | [audit](#v71-honest-labels-audit), `lab_web/test/v7_honest_labels.test.tsx`, [screens](data/v71/) |
| V7.2 Run real ROS 2 in a free GitHub Codespace | not started | |
| V7.3 Oracle Always Free investigation, arm64 image | not started | |
| V7.4 Built to last | not started | |
| V7.5 Finish V6.6; release v7.0.0 | not started | |

## Azure, as left at the start of V7 (no resource created in V7)

- V6.5's session host (`coco-lab-v6`, Malaysia West) is **parked**: deallocated, not deleted (`docs/v6/data/hosting/`).
  Its static IP and disk remain; `hosting/infra/deploy.sh destroy` removes all of it if Gautham decides.
- `leadscan`: VM deallocated; its static IP deleted at Gautham's request (2026-12-14), with the `protect-leadscan`
  lock removed for that one deletion and restored with the same note.
- The site still points at the parked host; while it is off the page says so within 8 s and stays in the browser model.

## V7.1 honest-labels audit

Every visible string in `lab_web/src` that names ROS 2, Gazebo, Nav2, RViz, a topic or /rosout was read in context
(a read-only sweep of about 40 files). Most were already honest (LIVE-only text, MODEL-tagged views, teaching text).
**Found and fixed:**

| Where | Was (visible while the browser model drives) | Now |
| --- | --- | --- |
| Play telemetry strip | `/cmd_vel v … · /odom x … · sim …`; "model" only in the aria-label | visible **MODEL** prefix (**LIVE** when live) |
| Play SIM clock bar | `Sim time · Real time · RTF · Iterations`, Gazebo's own labels; also drawn over a LIVE session with model numbers | leads with **MODEL clock (not Gazebo)**; hidden while LIVE |
| Play /rosout-style console | `INFO cmd_vel_arbiter: …`, empty state `/rosout · no events yet` | `MODEL · INFO …`; `MODEL events · none yet`; open title says "ROS 2 log format (not /rosout)" |
| Panels › graph tag | "ROS 2 graph (model of COCO's stack)" | "the shape of COCO's ROS 2 graph, drawn by the model — not ROS 2 running" |
| Play loading tip, tutorial step 4 | "the same moment as RViz would draw it" | "the browser model's moment as RViz would draw it (not ROS 2)" |
| Result screen button | "SAVE AS ROSBAG2 (MCAP)" | "SAVE MODEL RUN AS ROSBAG2 (MCAP)" |
| Hosted-sessions status page | a **LIVE** evidence badge on a page that runs nothing | no badge |

**Added:** "Browser model, not ROS 2 · **Run real ROS 2**" (`src/shell/ModelLine.tsx`) under Play's evidence chip
(the tap opens Connect to ROS 2), in the shared nav of every MODEL page (Compare, Arena, Workbench, Learn, Course,
Algorithms), and on Fleet and URDF Studio. One constant (`RUN_REAL_ROS2_HREF`) says where the tap leads; V7.2 points it
at the Codespace guide. Checked in Chromium (swiftshader) on desktop and emulated phone landscape and portrait
([screens](data/v71/)); the tap opened the Connect sheet and made no external request.
