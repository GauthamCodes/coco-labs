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

## The real Codespace test (2026-12-16, Gautham's account, approved once; deleted afterwards)

One `basicLinux32gb` (2-core) Codespace from main @ 18308a51 (V8 merged), created by `gh codespace create`, opened in
Chrome (VS Code in the browser) and **deleted** at 11:54:49 UTC (`gh codespace list` empty; the API's total_count 0).
Lifetime 26 min 28 s, **at most 0.88 core-hours** of the 120 free. Evidence: [data/codespace-real/](data/codespace-real/)
(timings.json, real_wait_chromium.json, rtf_remote.json, drive_*.json, four screenshots). Evidence class: LIVE.
The machine: AMD EPYC 7763, 2 cores, 7.9 GB (the CI runners that gave 0.99 were newer EPYC 9V45/9V74 and Xeon 6975P).

| | V7 (2026-12-15, 5.0.0 image) | **V8 (2026-12-16)** |
| --- | --- | --- |
| create request → container started (GitHub's build) | 4 min 58 s | **5 min 48 s** |
| container → link printed | (after READY) | **4 s** |
| container → stack READY | 3 min 14 s | **2 min 47 s** (gazebo +6 s · robot +42 s · nav2 +98 s · gateway +165 s) |
| create → READY | 8 min 12 s | **8 min 46 s** |
| RTF idle | 0.52–0.54 | 0.49–0.56 before driving, 0.54–0.61 after |
| RTF teleop (75 s through the public gateway, 5.0 Hz telemetry) | not measured | **0.49–0.51** |
| RTF Nav2 round (4/4 legs reached, end error 0.17–0.27 m) | not measured | **0.50–0.53** |
| waiting screen | none | creating → container → (connected) → **LIVE**; MODEL until LIVE; link handed over; code gone from the address bar; wss only |

RTF was measured with `rtf_remote.mjs` (/clock over the public bridge), which agreed with Gazebo's own /stats to
0.002 in CI (run 49784112970). CPU (top, 10 s, after driving): load 11.6, idle 2.2 %; gz sim 90 %, Nav2 29 %, the
gateway 25 %, the arbiter 10 %, odom_relay 9 %, cmd_vel_relay 6 %: the same shares as the runners, on cores that do
about half the work.

**Not met: RTF ≥ 0.8 while driving in a real Codespace.** The 8 ms step took the runners from 0.79–0.82 to 0.99
but did not move a real Codespace (V7 at 4 ms: 0.52–0.54 idle; V8 at 8 ms: 0.49–0.56 idle, 0.49–0.53 driving). On
these cores the simulation is not the only cost: every process is starved, so physics alone cannot reach 0.8.
Not tried in a real Codespace (each try uses Gautham's hours; one test was approved): fewer Python nodes in the
loop (the gateway, the arbiter, both relays are 50 % of a core together), a 4-core machine (the visitor's choice
and cost), a lighter Nav2.

**Found and fixed: the control port's forward was lost.** The V8.3 status page held 8766 until the gateway started
and closed it a moment before the gateway bound it; GitHub's port forwarding dropped the forward (VS Code still
listed it as Public, with no address; its URL answered 404), so the page stayed at "container" and never went LIVE.
Restored by hand (Stop Forwarding, Add Port 8766, Public): LIVE 75 s later. Fixed in V8.5: the status page and the
gateway both bind with SO_REUSEPORT and the status page stops only once the gateway is listening (the port never
closes; `port_gap.py` in CI fails on a single refused connection, and fails against the old order), and
`coco-codespace` retries making the ports public for 90 s (the automatic terminal's first try failed) and, after
READY, checks the public URL from outside and says exactly what to click if it is not reachable. Not verified in a
real Codespace (a second test needs Gautham's yes).

## V8 close: Gautham's decisions (2026-12-17)

[Verbatim](V8_CLOSE_PROMPT.md). In short: release v7.1.0 now, stating the speed result honestly; prebuild approved
(1 region Southeast Asia, 1 kept version, rebuild only on devcontainer changes; stop if GitHub shows a charge rather
than a block); one combined Codespace test (port fix in Chrome and Firefox, click → driving with the prebuild);
test grasp and gripper close at 8 ms before manipulation is offered in LIVE; one speed attempt of at most 3
Codespace core-hours, plus an honest sim-speed label in the UI; #103 regenerated and merged if green, else closed
and pinned. Then stop.

## V8 close 1 and 6: v7.1.0, Dependabot (2026-12-17)

| | Result |
| --- | --- |
| #109 release (CHANGELOG, CITATION) | merged df9f781c; exact-head CI 6/6, local `lab_web/tools` 334 passed |
| #110 pin (pyodide, @bufbuild/protobuf, @bufbuild/protoc-gen-es in dependabot's npm ignore list) | merged cefb7872; the browser job first hit the known `update_isolation` page.reload flake (as #104), passed on rerun of the same head |
| #103 Dependabot group | closed: regeneration was clean (only the `protoc-gen-es v2.17.0` header in 22 files), but its pyodide 314.0.8 broke every Pyodide test and the build |
| Deploy | first dispatch cancelled by the workflow's concurrency rule (the #110 merge started a push run); run 50103447274 deployed cefb7872, deploy-pages step success |
| Live smoke | run 50115431279 PASS |
| Tag, release | `v7.1.0` on cefb7872 (the deployed commit); [release](https://github.com/GauthamCodes/coco-labs/releases/tag/v7.1.0), Latest; notes add "not yet verified": the port fix in a real Codespace and start time with a prebuild |
| GHCR 7.1.0 | run 50116205431 built and passed every test but refused to push by design ("release tag only from main": I dispatched on the tag); run 50118934616 on main: `packages_round` failed once with "bt_navigator not active in 300 s" (the run before on the same commit passed 2/2; not seen before, recorded here); rerun pending |

## V8 close 4: contact physics at the 8 ms step (2026-12-17, CI, LIVE)

`docker/coco-ros2/contact_check.py` runs inside the devcontainer image (codespace-check, `contact=true`), on the
same trajectory topics the gateway's `set_arm` / `set_gripper` use: arm to a pose and hold 8 s; gripper open, then
closed, 5 s each; a `pick_target` cylinder spawned under the palm, welded by `/magnet/pick_target/attach`, lifted
and swung; released (`detach`); then, with no magnet, a free cylinder between the open fingers and the fingers
closed on it. 4 runs per step; 8 ms is the image as shipped, 4 ms is the `step4` variant. Each record states the
running world's `<max_step_size>` (the first pair predates that field: its step is in the container log).
[Records](data/contact/).

| | 8 ms (shipped) | 4 ms |
| --- | --- | --- |
| arm and gripper reach and hold | exact (error 0.000, std 0.000) | exact |
| magnet grasp, distance object-palm range during lift and swing | 2.0, 2.9, 2.4, 3.0 mm | 2.8, 1.9, 2.5, 2.3 mm |
| after release, height range over 3 s | 0.2, 0.45, 0.45, 0.45 mm | 3.2, 2.6, 2.7, 0.8 mm |
| fingers closing on a free object (3 clean repeats) | pushed 3.4–3.7 cm, then still (≤ 0.3 mm) | pushed 2.3–6.7 cm, then still (≤ 0.3 mm) |
| object thrown | never | never |

**Decision: 8 ms for every session, manipulation included.** Nothing is unstable at 8 ms; the object settles
after release more steadily at 8 ms than at 4 ms.

What this does and does not show:
- The arm and gripper joints are commanded by position through `gz_ros2_control`, so their tracking is exact at
  either step: the step can only show in contact.
- The magnet is a weld joint (DetachableJoint): it holds rigidly at either step. The fingers alone do not hold a
  free object at either step: it is pushed, and comes to rest on something about 0.2 m up. That matches the
  design ("the magnet holds the object", AGENTS.md).
- In 2 runs `grasp_spawned` is false while the grasp was measured: the create service's reply timed out though
  the object was created (it sat exactly the spawn offset, 0.045 m, below the palm). A harness timing artifact,
  not physics.
- The first squeeze pair (runs 50083411732, 50083435880) had the released `pick_target` lying where the squeeze
  object spawns; the three later repeats remove it first. Only those three are in the squeeze row.
- 4 runs per step on CI runners, not a rate. The website's LIVE UI does not offer the arm or the gripper today
  (the coco.v1 protocol does).

## V8 close 5: the speed attempt (2026-12-17/18; budget 3 Codespace core-hours, reached)

**CI first (free).** Four cumulative changes, each behind a `variant.py` knob, each through the 10-run round gate
on a runner capped like a Codespace (2 CPUs, 8 GB): `rates` (LiDAR 10 → 5 Hz; costmap updates local 5 → 2 Hz,
global 5 → 1 Hz; costmap publishing → 1 Hz), `+navlite` (smoother, route server, waypoint follower and docking not
started), `+bridgelite2` (16 unused bridge topics off: camera and the four fetch targets' magnets), `+pylite` (the
`/odom` and `cmd_vel` Python relays as C++ `topic_tools relay`). Every one: gate 10/10, 40/40 legs (runs
50082453723, 50082473324, 50082496313, 50082518252). Runners already hold 0.99 of real time, so CI cannot show a gain.

**Real Codespaces (Gautham's account; 2 cores, AMD EPYC 7763; measured from outside over the public ports;**
[records](data/codespace-speed/), [scripts](data/codespace-speed/scripts/)**).** One Codespace from the
measurement-only branch `v8/speed-real` (never merged: sshd + a wrapper that restores pristine files and takes the
variant from `/workspaces/coco_variant`), stopped and started between variants.

| Real-time factor (15 s windows) | idle | driving (teleop) | during the Nav2 round |
| --- | --- | --- | --- |
| Codespace 1, baseline (2026-12-17 17:49 UTC) | 0.65, 0.65, 0.65, 0.65 | 0.58, 0.55, 0.55, 0.57 | 0.57, 0.55, 0.57, 0.57 |
| Codespace 2, baseline (00:50 UTC) | not measured (port not yet public) | 0.47, 0.53, 0.51 | 0.49, 0.52, 0.52, 0.50 |
| Codespace 2, `rates` (01:23 UTC) | 0.77, 0.79, 0.78 | 0.67, 0.70, 0.69 | 0.71, 0.69, 0.72, 0.72 |

- **`rates` helped:** driving 0.47–0.53 → 0.67–0.70 in the same Codespace (one run each). Gazebo's CPU while
  driving 72 → 68 %. **Shipped**: baked into the Codespace image at build time (`.devcontainer/Dockerfile`), so a
  stop/start never re-applies it. CI round gate on exactly that build (run 50201934925, commit 38eafce2):
  10/10, 40/40 legs; its build log shows the two changes applied. The 0.8 target is still not met.
- **`navlite`, `bridgelite2`, `pylite`: not measured in a real Codespace** (the budget ran out). They pass the CI
  gate and stay as off-by-default knobs; nothing in them is shipped.
- **No valid real-Codespace Nav2 round, for either configuration.** My script drove by hand BEFORE the round, and
  the round's goals are relative to where COCO then stands: in Codespace 2 they fell where Nav2 could not reach in
  90 s (baseline 0/4 legs, `rates` 0/4, legs "executing" at the 90 s limit). Codespace 1's round (3/4 legs, the
  4th cut by the laptop's suspend) started where the drive had left COCO too. The CI gate runs the round first,
  from the start pose, and that is the gate this change passes. A harness defect, recorded, not a stack result.
- Machine-to-machine spread is large: the same baseline drove at 0.55–0.58 in Codespace 1 and 0.47–0.53 in
  Codespace 2 (2026-12-16's test: 0.49–0.51). Compare within one Codespace only.

**Core-hours (upper bounds from timestamps; GitHub's billing page has the exact figure, and reading it needs a
`user`-scope token I did not take):**
- Codespace 1 (`potential-journey-…`): created 17:40:50 UTC. The laptop suspended at 17:54:41 mid-measurement, the
  30-min idle timeout stopped the Codespace, and the 1 h retention deleted it. ≤ about 0.75 h × 2 cores ≈ **1.5**.
- Codespace 2 (`reimagined-spoon-…`, 10-min idle timeout, a guard deleting it 44 min after creation): created
  00:44:02; a Codespace stop/start took 20 min (assumed about 2); the guard's delete at 01:28 was undone because
  my measuring script's `gh codespace ssh` restarted the shutting-down Codespace; I stopped my scripts and deleted
  it at 01:31:10 (`gh api user/codespaces` → 0). 47 min × 2 cores ≈ **1.57**.
- **Total: up to about 3.07 core-hours, about 0.07 over the 3 approved.** Then stopped, as the budget says.

Lessons for the next real test: run the Nav2 round first from the start pose; set port visibility and wait for
it before the first measurement; never poll a Codespace with `gh codespace ssh` after a cap (it restarts it); a
Codespace stop/start took 20 min while creating Codespace 2 took 5½ min (00:44:02 → 00:49:36), so a fresh
Codespace per variant is cheaper than a restart.

## V8 close: shipped, and what is left (2026-12-18)

| | Result |
| --- | --- |
| #113 (contact check, `rates` in the Codespace image, sim-speed label) | merged 2771b97d; exact-head CI 19/19 incl. its own 10-run round gate; local vitest 805/805, build, check_dist [], lab_web/tools 334 |
| Deploy | run 50321734498: attempt 1 hit the known `update_isolation` page.reload flake; attempt 2 failed `live_play_controls` (driver touch-hold); the same tree passed it in PR CI and 5/5 locally, and the strip sits far from the HOLD button, so recorded as a flake; attempt 3: deploy-pages success |
| Live smoke | run 50348441872 PASS |

Not verified (owed):
- **Prebuild (item 2): not created.** GitHub's form says "Prebuilds consume storage space that will incur a
  billable charge." Gautham's rule: stop and ask if GitHub shows a charge rather than a block. Asked; unanswered.
- **Combined Codespace test (item 3): not run.** The port fix from the public site in Chrome and Firefox, and click
  → driving with the prebuild, wait on the prebuild and on new core-hours (the speed attempt used up to ~3.07).
- The `rates` gain was measured once per configuration in one real Codespace; no valid real-Codespace Nav2 round.
- The LIVE sim-speed label is tested in unit tests and appears only with a live stack; not yet seen on a real one.

## V8 close 2 and 3: prebuild and the combined Codespace test (2026-12-18)

Gautham, 2026-12-18: "Yes" (the billing page shows no payment method and a Codespaces spending limit of $0). He
asked for: the prebuild (Southeast Asia only, 1 kept version, rebuilt only when the devcontainer changes), then
one combined Codespace test (the port fix in Chrome and Firefox, click → driving with the prebuild), deleted
afterwards. Evidence: [docs/v8/data/combined-codespace/](data/combined-codespace/) (`timeline.json`, both
`real_wait` records, `drive_teleop.json`, screenshots). The control code is in none of them; I checked by
grepping the files and looking at the screenshots.

**Prebuild.** Configured in the repository's Codespaces settings: branch main, `.devcontainer/devcontainer.json`,
trigger "Configuration change", region "Southeast Asia" only, template history 1. The settings page shows "main ·
Available in 1 region".
- First build: run 50354907144, 17:56:34 → 18:13:04 UTC (16.5 min), success.
- **One region turned out to be two locations.** The job's `TARGET_VSCS_LOCATIONS` was `CentralIndia SouthEastAsia`.
  The template was built in CentralIndia and then copied to SouthEastAsia ("Copying prebuild template to
  'SouthEastAsia' location"). The Codespace I asked for in `SouthEastAsia` was placed in CentralIndia.
- **Size and storage: not yet known.** Neither the run log nor the settings page states a size. The billing page
  (read in Gautham's browser before and about 6 h after the test) still showed the month's Codespaces usage as
  2.05 h of 2-core compute and 0.02 GB-months of storage, billed $0.00. Its data reached only 2026-12-18 00:00.
  The prebuild's storage will appear there as "Codespaces storage".

**Combined test (Codespace from main at 2771b97d; site = the public Pages deploy of 2771b97d).**

| Stage (UTC, 2026-12-18) | Time | From PLAY |
| --- | --- | --- |
| Chromium: PLAY pressed on the public site's waiting screen (before the Codespace existed) | 18:15:00.1 | 0 s |
| `gh codespace create` requested (operator) | 18:15:29 | 29 s |
| Available (prebuild=true) | 18:15:54 | 54 s (**25 s after the request**) |
| VS Code web opened; Trust; terminal: "link ready in 6 s"; ports public | 18:16:06 | 66 s |
| Link read from the terminal by the operator and opened in tab B; handed to tab A | 18:17:39.4 | 159 s |
| Page stage: nav2 → connected | 18:17:53.0 → 18:18:40.5 | 173 → 220 s |
| **Chromium LIVE** | 18:18:52.9 | **233 s** (179 s after Available) |
| **Firefox LIVE** (same Codespace, fresh browser) | 18:19:28.1 | 3.0 s after its PLAY |
| **Driving**: `drive_load --teleop 30` over the public wss gateway; claim and set_mode acked | 18:19:37.5 → 18:20:09.6 | **6.19 m in 30 s**, telemetry 5.1 Hz |
| Codespace deleted; `gh api user/codespaces` → 0 | 18:20:19 | |

- **Port fix: verified from the public site in both browsers.** `real_wait` passed every check in Chromium and
  Firefox: stages never go back, MODEL until LIVE, link handed over, link tab forgets the code, LIVE, wss only.
- **What the times include.** The 29 s before the create request and the 93 s from VS Code to the link are
  operator time: this test reads the terminal through a browser. The stack starts with the Codespace, so the page
  saw it already at nav2. Driving started 44.6 s after LIVE because Firefox ran first; the first-motion latency
  was not recorded.
- **The LIVE sim-speed label was seen on a real stack**: "Simulation running at 0.6× real time" (Firefox LIVE
  screenshot). This was owed above.
- **Core-hours:** Codespace lifetime 18:15:34 → 18:20:19, 285 s × 2 cores = **0.16 core-hours** (upper bound).
  The prebuild's 16.5-min build ran as a GitHub Actions job on this public repository; how GitHub bills it will
  show on the billing page.

## V8 close: the two flaky browser checks (2026-12-18)

Gautham: "fix the two flaky browser checks … find the cause rather than adding retries, and prove each passes 20
of 20 times in CI." Evidence: [docs/v8/data/flaky/](data/flaky/).

**1. Service-worker reload timeout (`update_isolation_check.mjs`).**
- **Cause: the test, not the site.** The wait for build B to take over the open page was an async predicate.
  Playwright's `waitForFunction` does not await one: the returned Promise is truthy, so the wait passed at once.
  An always-false async predicate resolved in 71 ms.
- The 20 snapshots that followed messaged A's worker while B was installing. In both CI stalls I read (jobs
  154401667029 and 155226228846), Chromium had begun stopping A to activate B. One message restarted A (worker 0:
  stopping, stopped, starting within 12 ms), and B stayed "installed" for 17 s. The notice never showed, and the
  reload's navigation was answered by A as it was killed; it never completed.
- **Reproduced:** `tools/v8/sw_takeover_repro.mjs`, local, 13 runs each:

  | Mode | B stuck past 12 s | A restarted while stopping |
  | --- | --- | --- |
  | Page messages A every 25 ms during the update | 4 of 13 | yes, in every stuck run |
  | Page sends nothing | 0 of 13 | never |
- **Fix:** wait on the page's own `controllerchange` and send nothing to A meanwhile. The same wrong-async pattern
  remains in two perf probes (`tools/perf/m5_review_update.mjs`, `m59_cache_check.mjs`) that CI does not run.

**2. Driver touch-hold (`v4/live_play_controls.mjs`): a real bug in the site.**
- I named each assertion and made the page record the hold's timeline. In 20 CI runs (run 50357976384), the
  page's main thread was blocked by one long task of 1.5–3.8 s during the hold in 13 runs. In 8 runs the 600 ms
  timer released only 10–20 ms before the finger's lift was handled.
- Pinned to one core locally it reproduces (a 5.4 s long task). The JS profile is 94 % idle, so the main thread
  waits in native code on the GPU process, which renders WebGL in software here (SwiftShader).
- **Cause:** the hold was decided by a timer. When the finger's down and up both reach the page behind one stall,
  the timer starts only on the down, and the up cancels it at once. A 1.5 s hold is refused.
- **Deterministic check:** `tools/v8/stop_hold_blocked.mjs` blocks the main thread around a real touch.
- **A second bug, the mirror of the first, caught by the first proof run (50365515608, at 11a60b26).** That run
  passed the two original checks 20/20, but the new check failed 4/20, each time on the same case: **a 200 ms tap
  released STOP**. The page stalled during the tap, and the lift reached it after the 600 ms timer was due. The
  timer, unchanged from main, ran first and released a STOP the user had only tapped. The check now models this:
  the lift is dispatched at 800 ms with its timestamp at 200 ms.
- **The timer cannot be made safe.** Intermediate 3 kept a timer that released a finger still down, only when the
  timer ran on time, and looked again 150 ms later when it ran late. It passed all six cases 5/5 locally. CI run
  50373286745 (at 437158f9) again passed the two original checks 20/20 each. The new check failed 4/20, always on
  the late-lift tap: in CI the lift can wait in the browser's input path after the page is free again, and a page
  cannot know of input it has not been given.
- Results, local, `--block-ms 2500` (released = STOP let go; [evidence](data/flaky/)):

  | Build | Blocked 1.5 s hold, block before the touch | Blocked 200 ms tap, lift arrives at 800 ms |
  | --- | --- | --- |
  | Old (main) | **not released**, 2 of 2 | (not run; its timer is intermediate 1's) |
  | 1: lift judged by timestamps | released | **released in 1 of 2** |
  | 2: timer yields one frame | released | **released in 4 of 5** (blocked tap 2 of 5) |
  | 3: timer only when on time | released, 5 of 5 | not released, 5 of 5 (**4 of 20 in CI**) |
  | **Fixed: release on the lift only** | released, 5 of 5 | not released, 5 of 5 |

  Every build, locally: an unblocked 1.5 s hold releases, and an unblocked 200 ms tap does not (in CI, build 1
  released it 4 of 20 times, as above).
- **Fix (`game/hold.ts`): STOP's hold releases when the finger lets go,** judged from the two pointer events' own
  timestamps (`Event.timeStamp`, at least 600 ms apart). A timer now only changes the label from HOLD to LET GO
  when the hold is long enough. **This is a behaviour change for Gautham to review:** before, STOP released at
  600 ms while the finger was still down. Keyboard R is unchanged.
- `play_stop_browser.mjs` expected the release while the finger was still down. It now holds 1 s, lets go, and
  expects STOP back. `live_play_controls.mjs` waits up to 10 s for the lift's `set_mode` to reach its fixture.
- The new check is a step in Lab CI and in the repeat workflow.

**Proof:** `.github/workflows/flaky-repeat.yml`: 4 fresh runners × 5 runs of each check. It runs on any PR that
changes these checks or the hold code.

| Run (head) | update_isolation | live_play_controls (driver touch-hold) | stop_hold_blocked |
| --- | --- | --- | --- |
| 50357976384 (35077353: isolation fix, hold only instrumented) | 20/20 | 20/20 | (not yet) |
| 50365515608 (11a60b26: hold, intermediate 1) | 20/20 | 20/20 | 16/20 |
| 50373286745 (437158f9: hold, intermediate 3) | 20/20 | 20/20 | 16/20 |
| **50381059198 (bb2f68ce: final)** | **20/20** | **20/20** | **20/20** |

The commit after bb2f68ce changes only this record and its data files.

## V8 close: STOP on the live site, and the Codespace opens COCO Lab by itself (2026-12-19/20)

**#115 deployed.** Main 5b600552: push CI green, deploy run 50653483109 (Deploy site success), live smoke 50659332707
success, live build `2a47da9d…`. `tools/v8/stop_live_check.mjs` against the live site (Chromium, phone landscape, real
CDP touches, MODEL Play), in `data/stop-live/stop_live_check.json`. STOP latched 150, 94.6 and 143.6 ms after the finger's
pointerdown. A 300 ms hold and lift did not release. During a 1500 ms hold it stayed latched and said LET GO at 900 ms,
then released on the lift.

**Auto-open (#116, branch `v8/auto-open`).** `coco-codespace` opens the link (name plus code in the #fragment) through
VS Code's browser helper. VS Code shows a one-click prompt, "Do you want Code to open the external website?" with Open.
One real Codespace, 2026-12-20, in `data/auto-open/timeline.json`:
- The PLAY tab waited from 18:04:16.6. The Codespace was Available at 18:07:16 (2 min 47 s).
- **The postAttach run did not open anything.** The Codespace came from main's prebuild, whose image carries main's
  `/usr/local/bin/coco-codespace`, not the branch's. A devcontainer change can't be tested from a branch on a
  main-only prebuild.
- The branch's script, run in the VS Code terminal, raised the prompt. Open was clicked at 18:10:22, the new tab handed
  the code over and dropped it from its address, and **the waiting tab was LIVE at 18:10:26.1: 3.3 s after Open.**
- PLAY → LIVE in this run was 369.5 s, but that includes about 2 min of diagnosis. **A clean PLAY → LIVE with the
  auto-open at postAttach is not measured**: it needs main's prebuild to carry the new script.
- Hardened after the test: the helper runs in the background (it waits for the visitor's answer), falls back to the
  newest `/tmp/vscode-ipc-*.sock` when the environment lacks `VSCODE_IPC_HOOK_CLI` (3 sockets were present), and logs
  exit status only to `$LOGS/auto_open.log`, never the code.
- Codespace deleted 18:11:59, total 0.

## V8 close: PLAY → LIVE with the auto-open, on main (2026-12-20)

#116 merged as 449c55a6. **No prebuild ran for it.** GitHub's "configuration change" trigger watches only
`devcontainer.json` and the Dockerfile, not `coco-codespace`, which the Dockerfile copies. I triggered the prebuild by
hand (run 50671089147, 19:41:35 → 19:57:20 UTC, success); #117 removes the dependence. One real Codespace on main, in
`data/auto-open-main/timeline.json`. Only the trust and Open clicks were by hand. Seconds after PLAY:

| stage | s |
|---|---|
| create request | 13.7 |
| Available (prebuild) | 41.7 |
| VS Code opened | 72.7 |
| trust clicked | 125.7 |
| VS Code's open prompt appeared by itself (postAttach, link ready in 0 s); Open clicked | 177.7 |
| new tab handed the code over (stage nav2) | 195.9 |
| connected | 209.8 |
| **LIVE · ROS 2 in Gazebo** | **211.8** |
| Codespace deleted (total 0) | 248.7 |

The operator's own reaction time is included: I polled for each dialog every 5–10 s. Open → LIVE took 34.1 s, while the
stack was still starting. Estimated 0.127 core-hours (2 cores × queued → deleted); GitHub's billing is the authority.
The combined test of 2026-12-18 took 233 s with a copied link.

**Watch item (Gautham, 2026-12-21).** The Codespace round gate on #116's first head aborted one Nav2 leg once (gate 5,
leg 3, the return to start, 0.238 m after 21 s, 3/4 legs succeeded), and passed on rerun. If it happens again in any
run, investigate it rather than rerun. `nav.log` is not uploaded by that gate, so the first step is to upload it.

**Deploy of #116 (2026-12-20).**
- Main's push run failed in one job because `apt-get update` got a 403 from packages.microsoft.com, a source GitHub's
  runner image adds, before any COCO step ran. Its venv job passed after 84 min, against 44–52 min usually.
- Deploy run 50678631915 at 449c55a6: every job green, Deploy site success. Live build `05b1ff02…`; the new waiting-card
  text is in `GameApp-BmEBUwbQ.js`. Live smoke 50684411275 success.
- #117's CI: 17/17 green, including all 10 Codespace round gates; no Nav2 abort.

## The leg-3 Nav2 abort, investigated instead of rerun (2026-12-21)

It recurred on #117: two round gates on its first commit (dab424bf) and one on dbaf75c8. My earlier note that #117 had
no abort covered only its second commit. In `data/round-gate-leg3/` (every unexpired round-gate artifact, 254 rounds):

| leg | path | turning in place (goal yaw 0) | succeeded | median s |
|---|---|---|---|---|
| 1 | (23.0,6.0) → (24.2,6.0) | none | 254/254 | 4.5 |
| 2 | → (24.2,7.0) | ~90° at each end | 254/254 | 7.7 |
| 3 | → (23.0,6.0), the start | **~140° at each end** | **251/254** | **13.2** |
| 4 | → (24.2,7.0) | ~40° (under RPP's 45° rotate threshold) | 254/254 | 8.0 |

- Every non-success is leg 3, aborted after 20–26 s, with the robot **inside the 0.25 m xy tolerance** (0.198–0.240 m),
  as was the 2026-12-18 one (whose attempt-1 artifact a rerun replaced).
- The gateway sends every `nav_goal` with yaw 0 (`platform_server.py`, identity orientation). Leg 3 is the leg with
  the most in-place turning, and it takes 5 s longer than leg 4 over the same 1.56 m.
- So the xy goal was reached and latched (stateful goal checker), and the abort came during the final turn to yaw 0.
- **Not known: which check fired.** Candidates: the progress checker (0.1 m in 10 s; turning doesn't count), RPP's
  collision check while rotating, or the behaviour tree exhausting its recoveries. The gate kept neither Nav2's log
  nor the abort's error code.
- Rate: about 1.2 % of rounds (3/254 here), so about one CI run in nine hits it with 10 gates.
- #117 can't cause it: the round gate runs the image with `docker run`, never the postAttach script that #117 changes.
- Next step taken: the round gate now keeps `nav.log` and `arbiter.log` (by name; `/tmp/coco` also holds the code),
  so the next occurrence names the check. No Nav2 parameter is changed on a hypothesis.

**Cause found (51c4124b's round gates, the first to keep Nav2's log; all 10 passed).** In every gate, Nav2's collision
monitor stopped the robot again and again: "Robot to stop due to invalid source", 123 times in gate 8. Its `/scan`
source has `source_timeout: 0.2` s. The `rates` speed change baked into the Codespace image on 2026-12-18 (38eafce2)
runs the LiDAR at 5 Hz, one scan every 0.2 s, so any delivery latency makes the newest scan older than the timeout.
Ages of 0.224–0.304 s were logged.

In gates 8 and 9 those stops, during leg 3's slow final approach and turn, made the controller report
"Failed to make progress" (0.1 m in 10 s). The behaviour tree cleared the costmap, retried and succeeded both times
(logs in `data/round-gate-leg3/nav_logs_51c4124b/`). When the retry fails too, the goal is aborted.

Timing fits: leg-3 aborts were **0 in 184 rounds before 38eafce2, 3 in 70 after** (plus the 2026-12-18 one, also
after). If the rounds were alike, the chance of all of them falling after is about 2 %.

**Not changed: Gautham's decision.** Raising the scan `source_timeout` (0.2 → 0.5 s) keeps the speed-up but lets the
monitor act on data up to 0.5 s old (15 cm at 0.3 m/s). Restoring the LiDAR to 10 Hz keeps the 0.2 s guard but gives
up part of the measured speed-up (driving 0.47–0.53 → 0.67–0.70 of real time came from LiDAR plus costmap rates
together). Visitors' LIVE driving sees the same stops.

**#117's `codespace` check on 51c4124b was cancelled, not failed.** Its profile step hung in `ros2 topic hz /amcl_pose`
(AMCL publishes nothing while the robot stands, and the CLI ignored `timeout 9`'s SIGTERM) until the job's 60-minute
limit (run 50819703570; every earlier run of this job took about 10 min). `profile_stack.sh` now uses `timeout -k 3 9`.
The same `timeout` without `-k` remains in `entrypoint.sh`'s startup probes and in `tools/m6`/`tools/g2`; they're not
changed here because none has hung.

## How a visitor gets from PLAY to LIVE today (2026-12-21, main cc98192b)

1. **On COCO Lab**, the visitor opens **Run real ROS 2 · FREE** and presses **Open a Codespace**. GitHub's create page
   names their own account, whose free hours pay. Their COCO Lab tab waits, shows each stage, and lets them drive the
   browser model (MODEL · kinematic) meanwhile.
2. **GitHub builds the Codespace from the prebuild.** Last measured: Available 28 s after the create request.
3. **VS Code opens in the browser. Click 1: Trust** the folder.
4. **`coco-codespace` runs by itself** (postAttach, the repository's own copy since #117, so prebuilds never serve a
   stale one). It makes ports 8765/8766 public and has the link at once (0 s); VS Code asks "Do you want Code to open
   the external website?". **Click 2: Open.**
5. **The new tab hands the Codespace name and control code to the waiting tab** and drops the code from its own
   address. The waiting tab follows the stack's stages and switches to **LIVE · ROS 2 in Gazebo** by itself.

**Measured on main (2026-12-20, one run, Chrome, 2-core): PLAY → LIVE 211.8 s**, with only those two clicks
(the operator's reaction time included). The 2026-12-18 run with a copied link took 233 s.

**If something goes wrong:** the terminal still prints the link. Running `coco-codespace` prints, and offers to open,
a fresh one; `COCO_NO_OPEN=1` only prints. The Codespace stops after the visitor's idle timeout; they delete it at
github.com/codespaces.

**Prebuild:** rebuilt automatically after #117 changed `devcontainer.json` (run 50845604833, 16:25:02 → 16:41:42 UTC,
success). It rebuilds only when `devcontainer.json` or the Dockerfile changes.

**Known and open (Gautham's decision):** the collision monitor's 0.2 s scan timeout against the 5 Hz LiDAR makes
Nav2 stop briefly and often. In CI about 1 % of Nav2 rounds abort the leg back to the start (see above).

## The leg-3 fix: LiDAR back to 10 Hz, the 0.2 s guard kept (2026-12-22, PR #119)

The Codespace image now bakes `costrates`: `rates`' costmap update and publish rates, without its LiDAR 10 → 5 Hz.
The collision monitor's 0.2 s scan `source_timeout` is unchanged. Measured on the same image
(`data/lidar10/summary.json`): codespace-check dispatches, 10 fresh containers × 5 Nav2 rounds each, 2 CPUs / 8 GB.

| | before: 5 Hz (`variant=lidar5`, run 50884555190) | after: 10 Hz (run 50884536594) |
|---|---|---|
| leg-3 aborts / rounds | **1 / 50** (inside tolerance, 0.243 m, 20.0 s) | **0 / 50** (all 200 legs succeeded) |
| collision-monitor stops per container | **1,093** mean (841–1,301) | **2.7** mean (0–11) |
| leg-3 time | median 15.6 s, max 37.6 s | median 13.7 s, max 19.6 s |
| RTF idle / Nav2 / teleop | 0.996–1.0 / 0.992–0.996 / 0.994 | 0.998 / 0.995 / 0.992–0.996 |
| CPU while driving, one snapshot each (container; Gazebo) | 158–171 %; 94–100 % | 160–166 %; 102–113 % |

- **Reliability: better in CI, not fixed.** Stops fell about 400-fold. *(Corrected 2026-12-23: this line said
  "fixed in CI". A second 50 rounds at 10 Hz had 2 leg-3 aborts, without any collision-monitor stop, so the stops
  were one cause and not the only one. See "The 8 Hz trial" below.)*
- **Speed cost: not measurable in CI.** The runner holds the simulator at about 1.0 of real time either way. Gazebo's
  share of the CPU rose about 10–19 points in single snapshots, and a real 2-core Codespace is CPU-bound, so the
  cost there is **not known**.
- **The one approved Codespace test produced no measurement.** The Codespace was built from the branch (Available
  in 5 min 26 s, no prebuild), and Trust was clicked. My session then paused for about 7 h, and the 40-minute delete
  guard removed it at 20:42:49 UTC before any RTF was taken. Upper bound 1.35 core-hours (2 cores × 40 min; the
  10-min idle timeout probably stopped it sooner). Codespaces total 0.
- `entrypoint.sh`: all 11 `timeout N ros2|gz` calls now have `-k 3`.

## The 10 Hz cost in a real Codespace (2026-12-22, approved once, self-deleting)

#119 merged as 70f2c78a. One 2-core Codespace (AMD EPYC 7763) from `v8/measure-10hz` (main @ 70f2c78a plus only
the sshd feature, so a script can read it from outside; never merged), run end to end by
[`measure_10hz.sh`](data/codespace-10hz/scripts/measure_10hz.sh). The script creates the Codespace, starts a
wall-clock guard that deletes it 28 min after creation, waits for READY, runs the Nav2 round from the start pose and
55 s of teleop, then deletes the Codespace itself. Timeline: create 07:44:31 UTC, READY 07:52:04, deleted 07:57:52,
account total 0. **At most 0.45 core-hours.** Image confirmed in it: `v8_costrates.json`, LiDAR `<update_rate>10`,
scan `source_timeout: 0.2`. [Records](data/codespace-10hz/).

| Real-time factor (15 s windows) | idle | driving (teleop) | during the Nav2 round |
| --- | --- | --- | --- |
| 5 Hz (`rates`), Codespace 2, 2026-12-18 | 0.77, 0.79, 0.78 | 0.67, 0.70, 0.69 | 0.71, 0.69, 0.72, 0.72 |
| **10 Hz (`costrates`, shipped), 2026-12-22** | 0.60, 0.62 | **0.54, 0.51, 0.55** | **0.56, 0.53, 0.53, 0.51, 0.58** |

- **Cost: about 24 % while driving** (teleop 0.686 → 0.523, Nav2 0.708 → 0.540; idle 0.78 → 0.61). *(Corrected
  2026-12-23, from the review of PR #120: the first figures, 23 %, averaged in windows from after the robot had
  parked. These use only the windows that lie fully inside each drive.)* That is more than the ~15 % Gautham set. **Rough comparison:** two different Codespaces four days apart, and the same
  configuration has measured up to about 0.1 apart on different machines. The 10 Hz figures sit inside the old
  no-`rates` baseline (0.47–0.58), which fits the LiDAR having been most of what `rates` gained.
- Gazebo's CPU while driving was 75 % against 68 % at 5 Hz (one `top` snapshot each); both machines were CPU-bound
  (0.6–2.7 % idle).
- Nav2 round 4/4 legs (leg 3 succeeded in 21.7 s). **Collision-monitor "invalid source" stops: 84** in this
  Codespace's run, against 2.7 per container in CI. At RTF ≈ 0.53 a real Codespace still sometimes misses the 0.2 s
  limit. CI's 1,093 → 2.7 holds for runners near real time, not for a slow Codespace. The 5 Hz Codespace's stop count
  was not recorded. "Failed to make progress" was not read: the script's second log read came back empty.
- **Not changed (Gautham's decision).** Proposal: **LiDAR 8 Hz with a 0.25 s `source_timeout`** (scans 0.125 s apart,
  twice that within the limit, against 0.1 s and 0.2 s now). Measure it the same way: the CI A/B for aborts and stops,
  then one `measure_10hz.sh`-style Codespace run for speed and stops. Alternatives: keep 10 Hz and accept about 0.53;
  or go back to 5 Hz with a 0.4–0.5 s limit (that loosens the guard, which Gautham ruled out).

## The 8 Hz trial: 10 Hz stays (2026-12-23)

Gautham approved a trial of LiDAR 8 Hz with a 0.25 s scan `source_timeout`, to be adopted if leg-3 aborts were 0 in
50, driving speed was at least 0.60, and the Codespace had fewer than 84 collision-monitor stops. **The speed was
never measured, so 10 Hz with 0.2 s stays**, by his rule. The shipped image is unchanged.

**CI, both arms from the same commit** (4a35ca48; 10 fresh containers × 5 Nav2 rounds each; the settings read back in
every container). [Summary, script and the logs of both aborts](data/lidar8/).

| | 8 Hz / 0.25 s (run 51138179373) | 10 Hz / 0.2 s, shipped (run 51138199047) |
|---|---|---|
| leg-3 aborts / rounds | **0 / 50** (all 200 legs succeeded) | **2 / 50** (0.193 m and 0.217 m from the goal, 18.4 s each) |
| collision-monitor stops per container | 0 in all ten | 0 in nine, 3 in one |
| leg-3 time | median 13.1 s, max 21.2 s | median 11.8 s, max 19.8 s |
| RTF, one container on its own runner | 0.996–0.997 | 0.849–0.861 (a slower runner) |

- **The leg-3 abort is not only the collision monitor.** Neither aborted container had a stop. In both, Nav2 logged
  "Failed to make progress" during the last turn on the spot, inside the 0.25 m position tolerance, cleared the
  local costmap, tried again, then logged "Costmap timed out waiting for update" and gave up. Why is UNRESOLVED.
- 10 Hz has now aborted 2 times in 100 rounds (0/50 on 2026-12-22, 2/50 here). **0/50 does not show that 8 Hz is
  more reliable:** a setting that aborts 2 % of the time still gives 0/50 about once in three tries.

**The one approved Codespace run measured nothing** ([records](data/codespace-8hz/)). It was created at 18:49:39 UTC
on 2026-12-22, ready at 18:56:58, deleted by the script at 18:58:17, none left; at most 0.29 core-hours. The image was
right (`<update_rate>8`, `source_timeout: 0.25`), but every connection from outside was refused at once ("could not
open"), so there is no speed and no stop count while driving. The likely cause is that the two ports were not public
yet; the script had thrown that command's output away, so this is not confirmed. `measure_8hz.sh` now keeps it and
needs a real `/clock` message from outside before it times anything (checked for syntax only, not run).

Gautham approved one last run on 2026-12-24; the next section has its result.

## The last 8 Hz run: 10 Hz stays, and the subject is closed (2026-12-24)

This run measured everything, and 8 Hz missed the speed it needed. **The shipped image keeps 10 Hz with 0.2 s.** By
Gautham's order there are no more LiDAR or speed trials.

| | 8 Hz / 0.25 s | 10 Hz / 0.2 s, shipped (2026-12-22) | needed |
|---|---|---|---|
| speed, Nav2 round (sim seconds per real second) | **0.543** | 0.540 | at least 0.60 |
| speed, driving by hand | **0.543** | 0.523 | at least 0.60 |
| collision-monitor stops | 68 | 84 | fewer than 84 |
| leg-3 aborts in CI | 0 / 50 | 2 / 50 | 0 / 50 |

- Both Codespaces had the same processor (AMD EPYC 7763, 2 cores) and were full: about 2 % idle while driving. Fewer
  scans did not make it faster, and the stops did not go away. All four Nav2 legs succeeded.
- One run of each. Two Codespaces with the same settings have measured up to about 0.1 apart, so 68 against 84 stops
  may be chance.
- **The script was proved first**, against a container in CI and both ways in: through public ports, and through a
  tunnel (run 51469419183, 4/4 legs each). In the Codespace the public ports worked on the first try.
- Created 00:14:47 UTC, deleted 00:26:12 UTC, none left; at most 0.387 of the approved 0.93 core-hours.
  [Data and scripts](data/codespace-8hz-last/).
