# COCO Lab V8 · status

[Prompt](V8_PROMPT.md) · started 2026-12-16 · base: v7.0.0 (a1514c48). V7's record: [V7 status](../v7/V7_STATUS.md).

## Gautham's answers, 2026-12-16

| Answer | Done |
| --- | --- |
| merge #106 | merged 068678c5 (docs only) |
| merge Dependabot #103 if every check is green | **not merged: not green.** Its `lab_web` jobs fail at "schemas are fresh": the npm group bumps the protobuf code generator, so `coco_schemas/scripts/generate.py` no longer reproduces the committed `lab_web/src/schemas/gen` (run 49431310826). Merging it means regenerating protocol code: a question for Gautham, not a silent fix |
| move the Codespace to 7.0.0, verify with one Codespace test | `.devcontainer/Dockerfile` FROM coco-ros2:7.0.0 by digest (sha256:c820c430…); the Codespace test is pending |

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V8.0 measurement harness: stages, RTF idle / driving / Nav2, CPU per process, container round gate | **done** (PR #107): baseline below | `docker/coco-ros2/profile_stack.sh`, `drive_load.mjs`, codespace-check |
| V8.1 start time (prebuilds, smaller image, parallel start) | prebuild cost check done (below); **enabling waits for Gautham's yes**; image and GitHub's share to be split in the Codespace test | |
| V8.2 simulation speed ≥ 0.8 driving on 2 cores | variants screened (below); repeats and full gates running | `docker/coco-ros2/variant.py` |
| V8.3 waiting screen: real progress, MODEL meanwhile, auto switch to LIVE | **built** (PR #107): stand-in check passes in Chromium and Firefox; not yet seen in a real Codespace | `data/wait/` |
| V8.4 first-visitor script + "How did it go?" issue link | **done** (PR #107) | [FIRST_VISITOR_TEST.md](FIRST_VISITOR_TEST.md), `.github/ISSUE_TEMPLATE/first-visit.yml` |
| v7.1.0 | after 1–3 | |

## Prebuild cost check (GitHub's docs, read 2026-12-16)

Sources: docs.github.com billing for Codespaces; about prebuilds; configuring prebuilds.

- Prebuild **storage is billed to the repository owner** (this repo: Gautham's personal account), $0.07 per GB-month,
  measured hourly; **each region and each retained version is a separate prebuild**. GitHub Free includes
  **15 GB-month** of Codespaces storage and 120 core-hours a month.
- **Creating** a prebuild runs a GitHub Actions workflow whose runner compute "can draw from your included compute
  usage" (the docs do not say whether a public repository's free Actions minutes cover it).
- A visitor's own Codespace (compute and its storage) is billed to the visitor, not to the owner.
- With **no payment method**, usage is **blocked** when the quota is used up; nothing is charged. With a payment
  method, usage beyond the quota is charged up to the budget.
- Controls: regions (default all), template history 1–5 versions (default 2), trigger "on configuration change"
  (only devcontainer.json and its Dockerfile) or scheduled. No option to limit machine types.

Estimate for one prebuild (not measured: only GitHub's own prebuild shows its size): the 7.0.0 image unpacks to
**2.68 GB** (run 49634459265), the repository is **0.78 GB** (GitHub API `size`); with the working tree and VS Code
server, **about 4–5 GB**. Minimal configuration (1 region, 1 version, on configuration change): **about 4–5 GB-month
of the 15 included**, held all month, plus one prebuild run per devcontainer change. Every extra region adds the
same again; template history 2 doubles it while a new version is built.

## V8.0 baseline: coco-ros2 7.0.0 as shipped, a GitHub runner capped like a 2-core Codespace

Run 49726471890 (codespace-check, `--cpus 2 --memory 8g`). Evidence class LIVE on a runner, not a Codespace.

| | |
| --- | --- |
| devcontainer build (pull included) / container to READY | 60 s / 57 s |
| stack stages | Xvfb 3 s · /scan 7 s · Nav2 active 30 s · AMCL 2 s · gateway 1 s |
| RTF idle | 0.66, 0.66, 0.68 |
| RTF teleop (gateway at 10 Hz + a bridge subscriber; 12.9 m driven) | 0.67, 0.73 |
| RTF Nav2 round | 0.79, 0.72, 0.85 |
| CPU (top, per process, 100 % = one core) | gz sim 86 · Nav2 container 35 · gateway (Python) 27 · arbiter 12 · odom_relay 10 · cmd_vel_relay 8 · foxglove_bridge 8 · ros_gz_bridge 6 · actors 3: ≈ 196 % of 200 % |
| round gate | **10/10 runs, 40/40 legs** |

The real Codespace (2026-12-15, 5.0.0) took 3 min 14 s to READY where this runner takes 57 s, and ran at RTF 0.52–0.54:
the runner is a stand-in, not a Codespace.

## V8.2 first screen, one run each (runs 49729931447…49729975369)

| variant | RTF idle | teleop | Nav2 | screening gate |
| --- | --- | --- | --- | --- |
| step8 (physics 8 ms) | 0.998 | 0.99 | 0.99 | 3/3, 12/12 legs; but the profile's Nav2 round (after 75 s of teleop, from wherever teleop ended) 1/4 |
| bridgelite (camera topics off ros_gz_bridge) | 0.85 | 0.78 | 0.79–0.82 | 3/3, 12/12 |
| navpub (costmaps published 1 Hz) | 0.69 | 0.63 | 0.63 | 3/3, 12/12 |
| clock50 (Python nodes on a 50 Hz /clock) | 0.67 | 0.62 | 0.61–0.64 | 3/3, 12/12 |
| lidar5 (LiDAR 5 Hz) | 0.62 | 0.60 | 0.51–0.56 | 3/3, 12/12 |
| novoxel | not applicable: the Depot's Nav2 file has no voxel layer (the variant stopped the container, as designed) | | | |

Not conclusive: lidar5 and navpub measured BELOW the baseline, so runner-to-runner differences are as large as some
effects. Next: repeats (base ×3, bridgelite ×2), CPU model recorded, the Nav2 round moved first (from the start pose),
step8 and step8+bridgelite with the full 10-run gate.

## V8.2 repeats on one CPU model (runs 49732084676…49732178290), and the choice

GitHub's runners vary by CPU model; the 0.67 baseline above ran on a slower one. The profile now records the CPU
model and runs the Nav2 round first, from the start pose. Same model (Intel Xeon 6975P-C / 6973P-C):

| config | runs | RTF idle | RTF Nav2 round | RTF teleop | round gate | legs: end error median / max · time median / max |
| --- | --- | --- | --- | --- | --- | --- |
| baseline (4 ms) | 49732084676, 49732108237 (+ 49732096289 gate only) | 0.84–0.88 | 0.80–0.82 | 0.79–0.80 | 9/9, 36/36 | 0.216 / 0.259 m · 8.9 / 23.0 s |
| bridgelite | 49732132260 (+ 49732120187 gate only) | 0.88–0.90 | 0.83–0.85 | 0.83 | 6/6, 24/24 | 0.223 / 0.259 m · 8.4 / 20.0 s |
| **step8 (8 ms)** | 49732143616, 49732155276 | 0.998 | 0.99 | 0.99 | **20/20, 80/80** | 0.214 / 0.257 m · 6.8 / 15.2 s |
| step8 + bridgelite | 49732167108 | 0.998 | 0.99 | 0.99 | 10/10, 40/40 | |
| step8 + bridgelite, AMD EPYC 9V45 | 49732178290 | 0.92–0.98 | 0.86–0.90 | 0.85–0.92 | 10/10, 40/40 | 0.204 / 0.266 m (both step8+bridgelite runs) · 6.7 / 19.5 s |

**Chosen: the 8 ms step alone**, baked into the devcontainer through `hosted_profile.py … 0.008`
(`Dockerfile.hosted` keeps 4 ms). At 0.99 the simulation is no longer short of CPU on these runners; bridgelite
adds nothing measurable on top, so the bridge file stays unchanged. Behaviour: every leg reached, end error
unchanged (Nav2's goal tolerance is 0.25 m; both configs end 0.20–0.27 m from the goal centre), legs quicker
because they run at real time. Not measured: contact-heavy physics (the arm, the gripper, pushing objects) at
8 ms; the Codespace's Play uses driving and Nav2 only. A real Codespace is slower than these runners (V7: RTF
0.52–0.54 where a runner gave 0.66), so its number is measured in the Codespace test, not assumed.

**Baked config confirmed** (run 49742242492, the devcontainer as committed, no variant, AMD EPYC 9V74): RTF idle 0.99,
Nav2 round 0.99 (4/4 legs), teleop 0.99/0.99; round gate **10/10 runs, 40/40 legs**; build 69 s, READY 46 s;
stages Xvfb 3 s · /scan 6 s · Nav2 active 16 s · AMCL 1 s · gateway 3 s (baseline 3 · 7 · 30 · 2 · 1).

**Parallel start: measured, not changed.** Nav2 has to wait until the robot is placed at the level's start pose and
its controller reloaded (AMCL would otherwise start from the wrong pose); what could start in parallel (the
bridge, odom_relay) already starts in under a second. The real gain was Nav2 activating faster once the simulation
runs at real time (30 s → 16 s).
