# V3 status — coherent, independently checked, release-ready

Prompt: [V3_PROMPT.md](V3_PROMPT.md). Started 2026-12-01 from main `681534c`, branch `v3/launch`.

**Deviation (setup):** the prompt names the worktree `~/coco_labs_ws/worktrees/v3`. This agent session is pinned
to `~/coco_labs_ws/worktrees/r6` and cannot switch into a worktree outside `.claude/worktrees/`, so V3 runs in the
r6 worktree on branch `v3/launch` (r6's branches are all merged; nothing of R6 is lost).

## Gautham's decisions, 2026-12-01 (on R6's questions)

1. **Sampled leaderboard entries:** keep per-merge sampling, but label them "sample-verified (k of n runs)" on the
   board; add a **weekly scheduled full re-verify**, sharded so every job stays under 1 hour. First check whether
   GitHub Actions minutes are free for this public repository on standard runners; report; buy nothing.
2. **The paper:** focused on COCO-Bench v1; R6 only as "since then" / future work. Submit nothing.
3. **Multi-robot in the 3D SIM view:** yes, in V3 Part B. LIVE multi-robot stays future work.
4. **The phone:** Gautham's job; use the real phone only if `adb devices` lists it.
5. **Release v3.0.0** (Part C) authorised: tag, GitHub release, GHCR tag `3.0.0` only. Zenodo: steps only.

## Machine (2026-12-01)

No simulator, Isaac, FR3 or franka_ws process; disk 13 GB free; load 0.6.

## Steps

| step | state | evidence |
| --- | --- | --- |
| V3.0 prompt, status, branch | done | this file |
| A1 independent audit (fresh subagent, live site, 4 personas, desktop + emulated phone) | **done**: 30 defects (4 P0, 15 P1, 11 P2) | [AUDIT.md](AUDIT.md) |
| A2 fix P0/P1 | **done** except A-P1-9 (Part B's site map): all 4 P0, 14 of 15 P1, P2s 1, 2, 5, 6, 8 | below |
| **Part A shipped** | PR #53 merged `4a3629e` (exact head `0156e02`, every check green after two network-failure reruns: archive.ubuntu.com errors, ROS setup timeouts); deploy run 46682317464; live smoke **PASS 8/8** | [data/a_smoke/](data/a_smoke/) |
| A3 re-audit (fresh subagent) | **done** on the live site after #55: **4 P0, 5 P1, 19 P2**, all P0/P1 new or newly exposed; every P0 and P1 **fixed** and checked in a browser (15/15, V3.23); P2s 6, 9, 10, 11, 12, 13, 16, 17 (part) fixed, the rest listed below | [AUDIT2.md](AUDIT2.md), [data/reaudit_fixes/](data/reaudit_fixes/reaudit_probe.json) |
| B design language, site map, onboarding | **done**: Fleet merged into the Workbench (`?view=fleet` still works), the Live page uses the site's top bar, one page-title pattern, the first-visit welcome (3 steps, non-modal, remembered); A-P1-9 closed. Shipped in PR #54 (merged `fd3160c`; deploy run 46718614107; live smoke **PASS 8/8**) | [data/b_welcome](data/b_welcome/), [data/b_smoke54](data/b_smoke54/) |
| B multi-robot in the 3D SIM | **done**: 4 robots, each in its own colour (namespaced TF, footprint, plan). Emulated Nothing Phone (1) landscape, 4× CPU, default tier: 60 fps median, min 59.9; desktop 60 (the laptop's GPU, not a phone's). PR #54 | [data/b_sim3d](data/b_sim3d/) |
| B performance re-check | **done**: title-critical JS +14.6 % vs M5 (311,452 B) → **fixed** to 282,716 B (+4.0 %). Model ready, PLAY-ready, Play fps and the Studio run show no regression ≥ 10 %. Title-visible since G1 is not established like for like (see README). V3.15, PR #55 | [data/b_perf](data/b_perf/README.md) |
| B user docs | **done**: docs/guide/ (4 personas, 4 reference pages, 6 screenshots from the build) and About's Guide section in the site. V3.16, PR #55 | [../guide](../guide/README.md), [screens/b_guide](screens/b_guide/) |
| B remaining P2s | **fixed** (V3.17, PR #55): P2-4 (the column), P2-6 (Greedy label), P2-8 (gutter), P2-9, P2-10, P2-11. **Not reproduced:** P2-7 (the tours link opens Compare with its Guided tours panel on desktop). **Listed, not fixed:** P2-3 (the game chooser clips its cards at the edges); P2-4's raw ids in grader messages (they may enter the grade digest); P2-8's landscape editor, where the 462 px canvas is taller than the 412 px viewport | [screens/b_p2](screens/b_p2/) |
| Leaderboard: sample-verified labels, weekly sharded full re-verify, Actions cost | **done**, shipped in PR #53 (V3.1) | below |
| Paper: COCO-Bench v1 focus | **done**, shipped in PR #53 (V3.2) | — |
| C release v3.0.0 | **done** 2026-12-02: PR #56 (`e5121fd`) and the re-audit fixes PR #57 (`c3e4def`, deploy 46778339455, live smoke PASS 8/8, re-audit probe **15/15 on the live site**); image built, tested and pushed from main by the workflow's `release_tag` (run 46778344256: packages round 2/2 SUCCEEDED; `3.0.0` = `latest` = `sha-c3e4defe83cd` = `sha256:909c5f83…`, anonymous pull resolves); tag `v3.0.0` → `c3e4def`; [GitHub release](https://github.com/GauthamCodes/coco-labs/releases/tag/v3.0.0) with the notes and `coco-bench-paper.pdf` (CI Paper run 46778308849 at `c3e4def`). Zenodo: steps only | [ZENODO.md](ZENODO.md), [data/reaudit_fixes_live](data/reaudit_fixes_live/reaudit_probe.json) |
| D launch kit | **drafts done** (V3.21, PR #56): video with shot list (re-recorded after the re-audit fixes: 66.4 s / 2.8 MB, V3.24), README front page with 3 GIFs, LinkedIn + résumé with evidence comment blocks. Publishing is Gautham's | [../launch/](../launch/DEMO_SCRIPT.md) |

## Actions cost finding (2026-12-01; nothing bought)

- The repository is **public** (`gh api repos/GauthamCodes/coco-labs`: `"visibility": "public"`). The billing API
  for the account needs a token scope this agent does not have (`user`); not requested.
- GitHub's billing page (https://docs.github.com/en/billing/concepts/product-billing/github-actions, fetched
  2026-12-01, no date on the page) lists, as free and not counted against included minutes, "Standard
  GitHub-hosted runners in public repositories". **Larger runners are billed even for public repositories**: the
  workflows here all use `ubuntu-24.04` (a standard runner: 14 jobs, checked), so the weekly full re-verify costs nothing. Artifact and cache
  storage for public repositories is not stated separately (caches: 10 GB included per repository; charges only if
  the limit is raised).
- Limits that shape the weekly run (https://docs.github.com/en/actions/reference/limits): a job may run up to
  6 hours; **a job matrix can generate at most 256 jobs per workflow run**; the Free plan runs **20 concurrent jobs**
  on standard runners; a workflow run may last 35 days. "These limits are subject to change."

## A1 · the audit (2026-12-01)

A general-purpose subagent with only the live URL and the brief: four personas, desktop and emulated phone
(Chromium, RTX 4050 ANGLE, AC, balanced, no throttling). **30 defects: 4 P0, 15 P1, 11 P2** ([AUDIT.md](AUDIT.md)).
Every contradicted claim it found can be corrected honestly to its evidence (no stop condition).

Its one open measurement question, checked here: it saw the pulled image as **3.74 GB** (`docker image inspect`
locally) against R6's published **2.68 GB**. Measured inside the same image here, `du -sxb /` = **2,677,840,597**
bytes, identical to CI's `du` of that build (run 46464415998: inspect 2,677,761,997). The local 3.74 GB is the
containerd image store's accounting (the unpacked filesystem plus the 894 MB compressed download it keeps): the
published size stands; the Docker guide will say so.

Fix plan (PRs): **V3-A1** claims and words (A-P0-1, A-P0-4, P1-2, P1-5, P1-6, P1-7, P1-8, P1-10, P1-11, P1-13,
P1-15 and cheap P2s), with V3.1–V3.3 above; **V3-A2** interaction (A-P0-2, A-P0-3, P1-1, P1-3, P1-4, P1-12, P1-14);
**P1-9** (four navigation schemes, two styles) is Part B's one site map and design language.

## A2 · fixes so far

**V3.5 (claims and words):** A-P0-1, A-P0-4, P1-2, P1-3, P1-5, P1-6, P1-7, P1-8, P1-10, P1-11, P1-13, P1-15, and the
P2s for spelling and the empty-goals check.

**A break the audit did not reach, fixed:** R6's size trim removed `colcon` from the coco-ros2 image, so the world
package README's "verified" Docker path could not build, and `coco_lab` was not importable, so a Studio package
could not run. The image now has `colcon` (pure Python) and a `.pth` for `/opt/coco/lib`. Checked locally in a
stand-in image (the published image plus exactly those two changes), with `docker/coco-ros2/packages_round.sh`:
both packages built, the Studio A* planner's node started, **2 of 2 goals SUCCEEDED** in 71 s (STACK, simulation;
an earlier run of the same round: 1 of 2, the second ABORTED 0.72 m short). The same script runs in the image's
CI before any push ([data/packages_round/](data/packages_round/)).

**V3.7 (interaction):** checked on this build (local, `lab_web/dist` served on 127.0.0.1) — [data/a2_fixes/](data/a2_fixes/):

- **A-P0-2** the LIVE result panel: a STOP still latched from before GO ended the leg at once ("0.00 m … stopped").
  A STOP now counts only after the leg saw the latch released. R5's LIVE e2e had accepted "stopped" as a valid end;
  it now requires Nav2's verdict and a real distance. Against a real coco-ros2 container (Chromium): **LIVE 0.89 m
  driven, 3.7 s (sim), succeeded** beside MODEL 0.95 m, 3.9 s, succeeded; STOP latched (0 m after), release, no
  page error.
- **A-P0-3** the tutorial overlay lets input through; the card advances on a tap. Emulated landscape, first card
  up: a drag drives (`/cmd_vel` v 0.50, odom 0 → 1.73 m). Desktop gets keyboard words (A-P2-1).
- **A-P1-1** "Play in portrait" beside "Play in landscape": the gate lifts (emulated portrait).
- **A-P1-4** a short tap sets a goal by touch too; sheets never run past the screen; the Connect sheet closes once
  LIVE connects and says how to set a goal.
- **A-P1-12** Compare's result cards stack on narrow screens (no overflow at 412 px); **A-P1-14** the Studio's
  tables scroll inside their panel (the page is 412 px wide).
All emulation (viewport and touch), not a phone.

## A3 · the re-audit (2026-12-02)

A second fresh agent, given only the live URL and the brief (no earlier findings), on the site after PR #55
(build `4f1375f1…`): **4 P0, 5 P1, 19 P2** ([AUDIT2.md](AUDIT2.md)). Every persona goal reached at every size except
STOP in portrait (R-P0-1). The phone sizes are emulation on the laptop (RTX 4050), not a phone.

**Time per persona, before (audit 1, build `e69fe506`) → after (audit 2, build `4f1375f1`)**, script times, s:

| Goal | Desktop | Emulated landscape | Emulated portrait |
| --- | --- | --- | --- |
| 1. PLAY → COCO moving | 6.6 → 7.7 | 6.9 → 8.0 | not reached → **8.5** |
| 2a. Explorer, Module 1, Check passed | 23.3 → 15.7 | 23.7 → 15.7 | 23.0 → 15.3 |
| 2b. Builder heuristic, Check passed | 18.3 → 20.7 | not run → 21.1 | 18.1 → 20.8 |
| 3. Researcher: 200 runs → reproduced from the link | 95.8 → 115.3 | 171.5 → 172.7 | 168.7 → 173.7 |
| 4a. Studio → Export as ROS 2 package | 7.9 → 6.3 | 9.6 → 7.5 | 11.9 → 6.2 |
| 4b. LIVE: connect, drive, goal + GO, STOP | reached → reached (STOP at 18.5) | goal not reached → **reached** (20.8) | not reached → reached except **STOP** (R-P0-1, fixed since) |
| 4c. World editor → package | 10.0 → 7.0 | 7.5 → 6.6 | 8.3 → 6.5 |

Differences of a few seconds are within these scripts' run-to-run spread (the auditors' scripts differ, and the
laptop was in use); the changes that matter are the goals now reached.

**Fixed (V3.23, checked by `lab_web/tools/v3/reaudit_probe.mjs`, 15/15):**
- **R-P0-1** portrait STOP: the STOP layer was hidden in portrait (right while the rotate gate, with its own STOP,
  covered it); "Play in portrait" now keeps it.
- **R-P0-2** the Live Stack page's badge says **LIVE** (your container) or **REMOTE** (the scheduled demo), never MODEL.
- **R-P0-3** "within 1e-15" → within the pre-registered 1e-4 (largest gap 1.08e-15), in the mission and the course.
- **R-P0-4** the 60/60 vs 42/60 comparison now carries its evidence's caveat (a start/goal convention; snapped, stock
  Nav2 found 60/60), in modules 1 and 10.
- **R-P1-1** a bare `?view=` that neither this site nor v1-final had opens home; every v1-final view name still
  reaches the archive (ADR 0003 unchanged for real old links; v1 links 50/50).
- **R-P1-2** STOP words: the gateway (owner decision 3, tested) honours only the driver's STOP with a control code;
  Play's Connect sheet said "STOP always works, code or not" and the image said "STOP needs no code": both now say
  what the gateway does. Behaviour unchanged.
- **R-P1-3** portrait HUD: title below the corner buttons, gauge above the bottom row, banner and telemetry wrap.
- **R-P1-4** the tutorial card sits at the top, lets taps and drags through, with NEXT and SKIP.
- **R-P1-5** "What is real here" lists LIVE; STACK is "a simulation", not "the real ROS 2 stack".

**P2s fixed:** 6 (the Fleet gutter, fixed in #56; the 3D view now frames the whole fleet), 9 (a note: statistics
shown to 4 significant figures, the export has exact values), 10 (NavFn's default: INFERENCE, read from source), 11
("real" → what it is, on 6 pages), 12 (the V key's label), 13 (the student guide), 16 (the Studio's evidence path is a
link), 17 (the Live page heading and its "Replay recorded runs" link; its intro text is listed).

**P2s listed, not fixed:** 2 (some views and Workbench tabs still have the plain "COCO Lab" title), 1 (the onboarding card is translucent over the landscape title), 3 (home has no nav bar;
Recordings is its own view: a design change, not polish), 4 (the Play chooser clips in portrait; Free Drive's title
is not a link), 5 (Compare's pane label overlaps the map in portrait), 7 (the Check table scrolls sideways in
portrait with no hint), 8 (code editor gutter on phones), 14 (benchmark version words v0/v1), 15 (home card subtitles
hidden in landscape), 17 (the Live page intro still describes the scheduled demo), 18 (SIM's default camera in the
Depot shows frames but little else), 19 (the control code is not masked as it is typed: it is shown so a visitor can
check what they typed; the code is per container and local).
