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

## V7.2 in a real Codespace (2026-12-15, Gautham's account, approved)

One `basicLinux32gb` (2-core) Codespace from main, created by `gh codespace create`, opened in Chrome (VS Code in
the browser), then **deleted** (`gh codespace list` empty; the API's total_count 0). Evidence:
[data/codespace-real/](data/codespace-real/). Evidence class: **LIVE** (COCO's stack in a real Codespace, driven from
the public site).

| | |
| --- | --- |
| first build (create request → container start) | **4 min 58 s** |
| stack ready (container start → ready.json / control code) | **3 min 14 s / 3 min 17 s** |
| create → ready | **8 min 12 s** |
| Gazebo RTF, idle, three 30 s windows | **0.521, 0.536, 0.529** (CI at the same size: 0.81–0.83); CPU 0 % idle, GitHub warned "High codespace CPU (100%)" |
| wss:// through the forwarded ports | **works**: both sockets `wss://<codespace>-8765/8766.app.github.dev` from gauthamcodes.github.io; `/healthz` 200 with no sign-in |
| Chromium (Playwright) | **pass**: LIVE, code removed from the address bar, drive 0.267 m, Nav2 goal 0.731 m, STOP latched and held (0 m), sample cart created **upright**, `<gazebo><plugin>` URDF refused |
| Firefox (Playwright) | **pass**: the same; drive 0.378 m, goal 0.998 m |
| a third (recorded) Chromium run | pass; the release demo's LIVE part |
| lifetime / core-hours | 23 min 42 s → **at most 0.79 core-hours** of 120 (the billing API needs a scope not requested; GitHub's billing page has the exact figure) |

Found on the way, and fixed or written into the guide (PR #104):
- VS Code asks "Do you trust the authors…" before the terminal runs `coco-codespace`; the guide says to choose Trust.
- The gateway latches STOP when a driver connects; the guide says to press R (HOLD) first.
- A tap only places the goal; AUTO (F) sends it to Nav2 (the guide said "tap the floor for a Nav2 goal").
- A refused URDF was said only in the status line; the spawn box stayed at "Spawning…" (now said in the box).
- The MODEL-vs-LIVE panel showed through the Connect sheet (now hidden while the sheet is open).
- RTF is lower than the CI estimate: the guide states the measured times, not the CI ones.

Not verified: branded Google Chrome (this laptop's Chrome has WebGL off, so Play shows its no-3D page; Playwright's
Chromium is the same engine); a visitor's first-ever Codespace on a free account (this was the owner's account); RTF
while driving; the VS Code server's own CPU share.

## v7.0.0 released (2026-12-15/16)

| | |
| --- | --- |
| #104 (Live tab → Run real ROS 2, real guide screenshots, fixes) | merged 47ae6610; first deploy run 49610924786 hit the known `update_isolation` page.reload flake (deploy skipped, site unchanged); rerun 49622662466 deployed; smoke 49633843529 PASS; live screenshots match docs/v7/data/guide/sha256.txt |
| #105 (CHANGELOG, CITATION 7.0.0) | merged a1514c48; deploy 49634459730; smoke 49645293292 PASS; the live site shows 7.0.0 |
| GHCR | `coco-ros2:7.0.0` = `latest` = `sha-a1514c48bfb9`, digest sha256:c820c430e8328880b75014aa21d55dbd57d6179fc159fcde5aa440fcdaea1cf3 (run 49634459265, pushed only after every check passed) |
| Release | tag v7.0.0 on a1514c48, https://github.com/GauthamCodes/coco-labs/releases/tag/v7.0.0, Latest, asset coco_lab_v7_demo.mp4 (2,838,328 B, 56 s: create → ready → LIVE drive, goal, STOP, spawn) |
| Dependabot | #100 (tornado) merged by the gated automerge as faa03d07; #103 (npm group) open |

Still pinned: `.devcontainer` uses coco-ros2 5.0.0 by digest (the image that was tested in the real Codespace); moving it to 7.0.0 is a separate change with its own Codespace check.
