# COCO Lab — rules for every coding agent

## Authority and read first

**v8.0.1 is released (2026-12-30) and is what is public.** It is v8.0.0 made right: [order](docs/v8.0.1/PROMPT.md) · [status, and what was wrong](docs/v8.0.1/STATUS.md). V10 (v8.0.0, 2026-12-27) is its look and its speed: [prompt](docs/v10/V10_PROMPT.md) · [status](docs/v10/V10_STATUS.md) · [DESIGN](docs/v10/DESIGN.md): dark on every page, the colour comes from what the robot measures and computes, few choices, much faster until one drives. CI fails on a page outside that design. The model, its results and the recorded data did not change.

**V9 made it one product:** [prompt](docs/v9/V9_PROMPT.md) · [plan](docs/v9/V9_PLAN.md) · [status](docs/v9/V9_STATUS.md). Its [DESIGN](docs/v9/DESIGN.md) is a record now. **COCO Lab is finished (Gautham, 2026-12-25): no new features, no redesign, no more cuts. Only real faults get touched. Since v8.0.1 it is frozen (Gautham, 2026-12-30): no more looks, no new branches. Only a fault that a visitor meets gets repaired.** V7 and [V8](docs/v8/V8_STATUS.md) are released before it.

**V7 (2026-12-14) and [V8](docs/v8/V8_STATUS.md) are released and remain the base:** [prompt](docs/v7/V7_PROMPT.md) · [status](docs/v7/V7_STATUS.md): free and long-lived, no paid hosting, no Azure resources; the Codespace path is the main zero-cost route. **V6 (below) remains the base.** [Owner prompt](docs/v6/V6_PROMPT.md) · [Checkpoint and evidence](docs/v6/V6_STATUS.md). Gautham's direction of 2026-12-12: the original goal is now the only goal: anyone can play with real ROS 2 and a real simulator from the website, with nothing to install (no Ubuntu, no ROS 2, no Docker), on a beautiful site for two kinds of people: Players ("I just want to drive a robot in a real simulator and see what ROS 2 is") and Learners ("I want to see exactly how algorithms change the way a robot moves, and learn by trying"), plus a URDF Studio. Everything else is simplified behind More or Advanced; nothing is deleted. New reserved item (2026-12-12): anything that creates cloud resources or spends money or credit needs Gautham's explicit "yes" first; prepare it fully, then stop and ask. V5 (released as v5.0.0) is history: [V5 status](docs/v5/V5_STATUS.md). Gautham lifted the V4 feature freeze on 2026-12-08 and retained the authority and boundaries below.

Gautham granted Codex authority on 2026-12-02 to open, update and merge PRs with merge commits, deploy with
`gh workflow run lab.yml --ref main -f confirmation=DEPLOY`, create tags and GitHub releases, and push images to GHCR.
Codex may retarget work, rebase unpushed commits, delete merged feature branches, remove worktrees it created, and
change CI, dependencies, structure and design for V5. The exact-head merge gate still applies. Run the live smoke
after every deploy. On failure, immediately prepare a revert with `git revert -m 1 <merge>`, merge it, redeploy,
smoke-test and report. Stop if the revert fails to restore the site.

On 2026-12-05 Gautham clarified that AC power is required for performance measurements. Merges, deploys and functional smoke tests may run on battery. Compare timings from the live site against the V4 live release measurements with matching goals and workloads.

Gautham reserves rewriting or force-pushing main, deleting evidence (including `~/coco_lab_runs/`, recorded datasets
and the history of `docs/RESULTS.md`), touching the COCO robot repo or `~/ros2_ws(personal)`, publishing outside
GitHub, exposing or rotating secrets, spending money, and running Gazebo or heavy jobs during FR3 or Isaac
internship work. Check for that work before starting a heavy job.

1. Read README.md (what COCO Lab is), this file, then docs/STATUS.md. PLAN.md is the master plan it was built from, kept as a record.
2. Read docs/HANDOVER.md (2026-12-02): v3.0.0 is released and no milestone
   is active; the next one is Gautham's to set. When one is set, read its
   prompt and owner amendments (M5's: docs/v2/M5_PROMPT.md, M5_CONTINUATION.md;
   V3's: docs/v3/V3_PROMPT.md). M5-specific lines below are history.
3. The repository and committed evidence describe what exists; PLAN.md
   describes what was to become; STATUS records progress and dated owner decisions.
4. Owner instructions and approved dated amendments take precedence over
   old defaults. Never infer a new milestone or enlarge scope.
5. Before every task name milestone, checkpoint and exit criterion (drift test).
   If none applies, park it in docs/IDEAS.md:
   `date | idea | gap it closes | earliest milestone`.
6. M5: focus/polish existing Play, Compare, Research; no new world,
   mini-game, cloud, experiment builder or physics engine. Costmap inflation
   is the only new algorithm. Reuse existing reference algorithms.
7. Continue checkpoints in order without asking unless a listed stop condition
   fires. Visual review is a soft gate; retain screenshots and carry on.

## Workspaces and boundaries

- Canonical checkout: /home/gautham/coco_labs_ws/src/coco-labs.
- Workspace: /home/gautham/coco_labs_ws. Use only its source and overlays.
- Never use ~/ros2_ws(personal), the robot repository or robot worktrees,
  including ~/coco-isaac-21 and ~/coco-p03d-target-search.
- ~/coco_lab_runs is read-only evidence. Never modify it.
- Frozen robot-stack packages remain; no new features. M5.2 explicitly
  authorizes moving RL-era scripts and repairing their references.
- Before heavy work: `ps aux | grep -Ei 'gz|gazebo|isaac|ros2'`.
  If an actual simulator/Isaac/robot batch is active, run no heavy jobs;
  report and wait. Do not kill someone else's process. M5 needs no Gazebo.
- Never Gazebo --fast; never run two simulators. Historical hygiene is archived.
- Source only setup_env.sh and install/local_setup.bash, not an inherited
  unrelated overlay. Setup removes foreign prefixes; keep that guard.

## Model and integrity invariants

- coco_lab never imports rclpy; browser Stack control names no ROS topic,
  speaks coco.v1 intents only; protocol growth is additive within a major.
  Future teaching ROS names/visitor-owned bridge are outside this boundary.
- cmd_vel_arbiter is the only wheel publisher. STOP wins over teleop,
  which wins over assists/autonomy. Control is exclusive and interruptible.
- Ground truth comes only from truth. Never invent z/roll/pitch for a recording.
- The model is differential-drive planar kinematics plus terrain following:
  no strafing, excess speed, tipping, contact forces, friction or browser physics.
- Cameras, lighting, wall display height and interpolation never alter the model.
- Every screen on which COCO drives says once what drives it, at the top right of the game, of a page's head or of a chapter's band, and only
  those do: "Browser model", "Recorded ROS 2" or "Live ROS 2", with the explanation behind a tap (Gautham, 2026-12-25, V10; until then every
  page said it in its header). MODEL, STACK and LIVE stay in data files, downloads and docs. No physical robot exists.
  STACK means the full ROS 2 stack in Gazebo, never hardware.
- Gripper: two fingers and a magnet; the magnet holds the object.
- Comparisons keep map, start, goal, seed and every non-compared variable fixed.
- Version formats/hashes; major change gets a converter. Older links keep
  their version. V1 hash layout and golden traces stay unchanged.
- Any second algorithm implementation must be trace-equivalent to Python on
  the property corpus in CI. Port only after a measured failed budget.
- Scores use real metrics/decision quality; never rewards for luck, XP or loot.
- Claims in missions/tours/Case Files cite committed evidence and pass CI.
  Negative results stay visible. Never round away or explain away failures.
- RESULTS.md is append-only. Never delete evidence, tags, releases, branches
  or working public URLs; never create/edit releases. Draft notes only.
- No invented numbers. A claim is measured only with committed re-checkable data.
- Preferences/progress: one module, localStorage accesses inside try; works
  without storage. No cookies/sessionStorage/personal IndexedDB or tracking.
- Service worker: static assets only, content-hashed/versioned, old caches
  cleared on activation. One aggregate cookieless counter, off until configured.
- Every shipped asset has a permissive licence, source and checksum in manifest.

## Evidence classes

MODEL: Python reference/browser Arena. STACK: recorded full ROS 2 in Gazebo.
REMOTE: simulated Stack over internet. EXTERNAL: visitor's own ROS 2 (M7).
HARDWARE: physical robot (none exist). UNRESOLVED: unexplained/untested or
statistically unresolved. CONCEPT: discussed, not built.
Learner labels: MEASURED, TESTED, ASSUMPTION, SIMPLIFIED MODEL, SIMULATION
RESULT, REAL ROBOT RESULT, INFERENCE, UNRESOLVED; preserve original evidence.
Head-on Lab 5: actor walked into stopped robot; reached depended on missing
actor collision body. Run 15 mechanism is reproduced, exact original unresolved.

## Build and tests (exact commands)

Node 24.21.0 is pinned by lab_web/.nvmrc; use the existing binary below.
Python 3.12.3 test venv: ~/coco_labs_ws/test_venv. Do not override interpreter
in a way that lets user-site networkx precede its pinned 2.8.8.

```bash
cd /home/gautham/coco_labs_ws/src/coco-labs
export PATH=/home/gautham/coco_v2_ws/node/node-v24.21.0-linux-x64/bin:$PATH
export PYTHONPATH=/home/gautham/coco_labs_ws/src/coco-labs/coco_schemas:/home/gautham/coco_labs_ws/src/coco-labs/coco_schemas/coco_schemas/gen:/home/gautham/coco_labs_ws/src/coco-labs/coco_lab:/home/gautham/coco_labs_ws/src/coco-labs/coco_config
NODE_OPTIONS=--test-reporter=tap ROS_DOMAIN_ID=78 scripts/run_all_package_tests.sh
PYTHONDONTWRITEBYTECODE=1 /home/gautham/coco_labs_ws/test_venv/bin/python -P -m pytest -q -p no:cacheprovider lab_web/tools
PYTHONDONTWRITEBYTECODE=1 /home/gautham/coco_labs_ws/test_venv/bin/python lab_web/tools/build_catalog.py
cd lab_web
npm ci
npm run arena-assets
npm run typecheck
npm test
npm run build
node tools/check_dist.mjs
```

- Catalog generation MUST precede arena-assets; do not parallelize builders
  which recreate public/generated. Generated data are disposable, evidence isn't.
- Package runner sets cwd per package, pinned deps and user-space MoveIt prefix.
  Use it for focused packages too: `scripts/run_all_package_tests.sh coco_rl`.
- Need ROS overlay build: `scripts/build_overlay.sh /home/gautham/coco_labs_ws`;
  never use a robot overlay. Build only when needed, no simulator is required.
- Schemas: `python3 coco_schemas/scripts/generate.py --lang ts --check`.
  Keep major compatibility baseline and golden fixtures untouched.
- Focused checks while editing; all three suites at checkpoint end. Run URL,
  replay, screenshot and coco verify checks when required by the checkpoint.
- A known live-graph node creation flake needs investigation/recheck, not waiver.
- Frozen /v1 is fetched/checksummed from pinned v1-site. Source reproducibility
  job is explicitly disabled (M5.1); see data/m5/defects/V1_WORKFLOW.md.

## Measurements and phone

- Laptop budgets: balanced on AC. Capture original power profile, use
  `powerprofilesctl set balanced` only if needed, restore original afterwards.
  Record power/AC, device, GPU driver and actual renderer with each measurement.
- No GPU/network/evidence access or no AC: affected item pending, needs laptop;
  continue independent work. Never estimate. Label all emulation as emulated.
- Shared profile: lab_web/tools/phone/nothing-phone-1.mjs: 412×915 or 915×412,
  DPR 2.625, mobile/touch, Android UA, 4× CPU proxy, emulated 4G for cold starts.
- Nothing Phone (1) facts are assumptions until measured on the actual device.
  Phone profile/provisional defaults: docs/v2/PHONE_PROFILE.md.
- Real phone checks are agent-owned. Real USB/CDP measurement alone can meet
  Phone; emulation never does. Five-person usability remains Gautham-owned,
  gates public launch only. The pre-design prerequisite is explicitly waived.
- Local adb: ~/coco_labs_ws/m5-tools/adb/root/usr/bin/adb, with Android libs at
  that root's usr/lib/x86_64-linux-gnu/android (LD_LIBRARY_PATH). Check devices;
  forward 9222 to chrome_devtools_remote, use Playwright CDP; no manual phone
  measurements requested. If absent, pending: connect phone over USB.
- At M5.4 ask once in STATUS to plug it in when convenient; never wait for it.
- Each look-changing checkpoint saves desktop and both emulated phone
  orientations under docs/v2/data/m5/screens and lists them for owner review.
  Screenshots catch regressions; Gautham judges the look. Apply recorded feedback.

## Git, checkpoint discipline and stop conditions

- Branch v2/m5-focus. Prefix commits [M5.x]. Never force-push, git clean,
  git reset --hard, delete branches/tags, or merge the milestone PR.
- Commit every checkpoint; update short STATUS (<=200 lines) with tested SHA,
  branch, evidence, open rows, screenshots and exact next step. Append history
  to docs/v2/STATUS_HISTORY.md. AGENTS stays <=250 lines.
- Use git mv for archival moves. Only deletion allowed in M5: tracked root
  node_modules test cache via git rm --cached; list every file in commit message.
- Stop and ask only for M5_PROMPT stop conditions: changed v1 hash/golden,
  old URL with no home, claim losing evidence, Focus needing capability removal,
  dirty/unpushed initial M5.0 checkout, or deletion of protected evidence/URL.
- At close push branch and open PR into main with gh pr create; never merge it.
  Public release/announcement are Gautham's after final launch gates pass.
- 2026-11-06 standing authority (PLAN.md §9 supersedes the two lines above for
  Claude Code's own PRs): merge under the gate (exact-head CI green, local suites,
  no stop condition, self-review on the PR), merge commits only, keep branches;
  deploy via `gh workflow run lab.yml --ref main -f confirmation=DEPLOY` + live
  smoke test; broken site -> revert PR. Releases, tags, branch deletion, robot
  repo, publishing outside GitHub, licences and money stay Gautham's.

## End-of-session report

Milestone / checkpoints completed:
Start SHA → end SHA, branch, worktree clean (y/n):
Gautham's notes: found/not found; phone result; design inputs addressed:
Per checkpoint: change | evidence | evidence class:
Tests: suite → passed/failed/skipped (before vs after):
Measurements (device/emulation, power, driver, conditions):
Acceptance criteria: each → met/not met/pending Gautham/pending laptop, evidence:
Screenshots awaiting Gautham:
Files moved/removed (full list) and why:
ADRs and plan-change log:
Deviations and reasons:
Ideas parked in docs/IDEAS.md:
Stop condition hit? Which:
Questions for Gautham:
Next step according to docs/STATUS.md:
Phone: emulated Nothing Phone (1) | real results/not connected | cap, pixel ratio, tier:

## Archives (read only when relevant)

- docs/archive/robot_stack/CLAUDE_robot_stack.md: full prior rules/lore,
  verbatim; historical paths refer to repository root.
- docs/archive/robot_stack/PROJECT_STATE_full.md: prior state/evidence record.
- docs/v2/STATUS_HISTORY.md: milestone history and older plan-change entries.
- docs/archive/v1/: v1 plans/rules. Release tags and evidence remain intact.
