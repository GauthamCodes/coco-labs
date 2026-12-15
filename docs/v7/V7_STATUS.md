# COCO Lab V7 · status

[Prompt](V7_PROMPT.md) (Gautham, 2026-12-14). V6 history: [V6 status](../v6/V6_STATUS.md).

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V7.0 Record the prompt; free disk | **done** | this file; 487 MB of my own rebuildable scratch and builds freed (11 GB free) |
| V7.1 Honest labels ("Browser model, not ROS 2") | **done (PR, below)** | [audit](#v71-honest-labels-audit), `lab_web/test/v7_honest_labels.test.tsx`, [screens](data/v71/) |
| V7.2 Run real ROS 2 in a free GitHub Codespace | **built; CI-measured; real-Codespace test awaits Gautham's OK** | [below](#v72-codespace-path), PR #97 |
| V7.3 Oracle Always Free investigation, arm64 image | **done (investigate only)** | [FREE_HOSTING.md](FREE_HOSTING.md), [data/arm64](data/arm64/), PR #98 |
| V7.4 Built to last | **done (PR)** | [DEPENDENCIES.md](DEPENDENCIES.md), [MAINTAINING.md](../MAINTAINING.md), [CI usage](data/ci-usage-2026-12-14.json), PR #99 |
| V7.5 Finish V6.6; release v7.0.0 | not started | |

## Gautham's answers, 2026-12-15

- **Codespace test: approved.** One 2-core Codespace on his account, from main; measure build, ready and RTF;
  check wss:// from the public site in Chrome and Firefox; drive, Nav2 goal, STOP, safe and unsafe URDF; real guide
  screenshots; delete it and confirm; record core-hours. If forwarding can't carry the connection, report honestly.
- **Old Live tab address:** remove it from navigation and links and redirect to "Run real ROS 2"; keep the code (PR #104).
- **Parked Azure host: destroy** only V6's COCO Lab resources, after listing them and confirming none is leadscan's.
- **Oracle: agreed, not pursued.** [FREE_HOSTING.md](FREE_HOSTING.md) is the record.
- Then finish V7.5, put the real screenshots in the guide, refresh the demo video, release v7.0.0, run the live smoke.

## Azure: V6's COCO resources destroyed (2026-12-15)

Listed first, then deleted; nothing outside them was touched:

| Name | Type | Resource group |
| --- | --- | --- |
| coco-session-host | Microsoft.Compute/virtualMachines | coco-lab-v6 |
| coco-session-host_disk1_8051de65… | Microsoft.Compute/disks | coco-lab-v6 |
| coco-session-hostPublicIP | Microsoft.Network/publicIPAddresses | coco-lab-v6 |
| coco-session-hostVMNic | Microsoft.Network/networkInterfaces | coco-lab-v6 |
| coco-session-hostNSG | Microsoft.Network/networkSecurityGroups | coco-lab-v6 |
| coco-session-hostVNET | Microsoft.Network/virtualNetworks | coco-lab-v6 |
| coco-lab-v6 | resource group (all six carried the tag project=coco-lab-v6) | — |
| coco-lab-v6 | budget (scoped to that group; left orphaned by the group's deletion, then deleted by its id) | coco-lab-v6 |
| role assignment b54df2ab… | the VM identity's "deallocate itself" assignment, scoped to the VM | coco-lab-v6 |
| COCO session host: deallocate itself | custom role definition (subscription) | — |

Afterwards: resource groups left are `leadscan_group` (7 resources, untouched, its `protect-leadscan` lock in place)
and `NetworkWatcherRG` (Azure's own, untouched; it holds a free `NetworkWatcher_malaysiawest` that Azure created
alongside V6's network). No resource is tagged or named coco; no custom role; budgets left: `whole-subscription`.
COCO's last costs (Azure reports a day late): ₹13.35 (Dec 12), ₹29.21 (Dec 13), ₹9.76 (Dec 14); with nothing left,
nothing further can bill.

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

## V7.2 Codespace path

Built: `.devcontainer/` (FROM `coco-ros2:5.0.0` by digest, hosted profile, starts the stack, makes ports 8765/8766
public, prints a link carrying the control code in the `#fragment`), the site's **Run real ROS 2** page
(`?view=ros2`) and Codespace panel in Play's Connect sheet, and URDF spawning (`coco_web/coco_web/spawn.py`:
box/cylinder/sphere only, 64 KB, 50 links, no meshes, plugins, sensors or file references). GitHub's quota and
machine facts, quoted with sources: [CODESPACES.md](CODESPACES.md).

**Measured, evidence class LIVE on a GitHub runner capped like the smallest Codespace (2 CPU, 8 GB), not a
Codespace:** `codespace-check.yml` run [49322348066](https://github.com/GauthamCodes/coco-labs/actions/runs/49322348066)
(PR #97's head) built the devcontainer with the devcontainers CLI and ran it:

| | |
| --- | --- |
| container start to READY (control code written) | 42 s (build 74 s, cached base) |
| Gazebo RTF, three 30 s windows | 0.832, 0.828, 0.812 (CPU 201 %, memory 1.29 of 8 GiB) |
| gateway checks | drive moves COCO, STOP latches and holds, Nav2 goal reaches Nav2, primitive URDF spawned **upright** in 3.3 s, a `<gazebo>`/plugin URDF refused: all pass |

**Not verified:** a real Codespace (machine provisioning time, GitHub's public port forwarding carrying WebSockets
to the Pages site, the guide's screenshots). That needs Gautham's GitHub account and his OK (V7 prompt).
