# COCO Lab — status

Where the work stands. [`README.md`](../../README.md) (the master plan) is the
authority; this file records position, open questions and plan changes
only. Read order for agents (README §9): `README.md`, this file,
`CLAUDE.md`, `PROJECT_STATE.md`.

## Position

| | |
|---|---|
| Repository | `GauthamCodes/coco-labs`; canonical checkout `~/coco_labs_ws/src/coco-labs` ([`v2/CHECKOUTS.md`](CHECKOUTS.md)) |
| v1 | **Frozen** at tag `coco-lab-v1-final` = `3571169` |
| M0 | **Closed 2026-10-08**: PR #19 merged into `main` as `9f58b83` (merge commit, owner's one-off permission); independent review [`v2/data/m0/REVIEW_2026-10-08.md`](data/m0/REVIEW_2026-10-08.md), its findings resolved below; public site after the Pages deploy: 0 console errors, 0 page errors in all six views, Live shows the offline state ([`v2/data/m0/exit/public_after_merge.json`](data/m0/exit/public_after_merge.json)) |
| M1 | **Closed 2026-10-09 — agent-measurable criteria**: independent review [`v2/reviews/M1_REVIEW.md`](reviews/M1_REVIEW.md) (MERGE AFTER FIXES, every fix done); PR #20 merged into `main` as **`0a2516a`** (merge commit, owner's one-off permission, branch kept); public site after the Pages deploy: bare URL opens the Arena, a goal click drew its search, all six v1 views 0 console / 0 page errors ([`v2/data/m1/exit/public_after_merge.json`](data/m1/exit/public_after_merge.json)). **Still pending Gautham:** phone performance, phone cold start, usability |
| M2 | **Closed 2026-10-10 — agent-measurable criteria**: independent review [`v2/reviews/M2_REVIEW.md`](reviews/M2_REVIEW.md) (MERGE AFTER FIXES, every fix done — the substantive one: `/v1/` rebuilt from `9f58b83` because the tag's build undid M0's public fixes); post-reboot re-measurement on NVIDIA 580.178.04, every budget met; PR #21 merged into `main` as **`d9ae365`** (merge commit, owner's one-off permission, branch kept); public site after the Pages deploy: bare URL opens the Arena and a real goal click drew its search in 57.6 ms, `?view=learn` and all 14 pages 0 console / 0 page errors, all 22 v1 URL forms and `/v1/`'s six views pass, no "real robot" ([`v2/data/m2/exit/public_after_merge.json`](data/m2/exit/public_after_merge.json)). **Still pending Gautham:** M2's phone and usability rows |
| M3 | **Closed 2026-10-11 — agent-measurable criteria**: independent review [`v2/reviews/M3_REVIEW.md`](reviews/M3_REVIEW.md) (MERGE AFTER FIXES, every fix done — the substantive one: D6, Case File scans after the first frame, which took the first frame on emulated 4G from 97 / 100 to **100 / 100 within 2 s**); the outstanding re-measurement completed on AC, every M2 budget met; PR #22 merged into `main` **quietly** as **`bf7443f`** (merge commit, owner's one-off permission, branch kept, no release, tag or announcement); public site after the Pages deploy: bare URL opens the Arena and a real goal click drew its search, the four modes 23 / 23 pages, 5 / 5 Case Files, 5 / 5 challenge links reproduced, all 22 v1 URL forms and `/v1/`'s six views, 0 console errors ([`v2/data/m3/exit/public_after_merge.json`](data/m3/exit/public_after_merge.json)) |
| Branch | `v2/m5-focus`, canonical checkout `~/coco_labs_ws/src/coco-labs`; source `6c286b7c51c9b550bfb90cdf96e2f53ba3b31cf2` |
| Milestone | **M5 · Focus and polish** ([`v2/M5_PROMPT.md`](M5_PROMPT.md)); revision 3 installed |
| Checkpoint | **M5.0 setup complete**; baseline in `v2/data/m5/setup/BASELINE.md`. M5.1 defects complete; next M5.2 agent overhead. Owner prerequisite waived |
| Merge to `main` | M5 opens a PR at M5.11; never merged by the agent. Release drafts only; Gautham publishes after his gates pass |
| Pending Gautham | Nothing Phone (1), **recorded by Gautham** on 2026-10-14; all phone performance and cold-start results missing. Downloaded pre-M5 notes are blank. Pre-design gate waived (2026-10-14). Phone is now agent-owned and requires real USB measurements; emulation alone is insufficient. Five-person usability stays Gautham-owned and gates public launch only |

## Checkpoint log

- **M0.1 Verify (2026-10-08).** `main` = `2b6f8ad`, `lab5` = `3571169`;
  `lab5` strictly ahead by 2 documentation-only commits. Tests at
  `3571169`: packages 3,081 / 0 / 0, `lab_web` vitest 308 / 0 / 0, build
  tools 117 / 0 / 0. Evidence: [`docs/v2/data/m0/START_STATE.md`](data/m0/START_STATE.md).
- **M0.2 Freeze v1 (2026-10-08).** Annotated tag `coco-lab-v1-final` on
  `3571169`. All six releases exist and are published; five carry their
  demo video, `live-v1.0` has none by design. The three recordings
  `docs/RESULTS.md` cites by checksum resolve in `~/coco_lab_runs/`
  (3/3). Evidence: [`docs/v2/data/m0/FREEZE.md`](data/m0/FREEZE.md).
- **M0.3 Baseline (2026-10-08).** Laptop, Playwright, local production
  build, 5 fresh browsers each: Pyodide cold first edit median 12,857 ms
  (6,567–42,882), warm edit median 1,445 ms (1,265–1,686), every playing
  view at 60 fps rAF with 0 long tasks; `dist/` 23,010,799 B, Pyodide
  6,358,909 B. Phone: method written, **not yet measured**. Evidence:
  [`docs/v2/BASELINE.md`](BASELINE.md),
  [`docs/v2/PHONE_BASELINE.md`](PHONE_BASELINE.md), `docs/RESULTS.md`
  "COCO Lab v2 · M0 baseline".
- **M0.4 Install the plan (2026-10-08).** `README.md` = the master plan,
  byte-identical to the owner's file (sha256 `4b003e50…a2ab6`;
  replaced on 2026-10-08 by the gripper-corrected plan, sha256
  `23214733…175935c`, and on 2026-10-10 by the plan listing the learner
  labels TESTED and UNRESOLVED, sha256 `20376086…911e86`; see the
  plan-change log). Archived
  to `docs/archive/v1/`: `README_v1.md`, `ROADMAP.md`, `LAB_PHASES.md`,
  `CLAUDE_v1_rules.md`. New: `docs/ROADMAP.md` (pointer + v1 history),
  this file, `docs/IDEAS.md`; `PROJECT_STATE.md` and `CLAUDE.md` updated.
- **M0.5 Remove (2026-10-08).** No code or config exists for Isaac inside
  COCO Lab, the VLM layer or browser policy training; **0 files deleted**.
  The robot project's design sections for the VLM layer and policy
  training are marked out of scope in place; the robot-stack Isaac adapter
  (`coco_sim`) and the Isaac evidence are kept (frozen package; evidence).
  Old themes rewritten in `docs/ROADMAP.md`. Evidence:
  [`docs/v2/data/m0/REMOVALS.md`](data/m0/REMOVALS.md).
- **M0.6 Honesty fixes (2026-10-08, copy only).** Site: the Live tab, its
  header and its mode badge read "Live Stack (simulated)" (local /
  scheduled demo), with a line saying it is a scheduled demo of the
  simulated stack and that no physical robot exists; Lab 4's "The real
  robot (Replay)" tab reads "The full ROS 2 stack (simulated) — Replay";
  the Lab 4 demo recorder's caption likewise. Docs: `docs/live/LIVE.md`
  title and `PROJECT_STATE.md` reworded with the old text recorded;
  correction notes at the top of `docs/labs/LAB1_PLAN.md`,
  `LAB4_SEARCH.md`, `LAB5_MOVE.md` and `docs/releases/lab4-v1.0.md`
  (bodies untouched). No "two-finger" wording exists outside the archive
  and frozen code comments. `lab_web/test/live.test.ts` updated for the
  new label; vitest 308 / 0 / 0.
- **M0.7 Freeze the robot-stack packages (2026-10-08).** `FROZEN.md` in
  each of the nine: `coco_config`, `coco_mission`, `coco_moveit_config`,
  `coco_perception`, `coco_rl`, `coco_sim`, `coco_web`, `custom_teleop`,
  `gazebo_models` — kept, no new features, decision G3 pending; nothing
  deleted. `coco_lab`, `coco_lab_ros` and `lab_web` are COCO Lab's own and
  are not frozen. `coco_web`'s `platform_server` is unfrozen by plan at
  M4–M5 (README §4).
- **M0.8 Deprecation notes (2026-10-08).** [`docs/v2/DEPRECATIONS.md`](DEPRECATIONS.md):
  Canvas 2D rendering → Three.js (M1); per-lab formats → one MCAP
  envelope (M1–M2); public Tailscale Live → cloud sessions (M5, gated);
  six views → one Arena app (end of M2); races → Sandbox compare; replays
  and exhibits → Case Files (M3). Each stays working until its
  replacement ships; nothing deleted. Banner in `lab_web/README.md`.
- **M0 exit checks (2026-10-08).** On `9480faa`: packages 3,081 / 0 / 0,
  vitest 308 / 0 / 0, tools 117 / 0 / 0 (equal to M0.1); production build
  clean; plan, localise, map, search, move load with 0 console errors;
  live logs only the refused-socket network errors it logged in v1 (no
  Stack running); honesty copy visible at 1400 and 390 px, no "real
  robot" on screen. Evidence: [`docs/v2/data/m0/EXIT.md`](data/m0/EXIT.md).
  **M0 is not closed**: it closes after Gautham approves the merge and a
  fresh review session verifies the report (README §9.9).

- **Independent review (2026-10-08, README §9.9): done.** A fresh
  session that did not do the work checked PR #19 at `c70f447`; report
  saved verbatim as [`v2/data/m0/REVIEW_2026-10-08.md`](data/m0/REVIEW_2026-10-08.md).
  Verdicts: tag, releases, README, archive, nothing deleted, RESULTS
  append-only, required files, baseline numbers (recomputed exactly),
  tests (3,081 / 308 / 117), CI, recordings (3/3), lab5 fast-forward and
  checkpoint discipline **VERIFIED**; views load **VERIFIED, Live
  excepted**; honesty copy **NOT VERIFIED (partly fixed)**.
  Recommendation: **MERGE AFTER FIXES**. What the "exit checks passed"
  line above used to claim was not true: Live still logged console
  errors, so README §7's "every current public view still loads with no
  console errors" was not met.
- **M0 review fixes (2026-10-08, `[M0-fix]` commits).** Each finding and
  how it was resolved:

  | Review finding | Resolution | Evidence |
  |---|---|---|
  | Exit criterion not met: Live logged `ws://localhost:8080` connection-refused errors | **A.2 quiet Live probe.** Measured first: in Chromium a fetch to a dead endpoint is itself a console error (refused port, unresolvable host, opaque `no-cors` alike), so the page now contacts only what was asked for: a `?live=` link, Connect or Watch (`/healthz` first, backoff 2 s doubling to 30 s, socket only after an answer), and the scheduled demo's endpoint only while a demo is on. All six views: **0 console errors, 0 page errors**; Live opens 0 sockets on load; recovery against a stand-in server connects with 1 socket | `v2/data/m0/exit/console_after_fix.json`, `probe_noise.json` |
  | STATUS.md said "exit checks passed" (overstated) | Replaced by the Checkpoint row above and this entry | this file |
  | "All four CI jobs passed" | Three passed; the Pages deploy is **skipped** on PR runs (it runs on `main` only) | PR #19 checks |
  | Correction notes claimed for the lab4 release notes, but only the repo copy was corrected; lab1-v1.0's "a real robot used" not mentioned; live-v1.0 title says "the real robot" | **A.4**: the three published texts edited, wording only, under a one-off owner permission; tags, targets, flags and assets re-read identical | `v2/data/m0/releases_before/`, `releases_after/`, `releases_diff.txt` |
  | `docs/RESULTS.md:8568` "The real robot chose…" has no note; `docs/history/ROADMAP_LAB_2026-09-28.md` has no header | **A.3**: appended dated correction note in RESULTS.md (line untouched); correction header on the roadmap (body untouched). Repo search: 68 hits, 0 needing a fix; rendered site shows no "real robot" | `v2/data/m0/exit/copycheck_after_fix.json` |
  | Gripper described two ways (plan: magnet only; robot-stack record: fingers and a magnet) | **A.1**: owner's corrected plan installed (plan-change log); four M0-written lines now say "two fingers and a magnet; the magnet holds the object" | README sha256 `23214733…175935c` |
  | "Two exit criteria aren't fully met" counted the phone baseline | The phone baseline is **not** an M0 exit criterion: M0.3 asks for the method and the script, which exist. The measurement itself is **pending Gautham** ([`v2/PHONE_BASELINE.md`](PHONE_BASELINE.md)) | — |
  | "Worktree clean" not checkable by the reviewer | The fix session ran `git status` before every commit in the same worktree; the remote branch head is the pushed end SHA | `git log` |
  | Merging lands lab5's two docs-only commits on `main` | Expected under M0.1; no action | START_STATE.md |
  | `~/coco_labs_ws/src/coco-labs` is a stale clone while `CLAUDE.md` and the scripts default to it | **Resolved by M1 step B.1**: that checkout is fast-forwarded to the merged `main` and becomes canonical (plan-change log, 2026-10-08) | `v2/CHECKOUTS.md` (M1) |

- **M0-close tests (2026-10-08).** On `33c11dc` (overlay `~/coco_v2_ws`,
  ROS domain 78): packages **3,081 / 0 / 0** (equal to M0.1; per package in
  [`v2/data/m0/exit/packages_after_fix.txt`](data/m0/exit/packages_after_fix.txt)),
  `lab_web` typecheck clean and vitest **320 / 0 / 0** (308 unchanged + 12
  new in `test/live_gate.test.ts`), build tools **117 / 0 / 0**. The package
  run shared the machine with an orphaned e-Yantra `gz sim server` (owner's,
  about one core, not touched); nothing failed. PR #19 CI on `33c11dc`:
  `build-and-test` pass (collected 2,356 tests across 9 suites, 0
  failed), `coco_lab in a plain venv` pass, `lab_web` pass, Pages deploy
  skipped (PR run).

- **M0 closed (2026-10-08).** PR #19 merged at `9f58b83` (`gh pr merge
  --merge`, branch kept) after every M0-close condition held on the final
  head `21d94a8`: packages 3,081 / 0 / 0, vitest 320 / 0 / 0, tools
  117 / 0 / 0; CI `build-and-test`, `coco_lab in a plain venv`, `lab_web`
  pass (Pages deploy skipped on the PR run); 0 console errors in all six
  views; `README.md` byte-identical to the owner's file. The `main` run
  then deployed Pages (success), and the public site was checked:
  [`v2/data/m0/exit/public_after_merge.json`](data/m0/exit/public_after_merge.json).

## M1 checkpoint log

- **B.1 Preflight (2026-10-08).** Canonical checkout
  `~/coco_labs_ws/src/coco-labs`: clean, `origin` = `GauthamCodes/coco-labs`,
  no local-only commits; `main` fast-forwarded `6249e7d` → `9f58b83`
  (contains the PR #19 merge; `coco-lab-v1-final` → `3571169`).
  [`v2/CHECKOUTS.md`](CHECKOUTS.md) written. Overlay `~/coco_labs_ws`
  rebuilt from that checkout; M1 builds its worktree into
  `~/coco_lab_m1_ws`. **Incident:** the session first built into
  `~/coco_m1_ws`, which is the robot project's overlay (`~/coco-isaac-21`);
  with Gautham's approval it was restored the same day by re-running its
  recorded build, and no COCO Lab path remains in it (CHECKOUTS.md).
  **Toolchain:** Node 24.21.0 (`lab_web/.nvmrc`; binary from
  `~/coco_v2_ws/node`), npm lockfile (`npm ci`); Python 3.12.3 test venv
  `~/coco_labs_ws/test_venv` (system site packages: pytest 7.4.4,
  hypothesis 6.98.15, numpy 1.26.4, protobuf 4.21.12; `protoc` 3.21.12);
  Pyodide 314.0.7 (`site.config.ts`; Python 3.14.2 inside, whose lock lists
  protobuf 7.34.1, zstandard 0.25.0, numpy 2.4.6). **M1 baseline** on
  `9f58b83`: packages **3,081 / 0 / 0**, vitest **320 / 0 / 0**, tools
  **117 / 0 / 0**. Next: M1.1.

- **M1.1 `coco_schemas` (2026-10-08).** Transport settled first,
  measured: [ADR 0001](adr/0001-event-transport.md) — Python emits
  columnar typed arrays, TypeScript encodes protobuf for storage
  (Pyodide-in-Node, 258,263 events: columnar 75.3 ms + 8.4 ms;
  protobuf-in-Python 92.2 + 4.4 ms and a 248 KB wheel; JS encode 41.1 ms,
  byte-identical; MODEL, laptop). New package `coco_schemas`: envelope
  (`Manifest`, `run_id`) and the nine families as 15 channels
  `coco.<family>.<name>.v1`, every batch carrying `seq`/`tick`/`t_world`;
  generated Python (protoc 3.21.12) and TypeScript (protoc-gen-es 2.15.0);
  within-major compatibility rules against `compat/v1.binpb`; lossless
  v1-trace converter (all 9 Lab 1 bundles incl. the 3 recorded full-stack
  runs, and 1,000 maps × 5 algorithms, byte-identical canonical JSON);
  MCAP + zstd container (`lab_web/src/schemas/mcap.ts`); Python ↔
  TypeScript byte and `run_id` parity vectors. CI: `coco_schemas` built
  and tested in `ci.yml` *(M1 review correction: built, but `colcon test` collected 0 of its tests until `[M1-fix]` `b3dc8a0`, so the claim was false through M1.10)*, TypeScript generation checked in `lab.yml`.
  Reference: [`v2/SCHEMAS.md`](SCHEMAS.md). Tests: packages
  **3,169 / 0 / 0** (3,081 + 86 `coco_schemas` + 2 `gazebo_models`
  per-package checks), vitest **332 / 0 / 0** (+12), tools **117 / 0 / 0**.
  Stop condition "schemas cannot express a Lab 1 trace without loss": not
  hit. Next: M1.2.

- **M1.2 World Spec v1 (2026-10-08).** `worlds/coco_arena_v1.yaml`,
  generated by `worlds/tools/make_coco_arena_v1.py` from
  `gazebo_models/config/navigation_world.json`, `coco_config/robot.py`,
  `coco_lab/sketch.py`, `coco_web/safety.py` and `nav2_params.yaml` (each
  number from its source; `--check` in tests). `coco_lab/worldspec.py`
  (standard library only): strict v1 validator, canonical bytes (what
  `run_id` hashes), and the Arena generator. Evidence (tests,
  `coco_lab/test/test_worldspec.py`): the Arena world equals the Stack's
  saved map `coco_navigation.pgm` **cell for cell** (500 × 380, same
  resolution and origin), and all 70 boxes equal the Gazebo world's models
  in pose and size — the SDF is designed for, not built. Reference:
  [`v2/WORLD_SPEC.md`](WORLD_SPEC.md). `coco_lab` gains a pinned test
  dependency, `pyyaml==6.0.1` (= apt python3-yaml). The dispatched `Lab`
  CI run on the M1.1 commit caught a stale generated TypeScript file
  (`scan_pb.ts`, a comment edited after generation); regenerated, and the
  local helper now runs the same check. Tests: packages **3,187 / 0 / 0**
  (`coco_lab` 604 → 622; `gazebo_models`' known `TestTheOldLoopIsDetected`
  node-creation flake errored once and passed 25/25 and 231/231 on re-run),
  vitest **332 / 0 / 0**, tools **117 / 0 / 0**. Next: M1.3.

- **M1.3 Arena model core (2026-10-08).** `coco_lab/arena.py`: the
  World Spec's world, Sketch's ray-caster and motion law, fixed
  `dt` = 0.1 s, accel-limited commands, teleop / goal / STOP / planner /
  reset as input events at the start of their tick, the five planners on
  the radius-inflated map, and a per-tick SHA-256 over a documented,
  quantized layout plus a run hash chain. `coco_lab/rng.py`: xoshiro256**
  seeded by SplitMix64, equal to the authors' reference C (gcc 13.3) on
  five seeds. Reference: [`v2/ARENA_MODEL.md`](ARENA_MODEL.md).
  **LiDAR re-confirmed (MODEL vs STACK):** on Lab 2's 237 recorded poses
  the Arena gives **86.73 % of beams within 5 cm — identical to Lab 2**,
  and its ranges equal Lab 2's Sketch ranges on all 113,760 beams (the
  spec-generated world equals the saved map; same caster and LiDAR).
  Evidence: [`v2/data/m1/lidar/arena_lidar_fidelity.json`](data/m1/lidar/arena_lidar_fidelity.json);
  appended to `docs/RESULTS.md`. The dispatched `Lab` CI run on the M1.2
  commit passed (run 37782383206). Tests: packages **3,214 / 0 / 0**
  (`coco_lab` 622 → 649), vitest **332 / 0 / 0**, tools **117 / 0 / 0**.
  Not claimed: native CPython and Pyodide hash equality (different `libm`);
  cross-browser equality is measured in M1.5/M1.10. Next: M1.4.

- **M1.4 Planners emit events (2026-10-08).** First, before
  `search.py` changed: Lab 1's traces frozen on the 1,000-map corpus of
  `test_all_five_agree_on_no_path` (all five algorithms per map, with the
  property's own heuristic, tie-break and weight; 5,000 searches, 1,950
  found) as map parameters plus each trace's sha256 —
  `coco_lab/test/golden_traces_v1.json.gz` (`e801785`), made at a commit
  whose search stack equals the tag `coco-lab-v1-final`. Then
  `coco_lab.search.search_events()`: a generator yielding each push /
  expand / relax / path event as the search makes it (validated at the
  call), with `search()` now its consumer; `coco_lab/events.py` turns rows
  into `SearchEventBatch` columns in batches (ADR 0001). **Golden traces:
  all 5,000 searches reproduce Lab 1 exactly** — same expansion order,
  g/h/f, parents, path, summary (sha256 of the canonical trace), through
  both `search_events` and `search` (`coco_lab/test/test_golden_traces.py`,
  in CI with `coco_lab`'s suite); the emitted columns encode to the same
  protobuf bytes as the converter's (`coco_schemas/test/test_columns.py`).
  D\* Lite's `plan.incremental` (optional) is not done. Tests: packages
  **3,230 / 0 / 0** (`coco_lab` 649 → 663, `coco_schemas` 86 → 88),
  vitest **332 / 0 / 0**, tools **117 / 0 / 0**. Next: M1.5.

- **M1.5 Worker runtime + cold start (2026-10-08).** `?view=arena` (code-
  split from the v1 labs): a Web Worker runs Pyodide + coco_lab +
  `lab_web/src/arena/arena_glue.py`; the Arena streams plan events WHILE it
  plans (`Arena(on_plan_batch=...)`, `coco_lab.search.collect`), posted as
  transferable typed-array batches (ADR 0001), then each tick with its
  ranges. Cold-start work, each measured before/after
  ([`v2/COLDSTART.md`](COLDSTART.md)): Pyodide **self-hosted** from the
  pinned npm package; stdlib **trimmed** to the 142 files the Arena imports
  (2.55 → 0.78 MB, identical hashes); no micropip/wheel (a sha-checked
  `coco_lab.zip`); Arena world rasterised per rectangle (780.7 → 9.8 ms in
  Pyodide, identical output); the worker starts when the page opens.
  Laptop, n = 10, Pages-like gzip: **Arena ready 2,087 ms** (2,055–2,182)
  unthrottled, **3,605** on emulated Wi-Fi, **7,301** on emulated 4G;
  jsDelivr instead: 76,046 / 9,124 ms medians with 11 of 20 runs stalling
  (not attributed). Goal → first plan events 89–104 ms medians. `?perf`
  overlay (stage times, fps, event throughput, step cost) and
  [`v2/PHONE_MEASURE.md`](PHONE_MEASURE.md) for Gautham. Console: 0
  errors in all seven views incl. `arena`, which makes 0 cross-origin
  requests. Appended to `docs/RESULTS.md`. Tests: packages
  **3,232 / 0 / 0**, vitest **336 / 0 / 0** (`arena_runtime.test.ts`: trimmed
  = full stdlib, hash for hash), tools **117 / 0 / 0**. Not yet: first
  VISIBLE computation (needs M1.6), attract-mode recording (M1.8), phone
  numbers (Gautham). Next: M1.6.

- **M1.6 Renderer (2026-10-08).** `lab_web/src/arena/render/`: Three.js
  0.186.0 on WebGL 2, beside React (React draws panels only); orthographic
  top-down with mouse, wheel and touch (pan, pinch) control. Layers:
  occupancy + closed set / expansion heatmap (two data textures, one
  shader), frontier (instanced), path, LiDAR fan (one merged line buffer),
  footprint, COCO's outline from the Gazebo chassis mesh (`base.stl` →
  convex hull at build time), truth as a dashed outline, goal, picked cell.
  Inspector: state, expansion order, g, h, f, parent, latest event, from
  coco_lab's events (`PlanStore`, 5 tests on a real search). Visual system
  v1, light and dark: [`v2/VISUAL_SYSTEM.md`](VISUAL_SYSTEM.md). The
  plan reveals over about 90 frames; a goal steps the model at once. Laptop
  GPU (RTX 4050 via ANGLE/OpenGL ES 3.2, headless Chromium): Arena + 50,000
  points + 20,000 segments at **60–61 fps**, p95 frame 16.9–17.0 ms (10 s);
  on SwiftShader the same load is 1–2 fps, so fps numbers always name the
  renderer (`docs/v2/data/m1/render/`). Screens at 1280 light/dark and 390 px:
  0 console errors, no horizontal overflow, the inspector works
  (`render/shots/`); the `?perf` overlay no longer blocks taps on phones.
  Tests: packages **3,232 / 0 / 0**, vitest **341 / 0 / 0**, tools
  **117 / 0 / 0**. Next: M1.7.

- **M1.7 Timeline (2026-10-08).** `lab_web/src/arena/session.ts`
  (pure, tested): the world track keeps every tick the model reports (pose,
  ranges for the last 12,000, mode, hash, plans) and the computation track
  is the search planned at or before the shown tick, one keyframed
  `PlanStore` per search (a keyframe every 16,384 events). Play / pause /
  speed (0.25–4×) drive the WORLD clock (`frame()` says when a model step is
  due; pausing stops the simulation); history replays then rejoins live.
  `Timeline.tsx`: play, ±1 tick, speed, live, world and computation
  scrubbers, ±1 event. **Seek budget:** on a 380k-event search (Lab 1 arena
  size), every seek < 100 ms and equal to a fresh replay
  (`test/session.test.ts`); in the browser on a real 81,593-event Dijkstra,
  world and computation seeks took ≤ 2 ms
  (`docs/v2/data/m1/timeline/timeline_check.json` + screenshots).
  Tests: packages **3,232 / 0 / 0**, vitest **347 / 0 / 0** (+6), tools
  **117 / 0 / 0**. Next: M1.8.

- **M1.8 Experience (2026-10-08).** `?view=arena` now opens on a
  **recording** (attract mode): `tools/build_attract.mjs` runs the real
  coco_lab + `arena_glue.py` in Pyodide-in-Node at build time (three goals,
  astar / dijkstra / greedy) and writes `generated/arena/attract.mcap` with
  the site's own protobuf encoders (the first v2-container file the page
  reads; 688,717 B, byte-identical across two builds, sha256 d3d18d8e…). It plays while
  Pyodide loads, labelled a MODEL recording; the first click, key, joystick
  move or planner choice hands over to the live model. Also: keyboard teleop
  (W A S D / arrows, space = STOP), an on-screen joystick (mouse, pen,
  touch), side-by-side **compare** of two planners on the same map, start,
  goal and seed (the worker's `compare` changes no model state: same hash
  chain after, tested), an end-of-run card with expansions / path cost /
  path length and the heatmap switched on, and a **share link**
  (`?run=`: spec sha256, seed, input log, final tick and hash chain) that
  replays the run and says whether the chain matched, rather than claiming
  it. `WorldGrid` gained an additive `occupancy` field (11).
  **Browser check** (`tools/perf/experience_check.mjs`, Chromium + GPU,
  0 console errors, all 9 steps pass; `docs/v2/data/m1/experience/`):
  attract moving at 674 ms, first computation shown at 961 ms (live model
  not yet ready); click → live → arrival with totals; W held 1.2 s moved
  0.39 m; joystick drag moved 0.52 m; compare astar 3,904 vs bfs 37,324
  expansions, both path cost 175.18; a shared link replayed to the **same
  chain** at tick 404; a Pixel 7 tap gave a goal with no horizontal scroll.
  Fixed on the way: compare captured the planners chosen at first render,
  and side A's id (−1) collided with an empty PlanStore's; the phone stage
  letterboxed. Tests: packages **3,232 / 0 / 0**, vitest **357 / 0 / 0**
  (+10), tools **117 / 0 / 0**. Next: M1.9.

- **M1.9 Converters (2026-10-09).** All eleven Lab 1 bundles the site
  serves — the five teaching traces, the three arena/costmap traces and
  the **three recorded full-stack runs** (Phase 1C) — convert to v2 run
  files (`lab_web/src/convert/lab1.ts`; built by
  `tools/build_v2_runs.mjs` into `generated/v2/`) and play in the Arena
  viewer at `?view=arena&replay=<id>`, with the timeline and inspector.
  Recorded runs are labelled **STACK** (`TIER_STACK`): the robot is drawn
  where the stack believed it was (AMCL) with ground truth beside it,
  0.1 s of sim time per tick, the search at FollowPath acceptance, the
  arbiter / collision-monitor annotations on the timeline, and the run's
  measured results quoted from the bundle (never recomputed). Traces are
  MODEL (`TIER_TRACE`). No model worker starts for a replay. The old Lab 1
  view is unchanged and still reads the v1 bundles.
  **Lossless, checked strictly:** the v1 arrays are rebuilt from the v2
  CHANNELS alone and the v1 decoder must accept them with the original
  content hash — at every build (a failure stops the build) and in
  `test/convert_lab1.test.ts` (11/11; one flipped ground-truth bit is
  caught; byte-deterministic). Schema: new additive
  `coco.plan.path.poses.v1` / `PathBatch` for the stack's published
  `/lab/plan` (SCHEMAS.md, "Whole bundles"). **Browser check**
  (`tools/perf/replay_check.mjs`; `docs/v2/data/m1/replay/`): 3 STACK runs
  played to the end (760 / 777 / 670 ticks) and 2 traces (incl. the
  283,378-event arena benchmark) fully revealed, first frame 223–539 ms,
  0 workers, 0 console errors; all seven views 0 console errors
  (`console_check.json`). Tests: packages **3,235 / 0 / 0** (the first
  run had 2 `gazebo_models` live-graph tests error with rclpy
  `RCLError: error creating node`; M1.9 touches no ROS package and the
  re-run passed 231 / 0), vitest **374 / 0 / 0** (+17), tools
  **117 / 0 / 0**. Next: M1.10.

- **M1.10 Measure and decide (2026-10-09).** Every B.4 budget measured on
  the final build, laptop in its **power-saver** profile (recorded; M1.5's
  was not, so M1.5 → M1.10 timings are not a controlled comparison). Full
  table: [`v2/M1_RESULTS.md`](M1_RESULTS.md); decision:
  [`v2/adr/0002-wasm-gate.md`](adr/0002-wasm-gate.md) — **port nothing**.
  - **Determinism — met:** 100 recorded sessions (random goals, teleop,
    stops, planner switches) × 150 ticks in Chromium 156, Firefox 157,
    WebKit 27.2 (the site's own worker) and Pyodide-in-Node: 15,000 ticks
    each, **0 differing** (`v2/data/m1/determinism/`). WebKit runs here
    without sudo via `~/coco_lab_m1_ws/bin/webkit_run.sh` (four media
    libraries unpacked privately; nothing system-wide changed).
  - **Correctness — met:** 5,000/5,000 golden searches (1,000 maps).
  - **Laptop performance — met:** 60–61 fps, 50k points + 20k segments.
  - **Responsiveness — met:** warm goal click → first frame drawing that
    goal's search: median **40.4 ms**, max 71.5, 25/25 under 100; seek
    ≤ 0.6 ms. Two bugs found and fixed first: the timer stopped on the
    previous search (earlier "47–73 ms" timed first goals only), and the
    session hid a streaming search until it finished (honest measurement
    before the fix: median 414 ms, p95 2,690 ms). A vitest pins the fix.
  - **Laptop cold start — met for the first visible computation:** 754 /
    1,629 / 3,299 ms (unthrottled / emulated Wi-Fi / 4G, n = 10 each,
    self-hosted); live model ready 5,023 / 6,603 / **10,782** ms (4G over
    10 s). M0 baseline: 12,857 ms.
  - **Hygiene — met:** 0 console errors in all seven views and every
    harness; phone width checked; CI gains a `lab-web-browsers` job
    (determinism in 3 browsers, 5 screenshot scenes with a self-test) and
    a determinism vitest.
  - **Pending Gautham:** phone performance, phone cold start, usability.
  - Also: the `?perf` panel's stale "first frontier node shown" row
    replaced; landing route checked 9/9 (`v2/data/m1/landing/`); two
    findings parked for M2 (`docs/IDEAS.md`): a goal right after a planner
    change waits for the re-plan (median 293 ms, max 4.0 s); attract mode
    costs the live model's load 155–575 ms.
  - Tests: packages **3,235 / 0 / 0**, vitest **381 / 0 / 0** (+7), tools
    **117 / 0 / 0**.
  - **CI** (Lab run 37850645657 on `1abe73f`, all jobs green): the new
    browser job replayed 10 recorded sessions (1,500 ticks each) in
    Chromium, Firefox and WebKit on GitHub's runner — **0 mismatched**
    against the committed Pyodide-in-Node hashes — and all 5 screenshot
    scenes matched the laptop-made baselines **pixel for pixel** (self-test:
    two different scenes differ by 3.1 % of pixels, so the check can fail).
  - The re-runs on the final build replaced `v2/data/m1/timeline/`,
    `experience/` and `replay/`'s files in place; the files the M1.7–M1.9
    entries above quote are in git at `0f90e35` (M1.9) and its parents.

- **M1 independent review (2026-10-09, README §9.9).** A fresh session that
  did not build M1 reviewed PR #20 from a fresh clone (`~/review/coco-labs-m1`,
  head `4e06942`); report: [`v2/reviews/M1_REVIEW.md`](reviews/M1_REVIEW.md).
  Verified: no deleted files, RESULTS.md append-only, suites 3,235 / 381 /
  117, golden traces 5,000/5,000, determinism re-run (25 sessions × 4
  engines, 0 mismatched, 0 against the committed hashes), both schema
  changes backward-compatible (an M1.1 reader parses M1.10 bytes), the
  responsiveness fix pinned by a test that fails without it, 0 console
  errors in all seven views, 14/14 URL forms. **Found:** CI's
  `build-and-test` failed on PR #20 — `coco_schemas` collected 0 tests
  under `colcon test` — so M1's "schema tests in CI" was false; fixed under
  a one-off owner permission (plan-change log). Overstated: "a new Pyodide
  in Node" per determinism session; "every v1 link 9/9" (3 of the 9 are
  Arena URLs). M1 budgets re-measured in the **balanced** profile on AC
  (owner's standard): warm goal → frontier median 42.9 ms; first visible
  computation 631 / 1,366 / 3,381 ms; live model ready 2,683 / 4,061 /
  8,191 ms (desktop / fast-4G / emulated 4G); power-saver rows kept
  (`v2/M1_RESULTS.md`, `docs/RESULTS.md`). `[M1-fix]` commits:
  `setup_webkit_libs.sh`, power state in every harness, `LANDING=arena|v1`,
  the plan-change log, the `coco_schemas` CI fix, this evidence.

## M2 checkpoint log

- **Part A closed (2026-10-09).** M1 reviewed, fixed and merged — see the
  M1 review entry above and the Position table. Public site check after
  the deploy (Chromium, headless): the bare URL opens the Arena, the live
  model became ready at 11.6 s over the real internet (the laptop was
  running the M2 baseline suites at the time; not a budget measurement), a
  real click at (6.0, 4.0) produced that goal's search, drawn 90.7 ms after
  the click; plan, live, localise, map, search and move open v1 with 0
  console errors, 0 page errors, 0 cross-origin requests
  ([`v2/data/m1/exit/public_after_merge.json`](data/m1/exit/public_after_merge.json),
  harness `lab_web/tools/perf/public_check.mjs`).
- **B.1 Preflight (2026-10-09).** Canonical checkout clean, no local-only
  commits; `main` fast-forwarded `9f58b83` → `0a2516a`; branch
  `v2/m2-whole-loop` in worktree `.claude/worktrees/v2-m2-whole-loop`;
  overlay `~/coco_lab_m2_ws` (new; `ls -d` first). Part B of the prompt
  saved as [`v2/M2_PROMPT.md`](M2_PROMPT.md). No phone results are
  recorded here by Gautham, so no M2.0b. **M2 baseline** on `0a2516a`:
  packages **3,235 / 0 / 0**, vitest **385 / 0 / 0**, build tools
  **134 / 0 / 0** (the run read 135: it included one parametrised case for
  the then-uncommitted `public_check.mjs`). Toolchain: Node 24.21.0,
  Python 3.12.3, pytest 7.4.4, hypothesis 6.98.15, numpy 1.26.4, protobuf
  4.21.12, protoc 3.21.12, Pyodide 314.0.7, ROS 2 Jazzy. Power state at
  the baseline: **power-saver, on battery** (AC unplugged, 66 %), load
  4.4 — tests only; no budget was measured in it
  (`~/coco_lab_m2_ws/logs/baseline_env.txt`). Next: M2.0.

- **M2.0 Carry-overs (2026-10-09).** Evidence: `v2/data/m2/m20/`.
  - **Cancellable planning (MODEL).** A tick's inputs are applied first and
    the tick plans once, on the state they leave; a step runs in slices,
    and an input that arrives while a step plans joins its tick (`amend`),
    cancelling the search in flight. The worker yields between slices of
    4,096 events, so the page's input lands within about a slice. M1's
    hash layout is unchanged: M1's 100 recorded sessions give **0
    differing** hashes old vs new (native, 15,000 ticks) and whole vs
    sliced-and-amended (916 ticks amended) (`arena_equivalence.json`), and
    Pyodide-in-Node reproduces M1's committed hashes **15,000 / 15,000**
    (`pyodide_vs_m1_hashes.json`). Measured (balanced, AC, GPU, real
    clicks, n = 25): **goal right after a planner change median 35.2 ms,
    p95 64.2, max 65.5, 25/25 under 100 ms** (target ≤ 100 / ≤ 500; M1:
    293 / 4,029 power-saver, 138.6 / 1,708 balanced); warm goals median
    40.7, max 58.5 — no regression (`responsiveness/`).
  - **Attract mode vs the live model (measured, n = 10, desktop / emulated
    4G):** `eager` first visible computation 610 / 3,371 ms, live model
    ready 2,597 / 8,130; `low` (low-priority fetch) 619 / 3,142 and
    2,608 / **7,895**; `after_pyodide` live ready 2,318 / 7,463 but first
    computation 1,995 / ~7,860 (only 2 of 10 4G runs recorded it);
    `after_live` live ready 2,332 / 7,486, first computation not
    measurable (the harness's goal takes over first). **Default: `low`**
    — the literal "delay until the live model has loaded" (`after_live`)
    saves ~640 ms of live-model-ready on 4G but moves the first visible
    computation to the live model's own (~7.5 s), and README §5.5 (the
    authority) has attract mode play *while* Pyodide loads (deviation,
    recorded). `coldstart/m20_*`.
  - **Live model ready ≤ 10 s on emulated 4G (Plan lens):** met, 7,895 ms
    with the default (balanced, AC).
  - **Every harness records power state:** done in the M1 review
    (`[M1-fix]` `2ad8ecf`).
  - **Lens modules lazy-loaded within 3 s of selection:** the lenses do
    not exist yet; the split loader comes with the lens registry (M2.2)
    and is measured in M2.11.
  - Tests: packages: `coco_lab` 665 → 670 (5 new arena tests); vitest
    385 / 0 / 0; tools 135 / 0 / 0.

- **M2.1 Schemas (2026-10-09).** Ten families, 26 channels, added within
  v1 (`coco_schemas/proto/coco/{estimate,localise,map,control,decide,
  mission,arm}/v1`, `sensor/v1/detect.proto`): estimate; localise.particles
  and localise.ekf; map.grid and map.slam; control.local (candidates,
  per-critic scores, rejection reasons, chosen command); decide.search
  (belief, expected cost per order, action, observation); mission.fsm;
  sensor.detect (abstract, detection probability with its label); arm
  (joints, two fingers, magnet, holding). All flat (repeated scalar
  columns + per-batch scalars), so `coco_lab/columns.py` declares each as
  a table without protobuf. Evidence: `test_compat.py` passes against the
  unchanged M1.1 baseline (additive); `test_columns_m2.py` holds every
  table to its descriptor and round-trips it; TypeScript's `encodeBatch`
  reproduces Python protobuf's bytes for all 18 batch messages
  (`coco_schemas/test/vectors/m2_batches.json`,
  `lab_web/test/schemas_m2.test.ts`, 19 tests). Reference:
  [`v2/SCHEMAS.md`](SCHEMAS.md), "The whole loop's families". Tests:
  `coco_schemas` 91 → **209 / 0 / 0**. Next: M2.2 (lens framework).

- **M2.2 Lens framework (2026-10-09).** `lab_web/src/arena/lens/`:
  a registry of five lenses (Plan, Localise, Map, Move, Decide), each
  with its families, layers (role: computation / uncertainty / world;
  a palette colour; the level it appears at), Inspect charts and Python
  pack; a lens bar (lens tabs, **Watch / Explain / Inspect**, **Focus**);
  Explain: value labels under the mouse (per-lens hover functions; Plan's
  from the shown search) and captions at key events; Inspect: one
  inspector template per family, an event log and metric charts (charts
  only at Inspect or when a mission asks). A family store files every
  batch the model emits by channel and tick (timeline-seekable); the
  worker carries family batches (numeric columns transferred, strings and
  bools as JSON) and static headers. Drawing primitives
  (`render/lensLayers.ts`): instanced points, poses, translucent ellipses
  (an opaque one is refused), coloured line sets, polygons, a log-odds
  texture; Focus dims everything outside the lens (the robot and truth
  never). Palette and [`v2/VISUAL_SYSTEM.md`](VISUAL_SYSTEM.md): a
  fixed colour per new layer, uncertainty translucent, truth an outline.
  Recorded runs open at Explain (their closed set is the content); the
  live arena at Watch. **Lazy Python packs** (the M2.0 carry-over):
  `coco_lab.zip` (core, Plan) 191 → **93 KB**; localise 22 KB, map 53 KB
  (requires localise), move 12 KB, decide 16 KB
  (`lab_web/tools/arena_packs.json`; the build refuses a cross-pack
  import); the trimmed stdlib gains `datetime` and `gzip` (+7.6 KB),
  which the packs need (`stdlib_usage.mjs` now imports every module any
  coco_lab source names). Measured in Chromium (unthrottled, laptop,
  power-saver at the time — not a budget run): a lens's pack ready
  **359–569 ms** after its selection, cold or warm cache (target ≤ 3 s;
  re-measured in M2.11); Watch shows ≤ 2 computation layers in every
  lens; hover label read on screen; Pixel 7: no horizontal scroll; 0
  console errors (`v2/data/m2/m22/lens_check.json`, screenshots); all
  seven views 0 console errors (`m22/console/`); the 5 CI screenshot
  scenes still match M1's baselines pixel for pixel. Tests:
  `lens_registry.test.ts` (9: the rules above), `arena_packs.test.ts` (3:
  every module of every pack imports in Pyodide on the trimmed stdlib).
  The lenses other than Plan show "arrives in M2.x" until their
  checkpoint lands. Suites: vitest **416 / 0 / 0** (385 + 19 + 9 + 3),
  build tools **136 / 0 / 0**; the browser-side algorithm guard
  (`test_tools.py`) holds (a drawing method named like a mapping step was
  renamed). Next: M2.3 (Localise lens).

- **M2.3 Localise lens (2026-10-09).** Evidence: `v2/data/m2/m23/`.
  - **The whole loop's core (MODEL, `coco_lab/arena.py`):** two input
    kinds, `kidnap` and `config` (`key=value`; additive in
    `coco.input.v1`, enum 6 and 7; share links append them, M1 links
    decode unchanged). From the first one: wheel odometry (Sketch's
    motion-model noise), the labelled **wheel-slip option**, and
    subsystems registered by their packs; the planner and the driver use
    the **belief**, never the truth. Without a loop input the state is
    M1's exactly. Documented in [`v2/ARENA_MODEL.md`](ARENA_MODEL.md)
    "The whole loop", with the loop section of the hash layout.
  - **MCL and EKF, step-wise:** `localise.MCL` / `localise.EKF` are Lab 2's
    filters one update at a time; `run_mcl` / `run_ekf` now consume them —
    Lab 2's golden bundles and tests pass unchanged. `coco_lab/loc_arena.py`
    (localise pack) runs them in the Arena on the same odometry and scans
    (MCL and EKF on identical inputs), emitting particle sets, MCL's
    bookkeeping, the EKF's predict/update, every estimator's pose (MCL,
    EKF, dead reckoning) and the errors against the model's truth.
    A test replays the Arena's MCL inputs into a standalone `MCL` and gets
    the same estimates, draw for draw.
  - **Lens (browser):** particles (translucent, size by weight), estimates
    with 95 % ellipses, dead reckoning; controls for filter, particle
    count, injection, motion and sensor noise, slip (all `config` inputs,
    so they are in the run's log); **kidnap by dragging the robot**; error
    series at Inspect (`err_xy.mcl|ekf|odometry`, `n_eff`). Browser check
    (Chromium, `browser/localise_check.json`): the pack loads, the
    families stream, a drag kidnaps the robot exactly where it was dropped
    (error 0.06 → 4.45 m, injection off), 0 console errors. (Fixed on the
    way: a drag also panned the map, so the kidnap landed elsewhere.)
  - **Kidnapping, reproduced with the new engine (MODEL):** Lab 2's
    `sketch_rates.py`, now running on the step-wise MCL, gives **every
    per-seed result identical** to the committed Lab 2 file — kidnap off
    **0/20**, augmented **18/20**, fixed 13/20, EKF never; global 9/20;
    arena kidnap 0/20 vs 2/20 (`sketch_rates_new_engine.json`).
  - **New, closed loop (MODEL):** the same kind of kidnap in the Arena,
    where the robot drives on its belief: **0/20 recovered with injection
    off and 0/20 with augmented** (500 particles, 70 s); the lost robot
    drove into walls in 19/20 and 17/20 runs, and a stopped robot gives
    MCL no more updates (`arena_kidnap.json`). Lab 2's 18/20 was open
    loop (its Sketch driver followed the TRUE pose), in a teaching room;
    the difference is the loop, not the filter.
  - **Wheel slip vs the recorded Gazebo drives (MODEL vs STACK):** with
    slip on, the model's wheel odometry ends 17.14 m / 3.14 rad from its
    truth on tour 1 (Gazebo: 17.24 m / 2.69 rad) and 2.10 m / 3.05 rad on
    the square (Gazebo 2.30 / 2.45), and the model's truth ends 0.26 m
    from Gazebo's on the square (2.08 m with slip off) — but on tour 2
    (Gazebo 2.60 m) it ends 16.3 m off and its truth 17.0 m from
    Gazebo's (1.8 m off). Gazebo's two tours drifted 17.2 m and 2.6 m:
    no single ratio fits both. **Slip stays OFF by default**
    (`slip_fidelity.json`).
  - **Determinism:** 10 whole-loop sessions (range noise, MCL/EKF/both
    with random knobs, slip, 7 kidnaps) × 150 ticks in Pyodide-in-Node,
    Chromium, Firefox and WebKit: **1,500 ticks each, 0 mismatched**
    (`determinism_loop/`); the harness gained `make --loop 1` and loads
    every pack.
  - Tests: packages **3,371 / 0 / 0** (corrected at M2.6 from 3,375, a sum slip; `coco_lab` 670 → 681:
    `test_loc_arena.py` 11; `coco_schemas` 209 → 211), vitest **417 / 0 / 0**,
    build tools **137 / 0 / 0**. Next: M2.4 (Map lens).

- **M2.4 Map lens (2026-10-09).** Evidence: `v2/data/m2/m24/`.
  - **Lab 3's algorithms, step-wise and live (MODEL):** `fastslam.FastSlam`
    and `posegraph.PoseGraph` are Lab 3's SLAMs one update at a time;
    `run_fastslam` / `run_pose_graph` now consume them (Lab 3's tests and
    bundles pass unchanged). `coco_lab/map_arena.py` (map pack) runs
    occupancy mapping (from true poses, dead reckoning or the belief),
    EKF-SLAM, FastSLAM and the pose graph in the Arena on its odometry and
    LiDAR at Lab 3's update rule, on a 0.10 m grid; `config` keys
    `map.algorithm|poses|fastslam.particles|pose_graph.loop_closure`.
    Tests: known-pose mapping gives the grid Lab 3's `OccupancyGrid` gives
    on the same scans; FastSLAM gives the standalone class's estimates draw
    for draw. Documented in [`v2/ARENA_MODEL.md`](ARENA_MODEL.md) "The
    map subsystem", with its hash section.
  - **EKF-SLAM's landmark sensor is labelled IDEALISED** in the data
    (`coco.map.slam.header.v1` `sensor_label`: "... COCO has none") and on
    screen (controls and hover).
  - **Loop closure before and after:** at each closure the graph goes out
    twice, `raw` and `optimised`, each with its χ² (tested: after ≤
    before); the lens keeps the last closure's before-graph, faint.
  - **ATE and F1** (`mapeval`, as Lab 3 scores) every 10 updates, as
    metrics charted at Inspect.
  - **The map-the-arena scenario in the new engine (MODEL;
    `map_arena_scenario.json`):** Lab 3's scenario (start, six waypoints,
    seed 21, alphas 0.02, range σ 0.02 m) through Lab 3's engine and
    through the Arena. Lab 3 → Arena: known poses F1 **0.694 → 0.755**;
    dead reckoning ATE 1.795 → 0.708 m, F1 0.236 → 0.208; FastSLAM ATE
    0.380 → 0.190 m, F1 0.427 → 0.374; pose graph ATE **1.722 → 0.119 m**,
    F1 **0.218 → 0.642** (3 loop closures in the Arena run). The engines do
    not drive the same path — Sketch drives straight lines by the TRUE
    pose, the Arena plans each leg and drives it by its belief — so these
    are side by side, not expected equal; the pose graph's difference is
    **not attributed** (Lab 3's closure count on this drive was not
    extracted). The Arena scores F1 without moving the map by the ATE
    alignment; Lab 3 moves it.
  - **Lens (browser, `browser/map_check.json`):** the built map (log-odds,
    unknown veiled so the world shows faintly beneath), the SLAM
    trajectory, landmarks with 95 % ellipses, FastSLAM particles, the pose
    graph with loop edges in their own colour and the before-graph;
    controls as `config` inputs. Chromium: the map's header arrived
    877 ms after selecting the lens (power-saver, battery); a 2 m square driven by clicks closed
    **3 loops**, drawn before and after; EKF-SLAM's IDEALISED label
    visible; **0 console errors, 0 three.js warnings**.
  - **Two renderer defects found and fixed on the way.** (1) M1's planned
    path line was updated with `setFromPoints` on a reused geometry, which
    in three r186 only overwrites in place: **every replanned path after
    the first was drawn cut to the first path's length or with its old
    tail** (three.js warned; nothing failed). Now a new geometry each time
    (`setLinePoints`, tested, including a test that the old way truncates).
    (2) `LensLayers.applyOpacity` reset `transparent` from opacity alone,
    so a texture's own alpha was ignored and the built map drew unknown
    cells opaque black over the whole world (tested).
  - **Determinism with mapping on:** 10 sessions × 150 ticks
    (`determinism.mjs make --loop 1 --map 1`; every algorithm drawn: pose
    graph 4, EKF-SLAM 3, occupancy 2, FastSLAM 1) × Pyodide-in-Node,
    Chromium, Firefox, WebKit: **0 mismatched of 1,500 ticks each**
    (`determinism_map/`); native CPython 3.12.3 against the Pyodide hashes:
    **0 of 1,500** (`determinism_map/cpython.json`).
  - Tests: packages **3,387 / 0 / 0** (corrected at M2.6 from 3,391; `coco_lab` 681 → 697:
    `test_map_arena.py` 16), vitest **424 / 0 / 0** (+7: `lens_layers`,
    `renderer_path`), build tools **138 / 0 / 0**. (The first vitest run
    failed `site.test.ts` on a `__pycache__` the CPython check wrote under
    `lab_web/src`; removed, and the check no longer writes bytecode.) Next:
    M2.5 (Move lens).

- **M2.5 Move lens (2026-10-09).** Evidence: `v2/data/m2/m25/`; write-up
  [`v2/M2_MOVE_COMPARISON.md`](M2_MOVE_COMPARISON.md).
  - **Three teaching controllers (MODEL, `coco_lab/control.py`):** a DWA
    sampler after DWB (DWB's critics and scales; 11 × 21 samples, not 819),
    regulated pure pursuit (Lab 5's RPP parameters, collision detection on
    the arc), a small MPPI (Lab 5's horizon, noise, temperature and critic
    weights; 128 samples, not 2,000). Each sees a 3 × 3 m local window at
    0.05 m around the BELIEVED pose, marked from the current scan and
    inflated as the mission's local costmap is (inscribed 0.255 m, tested),
    and emits `control.local` with per-critic scores and rejection reasons.
    Every simplification is listed in the module docstring.
  - **The move subsystem (`coco_lab/move_arena.py`, move pack):**
    `move.controller|scenario|belief_offset`; Nav2's FollowPath outcomes
    and codes (103/104/105). Three additive core hooks in `arena.py`
    (`command`, `discs`, `world_step`); with none provided every existing
    hash is unchanged. **Arena actors have collision bodies** (the LiDAR
    sees them, the robot cannot drive into one, an actor waits for the
    robot), unlike Lab 5's visual-only Gazebo actors; said wherever the two
    are compared.
  - **Lab 5's scenarios rebuilt from their definitions:**
    `coco_lab/move_scenarios.py`, generated from `coco_lab_ros/config/`
    (the frozen paths and `lab5_scenarios.json`), pinned to them by a test.
  - **Model vs STACK (`move_comparison.json`, 5 seeds × 3 controllers × 4
    scenarios; Lab 5's metrics code and obstacles):** the outcome and code
    agree in **9 of 9** cells of the hairpin, the crossing and run 15 —
    including DWB's hairpin failure (DWA: 5 × 105, DWB: 5 × 105), a
    coincidence of outcome whose mechanism was not examined. The head-on
    scenario **differs**: the model's DWA and MPPI fail (104) where the
    stack's DWB and MPPI "succeeded" by passing through the person (contact
    5/5 each); RPP fails (104) in both. The model tracks tighter (0.020–
    0.043 m vs 0.049–0.143 m) and its MPPI is slower (86 vs 52 s on the
    hairpin); neither gap is attributed.
  - **Run 15 in the model (MODEL; STACK 9/9 beside it):** belief 3.4 m
    north of the truth; the whole path outside the window around the
    belief; every controller fails INVALID_PATH in its first cycle with 0
    candidates, 15 of 15 runs (Lab 5: 9 of 9, code 103, 0 of 0 candidates).
  - **Lens (browser, `browser/move_check.json`, Chromium):** candidates
    shaded by cost, rejected ones, the chosen trajectory, the lookahead,
    the local window, the given path, the actors' bodies; controller and
    scenario pickers as `config` inputs. Run 15 from the picker for each
    controller: one `invalid_path` cycle with 0 candidates, belief–truth
    gap 3.4 m; the crossing with DWA succeeded with candidates, the chosen
    trajectory and the actor drawn; 0 console errors, 0 three.js warnings.
  - **Cost per tick (CPython, crossing):** DWA 23.6 ms, RPP 12.7 ms, MPPI
    32.5 ms (MPPI's normals now come two per 64-bit draw; it was 50.5 ms),
    of which the M1 scan is about 10 ms. Browser budgets: M2.11.
  - **Determinism with local control on:** 10 sessions (every controller
    and scenario drawn) × Pyodide-in-Node, Chromium, Firefox, WebKit:
    **0 of 1,500 ticks mismatched each**; CPython vs Pyodide **0 of 1,500**
    (`determinism_move/`).
  - Tests: packages **3,409 / 0 / 0** (corrected at M2.6 from 3,413; `coco_lab` 697 → 719:
    `test_move_arena.py` 22), vitest **424 / 0 / 0**, build tools
    **139 / 0 / 0**. Next: M2.6 (Decide lens and the fetch mission).

- **M2.6 Decide lens and the fetch mission (2026-10-09).** Evidence:
  `v2/data/m2/m26/`. Documented in [`v2/ARENA_MODEL.md`](ARENA_MODEL.md)
  "The mission subsystem".
  - **The fetch (MODEL, `coco_lab/mission_arena.py`, decide pack):**
    localise → choose a bay → plan → local control → detect → grasp →
    return, each step done by the pack that owns it (`mission.fsm`
    transitions carry the event and the reason in words).
  - **Lab 4's Bayesian bay search:** the problem is Lab 4's exactly
    (`coco_lab/fetch_problem.py`, generated from
    `build_search.arena_problem()`; a tools test pins it); uniform prior,
    **d = 0.9 labelled ASSUMPTION** in the data and on screen, Bayes on a
    miss, the expected cost of every order of the bays left and the chosen
    bay at each decision (tested against `regionsearch` choice by choice).
  - **`sensor.detect`:** abstract colour detection from the bay the robot
    is TRULY at (within 0.6 m of its pre-ramp pose), never a false
    positive, at the world's rate `mission.detect` (default 0.9). Across
    the matrix below, looks at the true bay found the target 30 times and
    missed 4.
  - **The arm (`coco_lab/arm.py`):** `arm_ik.py`'s geometry (a test pins
    every constant), `pick_place.py`'s verified joint poses interpolated;
    two fingers and a magnet, **the magnet holds**. Side-view inset drawn
    from the model's batches (`coco.arm.v1` gained `elbow_x`/`elbow_z`,
    fields 13–14, additive; the page computes no kinematics).
  - **SIMPLIFIED, said on screen:** the Arena is flat, so the ramp climb is
    not modelled; survey and grasp happen at the pre-ramp pose. Recovery
    after a controller gives up: back up 0.30 m and re-plan, at most 3 —
    after Nav2's BackUp, without its costmap clearing, spin or wait.
  - **Core:** `arena.plan_clearance` (hashed only when set) — the mission and
    the local controllers plan at 0.40 m, because M1's 0.22 m paths left no
    margin (measured: DWA refused its first leg; a 0.19 m MCL error put the
    robot against a box); `Arena.request_goal`; the localiser's
    `quality()`.
  - **Fetch matrix (MODEL, `fetch_matrix.json`, 4 colours × 2 seeds):**
    no localiser **6/8**, MCL **8/8**, MCL + RPP **4/8**, MCL + MPPI
    **7/8**, MCL + DWA **4/8**. Every "target not found" (4) is the camera
    missing the true bay at d < 1; every MCL + RPP/DWA navigation failure
    (7) is NO_VALID_CONTROL on the leg after Bay 4, where three backups did
    not help — **not attributed**. RPP needed 34 recoveries across its 8
    runs. Not a rate for the robot.
  - **Whole-loop visibility (MODEL):** told it is 4 m south of the truth,
    the robot drives to where it believes Bay 3 is; the camera sees Bay 4;
    the miss is booked against Bay 3 (P 0.25 → 0.03), then it drives into
    what it believed was clear and the leg fails (no progress) — 3 of 4
    colours; yellow, whose target IS in Bay 4, was fetched. Tested, and
    seen in the browser with the true error (4.00 m) shown beside the
    robot's own view.
  - **Lens (browser, `browser/mission_check.json`, Chromium):** bays filled
    by belief, the chosen bay, every look; the mission panel (state and
    reason, the belief table with d's label, true error vs the robot's
    σ, the arm inset); controls as `config` inputs, a config for a pack not
    yet loaded now waits for it. A red fetch with the target in Bay 3:
    localise → … → done, `fetch`, the inset "magnet on, holding the
    target"; then the 4 m mislocalisation: the miss booked against Bay 3
    while the camera saw Bay 4. 0 console errors, 0 three.js warnings.
  - **Determinism with the mission:** 10 sessions × 300 ticks × 4 engines,
    **0 of 3,000 ticks mismatched each**; CPython vs Pyodide **0 of 3,000**
    (`determinism_mission/`). (The session generator's kidnap spot
    (12, 5.5) lay inside a box; replaced by (10, 3). No committed session
    had drawn it — checked.)
  - Tests: packages **3,425 / 0 / 0** (`coco_lab` 719 → 735:
    `test_mission_arena.py`), vitest **424 / 0 / 0**, build tools
    **142 / 0 / 0** (+3: `test_fetch_problem.py` 2, the conditions check
    of `mission_check.mjs` 1). The package totals recorded at M2.3, M2.4
    and M2.5 were each 4 too high (a sum slip; the per-package counts were
    right) — corrected above, re-added from the logs. Next: M2.7
    (converters).

- **M2.7 Converters (2026-10-09).** Evidence: `v2/data/m2/m27/`; documented
  in [`v2/SCHEMAS.md`](SCHEMAS.md) "Labs 2–5, without loss".
  - **Labs 2–5 convert losslessly into the whole loop's families**
    (`lab_web/src/convert/lab2.ts`, `lab3.ts`, `lab4.ts`, `lab5.ts`,
    `lab5replan.ts`): every array rebuilt from the CHANNELS alone and
    accepted by the lab's own v1 decoder, which re-checks the content hash;
    an unknown array is refused, never dropped; every channel is the
    registry's (tested). Round trips, all exact: Lab 2's 5 bundles, Lab 3's 5
    (the recorded tour as STACK, its slam_toolbox / Cartographer runs
    labelled STACK, coco_lab's MODEL), Lab 4's 2, Lab 5's 4 drive bundles
    (54 runs, one v2 run per drive) and 4 replanning bundles.
  - **The 16 searches recorded on the full stack replay byte for byte
    through the new pipeline** (hard requirement): converted to
    `p05_matrix.mcap` (the vitest test requires that exact file), then
    `coco_schemas/test/test_search_replay_v2.py` takes each search's looks
    off the CONVERTED observation channel alone, `replay_search` chooses
    every bay again, and the re-encoded channels equal the file's messages
    byte for byte — 16 of 16; one flipped look is caught.
  - **Lab 5's Nav2 candidate overlays play as STACK**: the build converts
    every drive, drawn on Nav2's saved map, into `generated/v2/lab5_*.mcap`
    (54 runs, listed in the viewer); `?view=arena&replay=<id>` plays it
    through the Move lens — Nav2's own candidates and chosen trajectory,
    nothing computed, Lab 5's measured outcome on the card. Browser check
    (`browser/stack_drive_check.json`, Chromium, `lab5_static_room_dwb_1`):
    header STACK, Nav2's candidates and its chosen trajectory drawn, the
    card "follow_failed (code 105) · tracking error mean 0.141 m", 0
    console errors, 0 three.js warnings.
  - **Additive schema changes within v1** (no renumbering, nothing removed):
    `coco.truth.actors.v1` (`ActorPoseBatch`), D* Lite's event kinds and
    `rhs` / `round`, `ScanBatch.ranges_f64`, `MapGridSnapshotBatch.cells_u8`.
    `test_columns.py` now names the two D*-only fields A*'s emitter never
    fills.
  - The other converted runs (Labs 2, 3, 4 and Lab 5's replanning) are
    verified by tests and not yet served: their lenses replay them at M2.8
    / M2.10 or the v1 links forward to `/v1/`.
  - Tests: packages **3,432 / 0 / 0** (`coco_schemas` 211 → 218:
    `test_search_replay_v2.py` 4, the new channel and the D*-only field
    check), vitest **450 / 0 / 0** (+26: the five converter test files),
    build tools **143 / 0 / 0** (+1: the conditions check of
    `stack_drive_check.mjs`). Next: M2.8 (Learn missions).
- **M2.8 Learn missions 1–6 (2026-10-10).** Evidence: `v2/data/m2/m28/`;
  coverage table [`v2/M2_CLAIMS_COVERAGE.md`](M2_CLAIMS_COVERAGE.md).
  - **Six missions as data** (`lab_web/missions/NN-<id>.yaml`, schema
    `coco.mission.v1`): find a path, what if the world changes, where am I,
    build a map, avoid things, where to look. Each has the seven beats in
    order — hook, predict, reveal, manipulate ("Try it"), explain, check
    against the Stack, challenge (a stub until M3) — and **61 claims**, each
    with a learner label and evidence references.
  - **The evidence check** (`lab_web/tools/missions.py`, CI test
    `lab_web/tools/test_missions.py`, 20 tests): a reference is
    `docs/RESULTS.md "<heading prefix>"` resolving to **exactly one**
    heading, a committed file, or `file::function` (the function must
    exist). Any claim with no evidence, an unresolvable reference, an
    unknown label, or a claim no beat shows fails. `build_catalog.py`
    refuses to write the site if any fails; `build_v2_runs.mjs` refuses a
    replay link to a run it did not build. Every beat's Arena `cfg` lines
    are applied to the Python Arena in the test (an unknown key raises).
  - **Coverage: 98 of 98 v1 claims** (`v2/data/m2/m28/v1_claims.json`:
    every `cite`/`cites`/`citation` object of the v1 site data and every
    `className="cite"` element of the v1 views, made by `v1_claims.py`),
    including the negative and unresolved results (the AMCL kidnap A/B
    p = 0.24, the backends' loop closure making maps worse, DWB's 0/5
    hairpin, D* Lite doing more work on Experiment C, run 15). Each number
    a mission quotes was re-read from its committed source in this session.
  - **Two v1 citations did not resolve as written**, found by the check:
    v1 cited `"A — SmacPlanner2D and the evidence for it"` (the heading is
    `A\* — SmacPlanner2D, and the evidence for it`) and `"Global
    relocalization converges to an unplannable pose on this map"`, which is
    a bold paragraph, not a heading — the mission cites its enclosing
    heading, "What the recovery cannot fix, and why". A test pins the second.
  - **The player** (`?view=learn[&mission=<id>&beat=<n>]`, its own
    code-split app, 6.18 kB): predict-then-reveal (evidence hidden until an
    answer is committed; the options lock; a wrong answer is told the right
    one), each claim with its label, the label's meaning and links to its
    committed evidence, a link to the mission's v1 page. A beat opens the
    Arena with `lens`, `level`, `replay` and the new `cfg` lines; the Arena
    applies exactly those settings in place of the lens's defaults, its
    controls start from them, and "← Back to the mission" returns to the
    beat. Browser check (`browser/learn_check.json`, Chromium): all 6
    missions × 7 beats, all 61 claims shown with a label and ≥ 1 evidence
    link, 0 console errors; the Map beat's four settings applied exactly
    and shown on its controls; the Stack beat plays `lab5_static_room_dwb_1`
    as STACK; mission list and a beat at 390 px: 0 px sideways overflow.
  - **Fixed on the way**: a mission's settings were overridden by the lens
    defaults and the controls showed their own defaults rather than what
    the model was told (both measured in the browser check before the fix);
    the Move caption printed the Lab 5 converter's record marker ("Controller:
    eval.") on every recorded cycle — it now says "Nav2 scored N candidates
    this cycle; M were valid" (test `captions.test.ts`).
  - **Label vocabulary — a deviation for Gautham to rule on**: missions use
    README's MEASURED, ASSUMPTION, SIMPLIFIED MODEL, SIMULATION RESULT,
    INFERENCE, plus UNRESOLVED (the evidence class, for the unresolved
    results the prompt requires) and **TESTED** (a property test proves it)
    for the theorem-like claims none of README's labels fits. REAL ROBOT
    RESULT is never used (a test forbids it).
  - Not done here: the converted Labs 2–4 runs and Lab 5's replanning are
    still not served in the viewer (Mission 6's Stack beat shows the Phase 5
    matrix as cited claims, not a replay); the challenge beats are stubs.
  - Tests: packages **3,432 / 0 / 0** (unchanged), vitest **458 / 0 / 0**
    (+8: `learn.test.ts` 6, `captions.test.ts` 2; the landing test covers
    `?view=learn`), build tools **164 / 0 / 0** (+21: `test_missions.py`
    20, the conditions check of `learn_check.mjs`). Next: M2.9 (fidelity
    report v1).
- **M2.9 Fidelity report v1 (2026-10-10).** Report
  [`v2/FIDELITY_v1.md`](FIDELITY_v1.md), GENERATED by
  `lab_web/tools/fidelity.py` from `v2/data/m2/m29/fidelity_v1.json`
  (made by `v2/data/m2/m29/arena_fidelity.py`); a test fails if it is stale.
  - **Method (inputs held fixed):** the ARENA (MODEL) measured against Lab
    2's two recorded Gazebo fidelity sessions (`~/coco_lab_runs/lab2/
    fidelity_1`, `fidelity_s1`; STACK) with Lab 2's own loaders and
    statistics imported unchanged; controller tracking re-tabulated from
    M2.5 (a test checks every row equals M2.5's JSON).
  - **LiDAR:** 237 of 240 scans, 111,804 beams both returned: |e| median
    2.2 mm, 95th percentile 9.3 cm, 99th 1.43 m; 86.7 % within 5 cm of
    Gazebo. **The Arena's world casts exactly like the Stack's saved map —
    113,760 of 113,760 beams identical to Lab 2's Sketch on the Nav2 map** —
    so its LiDAR gap is Lab 2's, not a new one. (That identity is with the
    map, not with Gazebo's sensor; the M2 review, 2026-10-10.) Lab 2's class split cannot locate the large errors (111,786 of
    111,804 beams end in OCCUPIED cells); the report says so and cites Lab
    2's own finding about the bays' 3D ramps as Lab 2's, not as re-measured.
  - **Odometry, straight and turning, slip off and on** (200 noise seeds):
    straight 6.4 m — Gazebo 0.000 m, Arena median 0.21 m either way (its
    noise is direction-blind). Square 15.4 m / 11.0 rad — Gazebo 2.298 m;
    Arena slip off 0.286 m, slip on 2.091 m. Yaw over-count (wheel rotation
    / true rotation): Gazebo 1.223× (square), 1.270× and 1.269× (tours);
    Arena slip off 1.000×, slip on 1.290×. **The slip factor was fitted on a
    recorded tour**, so the tour rows are not independent; the square is.
    Gazebo's own two runs of the same tour ended 17.24 m and 2.59 m off —
    one run is not a rate. Lab 2's driver steered on ground truth, so body
    motion under the same commands is compared on the square only (Arena
    body 2.08 m from Gazebo's with slip off, 0.26 m with slip on).
  - **Controller tracking:** on the hairpin and the crossing the model's
    mean tracking error is 0.020–0.043 m against the stack's 0.049–0.143 m;
    outcomes agree there and in run 15, differ head-on by construction.
  - **"Model gap" chips** (`lab_web/src/learn/gaps.tsx`): each lens declares
    the gaps its lessons depend on (`registry.ts` `gaps`: Plan none;
    Localise, Map LiDAR + odometry; Move LiDAR + controllers; Decide all
    three) and missions 3–6 declare theirs (1 and 2 plan on the true map:
    none). A chip opens to its text, rendered at build into
    `generated/fidelity.json` from the committed JSON (never typed), and
    links to the report's section. Browser check
    (`v2/data/m2/m29/browser/learn_check.json`): no chip on missions 1–2,
    the right chips on 3–6 and on the Map lens, the LiDAR chip opens to
    "median 2.2 mm", 0 console errors, 0 px overflow at 390 px.
  - Tests: packages **3,432 / 0 / 0** (unchanged), vitest **459 / 0 / 0**
    (+1: the registry's gaps), build tools **172 / 0 / 0** (+8:
    `test_fidelity.py`). Next: M2.10 (retire the v1 views).
- **M2.10 Retire the v1 lab views (2026-10-10).** Decision record
  [`v2/adr/0003-v1-archive.md`](adr/0003-v1-archive.md); evidence
  `v2/data/m2/m210/`.
  - **`/v1/` is the frozen v1 build, made from its tag at deploy time**
    (`lab_web/tools/build_v1_archive.sh`): a depth-1 clone of
    `coco-lab-v1-final` (refused unless it is `3571169`), the tag's OWN
    `build_catalog.py`, `npm ci` and `vite build` at `/coco-labs/v1/`, the
    tag's own dist check, copied into the Pages artifact. Measured locally:
    108 s, 23 MB, 78 files. Two builds differ only in `created_utc` in 13
    bundle manifests (excluded from every content hash by design;
    `v1_archive_build.json`). Not stored anywhere new — options B (commit the
    built files) and C (a release asset) are recorded in the ADR.
  - **Routing** (`lab_web/src/landing.ts`, `test/landing.test.ts`): a bare
    `?view=plan|localise|map|search|move` goes to its Learn mission;
    `?view=live` stays in `main` (until M5), now as its own page
    (`src/ui/LiveApp.tsx`, the same `LiveView`); a Lab 1 bundle or share link
    naming a bundle unchanged opens its converted run in the Arena
    (`?view=arena&replay=<id>`); everything else a v1 page understood — share
    links with settings or map edits, deep links into a lab, `?view=exhibit`,
    unknown bundles — goes to `v1/` with its query intact. Missions link to
    their v1 page in the archive (`v1/?view=…`; a test enforces it).
  - **Every v1 URL form resolves with 0 console errors** (B.3 "Links"):
    `v1_links_check.mjs`, 22 forms, Chromium, the built site served with the
    archive at `v1/` — 22 of 22 (`browser/v1_links_check.json`); it now runs
    in CI's browser job. The Learn check passes on the same build
    (`browser/learn_check.json`).
  - **The removal preconditions held before any code was removed:** the URL
    test above, `M2_CLAIMS_COVERAGE.md` complete (98 of 98), the 16 searches
    replaying byte for byte (`coco_schemas/test/test_search_replay_v2.py`).
  - **Removed (69 files, listed in the commit):** the v1 lab view code — 52
    files under `lab_web/src` (`ui/` except `LiveView.tsx` and `style.css`,
    `lab/`, `trace/`, v1 `render/`, the `loc|map|move|search` view and
    catalog modules, `model/mode.ts`, and the v1 recompute worker
    `worker/`); the 7 vitest files that tested them and the share-link
    golden vectors; the 5 Python glue tests of the removed worker,
    `make_share_vectors.py`, `time_glue_cpython.py`; and two v1-only
    harnesses, `perf/baseline.mjs` (M0's v1 timings) and
    `perf/landing_check.mjs` (superseded by `v1_links_check.mjs`). Their
    committed evidence stays, reproducible from the tag. The site data the
    v1 views read is still built: the converters and the missions read it.
    Lab 5's three site-data tests moved to `test_lab5_site.py`.
  - CI (`lab.yml`): the `lab-web` job builds the archive into the Pages
    artifact (timeout 20 → 30 min); the browser job builds it and runs the
    URL forms. `check_dist` no longer requires v1's worker chunk.
  - Tests: packages **3,432 / 0 / 0** (unchanged); vitest **343 / 0 / 0**
    (−116, all from listed deletions: `trace` 47, `lab` 21, `share` 20,
    `localise` 10, `mapview` 9, `moveview` 9, `searchview` 3, `site` −1 (the
    worker-glue check); `landing` +4, 4 → 8; counted by running each file at
    `74f5170`); build tools **126 / 0 / 0** (−46: the glue tests `test_glue`
    12, `test_loc_glue` 13, `test_move_glue` 12, `test_map_glue` 6,
    `test_search_glue` 6; `test_lab5_site` +3, `test_missions` +1, the
    harness conditions check −1). Next: M2.11 (measure and decide).
- **M2.11 Measure and decide (2026-10-10).** Results
  [`v2/M2_RESULTS.md`](M2_RESULTS.md) (appended to `docs/RESULTS.md`);
  evidence `v2/data/m2/m211/`; decision record
  [`v2/adr/0004-wasm-gate-m2.md`](adr/0004-wasm-gate-m2.md).
  - **Every agent-measured B.3 criterion is met** (balanced, on AC, the
    final M2 build): determinism 4 engines × 100 sessions × 150 ticks, 0
    differing (digest `6713478e0ec2…`); 60–61 fps on the fetch mission with
    every lens's default layers plus the M2 stress (2,000 particles, 1,000 ×
    56-step rollouts, a full grid, rebuilt at 10 Hz); goal after a planner
    change median 43.7 ms, max 66.5; seek on a 5-minute fetch recording max
    33.1 ms to the redrawn frame; emulated 4G first visible computation
    median 3,005 ms and live model ready median 7,870 ms (max 8,158); lenses
    ready ≤ 205 ms warm; 22 / 22 v1 URL forms; 0 console errors on 14 pages.
  - New harness pieces: `?stress=m2` (`src/arena/stress.ts`) and
    `?layers=all` in the Arena; `render_fps.mjs --scene m2`;
    `seek_check.mjs`; `console_check.mjs` covers M2's pages.
  - **No WebAssembly port** (ADR 0004): nothing fails a budget.
  - `PHONE_MEASURE.md` has an M2 section (the fetch mission and lenses);
    `USABILITY_TEST_M2.md` is the script and table for missions 1, 3 and 5.
    Both stay **pending Gautham**.
  - **Found:** unattended upgrades moved the NVIDIA userspace libraries to
    580.178.04 at 06:18 with the kernel module still 580.173.02 — NVIDIA EGL
    fails until the machine is **rebooted** (owner action). All timings were
    written by 05:58; the WebKit determinism leg was re-run with Mesa EGL.
    In the seek recording 1 of 4 fetches completed: later fetches inherit the
    pose where DWA stalled (reproduced in Python; M2.6's DWA weakness, parked
    in IDEAS). Fixed: the mission state label ("Go To_bay").
  - **CI on PR #21 caught a defect in `build_v1_archive.sh`:** given a
    RELATIVE output path (as `lab.yml` passes it), the copy landed inside the
    tag's clone, so the Pages artifact had no `v1/` and 10 of the 22 URL
    forms failed in CI with 404s (locally the path was always absolute). The
    script now resolves its paths first and refuses to finish without
    `OUT/index.html`; re-checked locally with CI's relative path.
  - **CI green on PR #21** at `0687c4f` (`lab.yml` run 38015704616: every
    job; the archive in the Pages artifact; 22 / 22 URL forms in CI). The PR
    is open and **not merged** (the agent's merge permission covered PR #20
    only).
  - Tests: packages **3,432 / 0 / 0**, vitest **343 / 0 / 0**, build tools
    **127 / 0 / 0** (+1: the conditions check of `seek_check.mjs`). Next:
    the pull request into `main` (not merged by the agent), Gautham's phone
    and usability rows, and a fresh review session.

## M3 checkpoint log

- **M3 setup, B.1 (2026-10-10).**
  - **Start:** PR #21 merged into `main` as `d9ae365` (Part A, M2 review).
    The canonical checkout was clean and fast-forwarded to it. Branch
    `v2/m3-play-casefiles`, worktree `.claude/worktrees/v2-m3-play-casefiles`,
    overlay `~/coco_lab_m3_ws` (helpers in its `bin/`, ROS domain 87, serve
    port 4214).
  - **Baseline at `d9ae365`:** packages **3,432 / 0 / 0**, `lab_web` vitest
    **343 / 0 / 0** (31 files, typecheck clean), build tools **127 / 0 / 0**,
    generated TypeScript current. Toolchain: Node 24.21.0, Python 3.12.3,
    ROS 2 Jazzy, Playwright Chromium 156 / Firefox 157 / WebKit 27.2.
    Balanced profile on AC (`~/coco_lab_m3_ws/logs/suites_m3base.out`).
  - **Phone results in this file:** none recorded yet (`v2/PHONE_MEASURE.md`
    tables blank), so no budget fails and there is no M3.0b.
  - **Recorded here:** M2 closed (agent-measurable) with the merge SHA;
    `v2/M3_PROMPT.md` (Part B of the owner's prompt); the post-merge public
    check `v2/data/m2/exit/`.
  - **Next:** M3.0.

- **M3.0a, the v1 site as a built artifact (2026-10-10).** This is the
  owner's decision.
  - **Built once:** `9f58b83` with its own tooling, then made
    self-contained by `lab_web/tools/v1_site.py assemble`:
    - Pyodide 314.0.7 self-hosted (the npm package's five core files plus
      micropip 0.11.1, checked against `pyodide-lock.json`)
    - the CDN URL rewritten in the page bundle (1 occurrence) and removed
      from the CSP (2)
    - 84 files, 36,670,880 B, tree `6857ff56…`
  - **Published:** committed to the new orphan branch **`v1-site`** at
    **`36e6500`**.
  - **Served:** both `lab.yml` jobs run `fetch_v1_site.sh`. It fetches that
    pinned commit, verifies every file and the tree hash, and copies it;
    nothing is built at deploy.
  - **Checked weekly:** `.github/workflows/v1_reproducible.yml` rebuilds
    from source and compares.
  - **Measured:**
    - the v1 worker's requests went from 6 CDN files to **0 third-party**,
      with the same trace sha256 `4dddb6623b9b…` for an edited share link
    - 22 / 22 URL forms and 6 / 6 archive views, 0 console errors
    - a second build from source has the same content (13 files differ
      only in `created_utc`)
  - **Recorded:** ADR 0003 amended.
  - **Two v1-era copy lines are kept as built and reported to the owner:**
    - the footer's "only third-party request is Pyodide" (now
      conservative)
    - the meta description "…a real ROS 2 robot's maps"
  - **Tests:** `test_v1_site.py` 7 / 0 / 0.
  - **Evidence:** `v2/data/m3/m30/`.
  - **Next:** M3.0b, "reset home" for the fetch mission.

- **M3.0b, "reset home" for the Arena fetch mission (2026-10-10).**
  - **The rule** (`coco_lab/mission_arena.py`): a `mission.start` that
    arrives while the mission is not idle (a fetch already ran in this
    session: done, failed or still going) first calls
    `Arena.reset_home()`. That is the `reset` input's behaviour, factored
    out of `arena.py`: the robot at the start pose (= the fetch's home,
    (0, 0) in the map frame), odometry zeroed, every subsystem told. The
    transition's reason says where the robot was put back from.
  - **A session's first fetch is unchanged**, so a first fetch from a
    kidnapped pose still starts there. No new state field and no state-hash
    change. M2's 100 committed determinism sessions each start one fetch;
    25 replayed under Pyodide-in-Node with this `coco_lab` give **0
    mismatched** against M2's committed hashes.
  - **A latent bug fixed, found by the reset:** `loc_arena.on_reset`
    restarted its filters at the *old belief*, not the start pose its
    docstring promised. So after any `reset` input (M2's too) the robot was
    home but believed it was still where it had stalled, and the next fetch
    failed in about 300 ticks with "moved less than 0.1 m in 10 s
    (blocked?)" (`fetch_sequence_reset_only.json`). Now it restarts at the
    robot's pose. The map, which anchors at the belief, follows.
  - **Tests:** 7 new in `test_mission_arena.py` and `test_loc_arena.py`:
    - a fetch after another starts home
    - a restart mid-fetch also starts home
    - the first fetch starts where the robot stands
    - a reset input then a start does not reset twice
    - a two-fetch session is deterministic
    - a reset after a kidnap forgets the old belief (MCL and EKF)
    - **the seek recording's stall no longer poisons the next fetch**:
      seed 1, red stalls at (1.70, 5.71), green then completes from home
  - **Re-recorded honestly:** the 5-minute seek recording, 3 times in the
    browser, GPU, balanced on AC, each `seek_check.mjs` run.

    | Recording | red | green | blue | yellow |
    |---|---|---|---|---|
    | 1 | done | failed | done | running |
    | 2 | done | done | running | — |
    | 3 | done | failed | done | running |

    Before the localisation fix, with reset only: green failed 3 / 3 and
    blue 2 / 3 (`seek_before_fix/`). Seek stays ≤ 35.1 ms.
  - **Still DWA's weakness, not hidden:** green fails from home in 2 of 3
    recordings, as M2.6 measured (MCL + DWA 4 / 8).
  - **M2's "Python Arena, seed 1" claim, now reproduced and committed**
    (`fetch_sequence.py`): the first red stalls near (1.70, 5.71). The
    browser recordings' first red completes. That difference between the
    browser recording and the Python run is **not attributed** (the
    browser's inputs arrive through the page; the Python run applies them
    at tick 0).
  - **Evidence:** `v2/data/m3/m30/`.
  - **Suites at the end of M3.0** (the working tree at `9b67f13` plus
    these changes; run on battery, which only measurements are barred
    from):
    - packages **3,439 / 0 / 0** (`coco_lab` 742: +7)
    - vitest **343 / 0 / 0**
    - build tools **134 / 0 / 0** (+7, `test_v1_site.py`)
  - **Next:** M3.1, the ROS-to-event adapter.

- **M3.1, the ROS-to-event adapter (2026-10-10).** `coco_lab_ros/coco_lab_ros/adapter.py`.
  - **What it does:** reads a rosbag2 recording and writes it as a coco run
    file (MCAP, protobuf, `coco_schemas` families). The families are truth
    (`/model/coco/odometry` only), `sensor.scan`, `estimate`, `robot`,
    `plan.path`, `control.local` (local plan, MPPI optimal trajectory,
    `cmd_vel_nav`), `mission.fsm`, `metrics`, annotations and actors.
  - **Pure conversion:** a test refuses any import beyond the standard
    library, rosbag2, rclpy's deserialiser, yaml and `coco_schemas`.
    Re-expressions only:
    - clock: header stamp, else log time mapped through the odometry's
      stamps
    - frames: `world_to_map`, and `odom` to `map` by the recorded `/tf`
    - detail: `summary` keeps recorded messages at lower rates, never
      interpolated
    - windows: by sim time, and by log time for Lab 4's outliving recorder
  - **The mapping table:** [`v2/ADAPTER.md`](ADAPTER.md).
  - **A run file writer in Python,** `coco_schemas/mcap_write.py`
    (uncompressed), round-tripping through `mcap_read`.
    `lab_web/src/schemas/mcap.ts` gains `readRawStream` (reads it, no index
    needed) and `repackRun` (zstd chunks plus index, the same messages byte
    for byte).
  - **Tests:**
    - `test_adapter.py`, 19 tests on 4 fixture bags (1.3 MB, cut byte for
      byte from Lab 5, Lab 4, Lab 2 and an rl replay by
      `fixtures/make_case_bags.py`; `FIXTURES.json` carries the source
      sha256s). Truth, scans beam for beam, AMCL with covariance, plans,
      the local plan in `map`, commands, actors, strings, metrics, the
      citation, reproducibility, thinning, both windows, Lab 4's wall clock
      to sim time, odom-frame estimates, and a refusal without
      `world_to_map`.
    - `test_mcap_write.py`, 5 tests.
    - `lab_web/test/casefile_adapter.test.ts`, 4 tests: TypeScript decodes
      the Python-written golden conversion (pinned byte for byte in
      Python) and repacks it losslessly.
  - **Dependencies declared** in `coco_lab_ros/package.xml`:
    `coco_schemas`, `sensor_msgs`, `tf2_msgs`, `rosidl_runtime_py`.
  - **Risk:** CI's colcon job tests 10 packages, not `coco_lab_ros`, so the
    adapter's Python tests run locally only. CI's vitest covers the golden
    file.
  - **The guard held, and still does.** The full suite failed
    `test_guards.py::test_no_forbidden_topic_is_named_outside_safety`: the
    adapter named the recorded command topics (`/cmd_vel_nav`, the wheel
    topic, teleop) to READ them. Rather than loosen platform rule 3's guard,
    `safety.py` now names them once (`RECORDED_COMMANDS`, checked to be a
    subset of `FORBIDDEN_TOPICS`), and the adapter imports them from there.
    A new guard test checks the adapter creates no node and no publisher.
  - **Suites at the end of M3.1** (on battery): packages **3,465 / 0 / 0**
    (`coco_lab_ros` 142: +21; `coco_schemas` 223: +5), vitest
    **347 / 0 / 0** (+4), build tools **134 / 0 / 0**. `coco_lab_ros` was
    re-run alone after the guard fix; nothing else changed.
  - **Next:** M3.2, measure Case File sizes and record ADR 0005.

- **M3.2, Case File storage: ADR 0005 (2026-10-10).**
  - **Measured first:** one recording of each kind at `summary` detail,
    repacked with zstd as the site serves them.

    | Kind | Served size |
    |---|---|
    | Lab 1C | 74 KB |
    | Lab 5 | 189–337 KB |
    | Lab 4 | 345 KB (cut at its first terminal state) |
    | robot_localization replay | 581 KB |
    | Lab 2 kidnap | 1.00 MB |
    | Lab 3 tour | 1.89 MB |

    Counting each kind at its largest gives about 52 MB in total, and about
    2 MB at most per Case File, against the budgets of about 20 MB and
    about 150 MB. **It fits, so no stop.**
  - **Decision:** commit zstd, indexed Case Files to `lab_web/casefiles/`
    with an `index.json`, copied into the Pages artifact and lazy-loaded
    when opened.
  - **Checks:** each manifest cites every source-bag file by sha256, and a
    CI test enforces the budget.
  - **The B.5 checksum cross-check uses each lab's own definition.** Lab 4's
    committed `bag_sha256` is a directory hash (`p05_evidence._sha_dir`), so
    `bag_0.mcap` alone (`538b4101…`) differs from the manifest's
    `a2945562…`, while the directory hash equals it. Lab 5's is
    `bag_0.mcap` (`673d7f05…`, equal). Both definitions are documented in
    the ADR.
  - **Evidence:** `v2/data/m3/m32/casefile_sizes.json`.
  - **No code changed;** suites as at M3.1.
  - **Next:** M3.3, convert and publish the Case Files.

- **M3.3, the Case Files (2026-10-10).** [`v2/CASEFILES.md`](CASEFILES.md).
  - **100 recordings** converted by the adapter at `summary` detail and
    packed with zstd into `lab_web/casefiles/`: **41,438,100 B**, the
    largest 2.78 MB.

    | Group | Case Files |
    |---|---|
    | Lab 1 runs | 3 |
    | Lab 2 kidnaps | 20 + 3 void |
    | robot_localization tour | 1 |
    | Lab 3 tours | 2 |
    | Lab 4 | 16 + the void |
    | Lab 5 | 54 |

    Plus the group-only views `astar-myth` and `run15` (the nine
    `mislocalised_*` runs).
  - **Every cited checksum checked** by its lab's own definition (73 / 73):
    Lab 1 `dir_sha256`, Lab 4 `_sha_dir`, Lab 5 `bag_0.mcap`. Each
    manifest also cites every source file by sha256.
  - **The evidence check is extended to Case Files** (`casefiles.py`, run
    by `build_catalog.py`, so CI):
    - every explanation sentence carries a learner label and evidence that
      resolves
    - every unresolved question stays UNRESOLVED
    - every RESULTS link resolves
    - the inventory equals what the committed data names
    - the ADR 0005 budget holds

    Per-run facts are generated from the committed data and cite it.
  - **Viewer:** `replay_case.ts`; `?view=arena&casefile=<id>` loads the
    whole recording (every tick a seek away) on the Nav2 map, written once
    as `generated/casefiles/world.grid.bin`. Its lens is chosen by what the
    file holds.
  - **Page:** `?view=casefiles`: the recording (STACK) beside the Arena model
    (MODEL) on the same scenario, with `cfg=` / `goal=` / `kidnap=` taken
    from the recording, plus gap chips, facts and the citation.
  - **A defect found and fixed:** the Localise lens looked for the model's
    estimator names only, so a Case File's AMCL / robot_localization /
    wheel-odometry estimates were never drawn. Each redraw also walked back
    up to 4,000 ticks: **seek 574 ms** on the robot_localization tour.
    `FamilyStore` now indexes estimates by estimator (`latestWhere`,
    `beforeWhere`, tested against the old walk at every tick), and the lens
    draws the recorded estimators labelled as the stack's. The same seek is
    now **31.8 ms**.
  - **Measured** (GPU, balanced on AC, unthrottled; the emulated-4G
    budgets are measured in M3.9):
    - all 100 Case Files open as STACK recordings: first frame median
      72 ms, max 279 ms; seek max 45 ms over 10 seeks each; 0 console
      errors
    - 9 / 9 pages, and 4 / 4 at phone width (390 px, no horizontal scroll)
    - the model side takes, 4 / 4: Lab 5 the matching controller on the
      scenario's path; Lab 4 the fetch starts; Lab 2 the robot is kidnapped
      to the recorded target; Lab 1 the recorded goal is planned
    - `console_check` (now with the Case Files): 0 errors on every page
    - 22 / 22 URL forms and 6 / 6 `/v1/` views
  - **Also:** `missions.py` exits 1 on an evidence problem (M2 review,
    risk 6).
  - **Evidence:** `v2/data/m3/m33/`.
  - **Suites at the end of M3.3** (balanced, AC): packages
    **3,466 / 0 / 0** (`coco_lab_ros` 143: +1, the multi-bag test), vitest
    **358 / 0 / 0** (+11), build tools **146 / 0 / 0** (+12).
  - **Next:** M3.4, mission 7.

- **M3.4, mission 7: "Why did the robot fail?" (2026-10-10).**
  `lab_web/missions/07-why-did-it-fail.yaml`. Its beats, MODEL and STACK
  separated:
  - run 15, quoted from RESULTS; it was never recorded;
  - its nine Lab 5 reproductions, opened as Case Files;
  - the Arena model told the same wrong pose (SIMPLIFIED MODEL, 15 / 15
    vs the stack's 9 / 9);
  - Lab 4's B2 return-leg abort.

  **Scrub targets are derived, not typed:**
  - `src/arena/moments.ts` finds *divergence* (belief more than 1.0 m from
    truth) and *refusal* (the first recorded give-up) in the Case File;
  - `tools/casefile_moments.mjs` writes `v2/data/m3/m34/moments.json`;
  - `test/casefile_moments.test.ts` re-derives every entry (17 tests);
  - `missions.py` refuses a beat whose tick is not its moment's, or a
    Case File that does not exist (7 new tests; it runs in CI through
    `build_catalog.py`).

  **What the recordings hold:**
  - The mislocalised Case Files now start 3 s before the recorded
    `/initialpose` that told AMCL the wrong pose. The divergence is at
    ticks 30–31 (3.40 m) and the refusal at ticks 122–130 (FollowPath 103).
    The nine were rebuilt with their checksums re-checked; the total is now
    41,486,529 B.
  - **B2 recorded no belief** (its bag has no `/amcl_pose` and no plans).
    Its Case File shows only the refusal, at tick 3093 (ABORT
    RETURN_FAILED). The mission says so; the 4.8 m is quoted from Lab 4's
    analysis.

  **Measured** (GPU, balanced on AC):
  - all 4 Case File beats opened from Learn, each paused on its exact tick,
    STACK, with the way back, 0 errors (`browser/mission_casefile_check.json`
    plus screenshots);
  - the nine rebuilt Case Files: first frame at most 49 ms, seek at most
    34 ms.

  **Evidence:** `v2/data/m3/m34/`.

  **Suites** (balanced, AC):
  - packages **3,466 / 0 / 0**
  - vitest **375 / 0 / 0** (+17)
  - build tools **154 / 0 / 0** (+8). The one failure on the first run was
    the new harness writing its conditions outside the JSON call, which the
    perf-conditions guard refuses. Fixed and re-run.

  **Next:** M3.5, Play.

- **M3.5, Play: five challenges (2026-10-11).** `?view=play`;
  [`v2/CHALLENGES.md`](CHALLENGES.md) (generated).
  - **One scorer:** `coco_lab/coco_lab/play.py` scores every challenge. The
    page runs it in the Arena worker (a new `play` pack); `coco verify` runs
    the same code in Node (M3.6). A score is a pure function of the level
    and the input log: no random draw, no wall time. Computation is counted
    in expansions. The page shows each score broken down into named metrics.
  - **Levels:** 16, from `lab_web/play/levels.src.yaml`.
    `tools/make_play_levels.py` computes every star threshold by running the
    reference algorithms on the level:
    - A*, weighted A* and greedy (Beat the planner)
    - the least-g and least-h predictors (Next node)
    - the optimal order, nearest-first and most-likely-first (Search the bays)
    - two reference drives, simulated (Map the arena)
    - tolerance bands around `moments.ts`'s answer (the detective, the one
      challenge whose reference is a rule with an exact answer)

    A level is refused unless its references separate the stars.
  - **Luck:**
    - **Next node:** a guess counts if it ties with A*'s choice on (f, h),
      because insertion order is invisible to the learner.
    - **Search the bays:** scored on expected cost under the prior, never on
      the sampled outcome.
    - **Map the arena:** the noise is fixed by the level's seed, and a drive
      is re-simulated from its input log, never read off the live Arena. Its
      only config lines are the level's, before any driving; no kidnap or
      reset.
  - **Personal bests and links:**
    - **Bests:** `localStorage`, every access in try/catch. Tested with
      storage that throws.
    - **Links:** carry the level hash, the input log and the result hash,
      and say whether a re-score reproduced exactly.
  - **Deviation:** two privacy guards refused ANY browser storage:
    `check_dist.mjs` (a v1 Phase 1D-6 build check) and `test/site.test.ts`'s
    source scan. The M3 prompt requires local personal bests, so both now
    allow exactly one exception:
    - the build check: one `localStorage.setItem`, in the chunk holding
      Play's key prefix;
    - the source scan: `window.localStorage` in `src/play/best.ts` only,
      and a new test requires every use to be inside `try`.

    Cookies, sessionStorage, IndexedDB and analytics are still refused
    everywhere.
  - **A defect found by the browser check:** the map panel's meter never
    updated. Its interval depended on a getter recreated every Arena render
    (10 Hz), so it was torn down before firing. The getters are now read
    through refs.
  - **Measured** (Chromium on the GPU, balanced on AC):
    - `tools/perf/play_check.mjs`: **15 / 15**. Every level of the
      three page challenges, and every detective level, played by clicks with
      its reference answer, scored 3 stars.
    - A live 25 m map drive scored valid (1 star, F1 0.3528) and was
      re-simulated in **4.3 s**.
    - Every result's link, opened in a fresh context, said "Reproduced
      exactly" (the same result hash), in 3.9–8.4 s.
    - Scorer boot (Pyodide + coco_lab + the play pack): 3.8–4.2 s.
    - Each page score: at most 34 ms.
  - **Tests:** `coco_lab/test/test_play.py` 31; `lab_web/tools/test_play_levels.py`
    11 (re-derives every reference and re-simulates every reference drive);
    `test/play.test.ts` 11.
  - **Parked in IDEAS:** the pose-graph mapping oddity (40 m tour F1 0.316
    against a 20 m out-and-back's 0.580), and the four later challenges.
  - **Evidence:** `v2/data/m3/m35/`.
  - **Suites** (balanced, AC):
    - packages **3,497 / 0 / 0** (`coco_lab` 773: +31)
    - vitest **391 / 0 / 0** (+16)
    - build tools **166 / 0 / 0** (+12)

    The first run failed `coco_lab`'s flake8/pep257 on `play.py` and its
    test, and the source privacy scan above; both were fixed and re-run.
  - **Next:** M3.6, `coco verify` over 100 submissions in three browsers.

- **M3.6, `coco verify` (2026-10-11).** `lab_web/tools/coco.mjs verify
  <link>... | --file FILE` (`npx coco verify` from `lab_web`). It re-scores a
  Play submission under Pyodide in Node with the same `coco_lab.play` the page
  runs. No server, no accounts, no leaderboard.
  - **100 submissions,** 20 per challenge, from a fixed seed
    (`tools/make_play_submissions.py`): reference answers, perturbed, random,
    and rule-breaking ones (scored `valid: false`, which must reproduce too).
    93 of 100 were valid.
  - **Measured** (balanced, AC):
    - Chromium's page scored all 100 (`tools/perf/play_verify.mjs score`)
    - `coco verify` re-scored every link: **100 of 100 result
      hashes equal the browser's**
    - every link, opened fresh, said "Reproduced exactly" in **Chromium
      100 of 100 (156.0.8078.4, 365 s), Firefox 100 of 100 (157.0, 430 s), WebKit 100 of 100 (27.2, 370 s)**, with
      0 console errors
  - **Two defects found and fixed while measuring:**
    - **Level hashes changed through JavaScript.** The page sends the levels
      through JavaScript, where `2.0` becomes `2`, so the page's level hash
      differed from Node's for every level with an integral float: 80 of 100
      submissions were refused as "a different version of the level". Only
      Next node, which has none, passed. `play.canonical` now writes integral
      floats as ints (tested both ways). Hashes from before the fix no
      longer apply; no link had been published.
    - **CPython and Pyodide disagree in the last digits of map metrics.**
      Native CPython reproduces 94 of 100 result hashes
      (14 of 20 map drives). The
      map drives agree on F1 and on the scored tick, but differ by up to
      1.3e-8 m in ATE (*M3 review correction: and by up to 1.55e-7 m on the
      reference drives that set the thresholds*). The star thresholds are computed in CPython, so ATE
      is now compared within 1 µm (`MAP_ATE_EPS`).
      `tools/play_reference_check.mjs` replays every level's reference
      answer under Pyodide: **18 of 18 earn
      exactly their stars**.
  - **CI** (`lab.yml`): `coco verify` over the 100 committed links, and the
    reference check.
  - **Measured on a build that already holds the M3.7 header:** the scoring
    code is the same as the commit's.
  - **Suites:** one run covered M3.6 and M3.7 together, on the M3.7 tree:
    - packages **3,498 / 0 / 0** (`coco_lab` 774: +1, the JavaScript round-trip test)
    - vitest **396 / 0 / 0**
    - build tools **168 / 0 / 0**
  - **Evidence:** `v2/data/m3/m36/`.
  - **Next:** M3.7, one app, four modes.

- **M3.7, one app, four modes (2026-10-11).** `src/ui/ModeNav.tsx`: every
  mode has the same header, **Learn · Play · Sandbox · Case Files**, with the
  current mode marked and the evidence badge (`EvidenceBadge`, README §3's
  classes, with what each one means on hover).
  - **Live Stack (simulated)** and the frozen v1 labs stay linked from the
    header, and neither is a mode.
  - **Sandbox** is the free Arena; a Case File opened in the Arena counts as
    Case Files.
  - **Learn's badge** follows the beat on screen: STACK on a stack beat or a
    recording, MODEL otherwise. Before this, Learn had no badge at all.
  - **Play's grid** got cell lines, and the Play page the same 16 px gutter as
    the other modes.
  - **Measured** (Chromium on the GPU, balanced on AC):
    - `tools/perf/modes_check.mjs`: **22 / 22**. Eleven pages
      across the four modes, at 1280 px and at 390 px (a Pixel 7): the four
      modes in order, the right one current, the right badge visible inside
      the viewport, Live linked and not a mode, no horizontal scroll, 0
      console errors. Phone screenshots are in `v2/data/m3/m37/phone/`.
    - `console_check`: **0 console and 0 page errors on all 21 views**,
      the Play pages included.
    - 22 / 22 URL forms and 6 / 6 `/v1/` views.
    - `play_check` again on this build: 15 / 15.
  - **A regression found by M3.8's demo frames, fixed:** the Case Files
    comparison's two panes each drew the whole mode header again. A pane
    now opens with `embed=1` and shows only its badge. `modes_check` asserts
    it: one header on the page, panes STACK and MODEL with none, **23 / 23**
    with this check.
  - **A local-only gap, not a site defect:** my build helper did not
    re-fetch `/v1/` after `vite build` emptied `dist` (CI does), so a first
    console check saw a 404 on the archive. Fetched, and the helper fixed.
  - **Suites:** the run is in M3.6's entry (one run over both).
  - **Evidence:** `v2/data/m3/m37/`.
  - **Next:** M3.8, drafts.

- **M3.8, launch drafts (2026-10-11). Drafts only: nothing is published.**
  - [`releases/v2.0.md`](releases/v2.0.md): release notes, marked DRAFT.
    Every number cites the `RESULTS.md` section it is copied from. The two
    Gautham rows and M3.9's budgets are left blank. Releases, tags and
    their texts stay Gautham's.
  - `lab_web/tools/demo_record.mjs`: a Playwright recording, one
    continuous 1280 × 720 WebM:
    - the Arena's Plan lens at Inspect: two goals, the search spreading,
      the expansion-order heatmap;
    - mission 7's reveal beat, then its Case File at the divergence;
    - Run 15's reproduction beside the model.

    Recorded once to check it, **68.2 s**: kept at
    `~/coco_lab_m3_ws/demo/coco_lab_demo.webm` (7.8 MB), not committed.
    Four extracted frames were looked at, and they found the M3.7
    comparison-pane regression (fixed).
  - [`v2/USABILITY_TEST_M3.md`](USABILITY_TEST_M3.md): the script and
    the results table for five people, one challenge, one Case File and
    mission 7 explained, unaided. Gautham's to run.
  - [`v2/PHONE_MEASURE.md`](PHONE_MEASURE.md): an M3 section covering
    Case File load and seek, Play's scorer and tapping, and the four modes
    at phone width. The pass row stays the 10 s cold start.
  - **Next:** M3.9, measure the B.3 budgets and open the PR.

- **M3.9, measure and decide (2026-10-11).** [`v2/M3_RESULTS.md`](M3_RESULTS.md).
  - **Met:** Evidence, Adapter, Reproducibility, Hygiene.
  - **Case File loading on emulated 4G:** seek met (max 43.3 ms) and storage
    met. **First frame ≤ 2 s met for 97 of 100, missed for 3**, the long
    tours: 2,362, 2,371 and 3,244 ms. It is transfer-bound. The lossless
    fix, loading scans after the first frame, changes ADR 0005's format:
    **a question for Gautham** (`IDEAS.md`).
  - **Regressions partly re-measured:** the laptop lost AC at 12:45 during
    the run. 8 fps runs on AC: 58–61 fps on the M2 scene. 16 / 16 replays;
    22 / 22 forms. **M1 stress, latency, seek and cold start are still to
    be re-measured on AC:** `~/coco_lab_m3_ws/bin/m39_remeasure.sh`, then
    append the results.
  - **CI:** green on `27e1b8a` (run 38121419092), with `coco verify`
    100 / 100 and 18 / 18 references on GitHub's runner.
  - **Next:** a pull request into `main`, not merged.

- **M3 review and D6 (2026-10-11, `[M3-fix]` commits).** An independent
  session reviewed PR #22 from a fresh clone at `7052aa8`:
  [`v2/reviews/M3_REVIEW.md`](reviews/M3_REVIEW.md), evidence
  `v2/data/m3/review/`. **Recommendation: MERGE AFTER FIXES, every fix
  done.**
  - **Verified:** the diff (0 deleted), RESULTS.md append-only, suites
    3,498 / 396 / 168, CI, 100 Case Files and **73 / 73** cited checksums
    recomputed, the CI evidence check, mission 7's derived ticks, 7 / 7
    thresholds recomputed independently, luck-free scoring, 25 links ×
    3 browsers + `coco verify`, the storage guard, 22 / 22 old URLs + `/v1/`,
    the badge in every mode.
  - **Corrected:** CPython–Pyodide ATE differs by up to 1.55e-7 m on the
    reference drives (not 1.3e-8 m); the detective's stars are stated
    bands; mission 4 now shows the pose graph's long-tour result as
    UNRESOLVED; a test for every float that reaches a hash.
  - **D6 (owner's decision):** Case Files load their first frame before
    their scans. Two lossless layouts measured; **ordered** chosen (ADR 0005
    amended). **First frame on emulated 4G: 100 / 100 within 2 s**, worst
    1,828 ms (was 3,244 ms).
  - **Re-measured on AC (n ≥ 10):** M1 stress 60–61 fps; goal after a
    planner change median 48.9 ms, max 67.7; seek max 35.1 ms; 4G cold
    start 3,140 ms to computation, 7,997 ms to the live model. Every M2
    budget met.
  - **Next:** the quiet merge of PR #22 (A.6), then M4.

## M4 checkpoint log

- **M4.0 setup (2026-10-11).** Branch `v2/m4-3d-arena` from `main` =
  `bf7443f` (M3's quiet merge), worktree `.claude/worktrees/v2-m4-3d-arena`,
  overlay `~/coco_lab_m4_ws` (helpers in its `bin/`, ROS domain 89).
  - `README.md` = the owner's revision 2, byte for byte (`cmp`), sha256
    `cf53bb8c…48c8799`; plan-change log entries for it, D1–D6 and this
    prompt's one-off permissions.
  - M3 closed in "Position" (merge `bf7443f`); pending Gautham: the phone
    baseline now, M4's phone rows, the consolidated usability test.
  - `docs/ROADMAP.md`, `PROJECT_STATE.md`, `docs/v2/DEPRECATIONS.md`
    renumbered (cloud batch M5, sessions M6, hardware M7); two new
    DEPRECATIONS rows (the robot sprite; the 2.5D view repurposed).
    `CLAUDE.md`: invariants 9–11, integrity rules 7–8, agent rules 6–7.
    `docs/IDEAS.md`: gamepad, a second world, perception on pixels, the
    four later challenges. Part B saved as `docs/v2/M4_PROMPT.md`.
  - The M3 exit: `docs/v2/data/m3/exit/public_after_merge.json`; the
    review's "After the fixes" section; `PHONE_MEASURE.md` and
    `PHONE_BASELINE.md` corrected for the live site.
  - **Baseline suites** (measured, `bf7443f`, AC, balanced, Node 24.21.0,
    Python 3.12.3, NVIDIA 580.178.04): packages **3,498 / 0 / 0**, build
    tools **169 / 0 / 0**, vitest **403 / 0 / 0** (38 files)
    (`docs/v2/data/m4/m40/suites_baseline.txt`).
  - **Deviation:** the canonical checkout `~/coco_labs_ws/src/coco-labs`
    still has `main` at `d9ae365`; this session is isolated to its worktrees
    and cannot fast-forward it. Gautham: `git -C ~/coco_labs_ws/src/coco-labs pull --ff-only`.
  - Screenshots awaiting review: none (no visual change).
  - **Next:** M4.1, the feasibility gate.
- **M4.1 feasibility gate (2026-10-11).** `b1fc5fe` + this checkpoint's evidence commit.
  - **Sources and the recorded world.** Robot: `gazebo_models/urdf/coco_robo2.xacro`
    + `gazebo_models/meshes/*.stl` (read-only). World: Labs 1, 4 and 5 ran
    `full_world_robo.launch.py traverse:=true` on the default
    `gazebo_models/worlds/coco_navigation.world`, sha256 `cbe9415a…` = the world
    Lab 1C's run metadata records; the ramps and platforms are spawned by the
    launch file (4 bays: up-wedge `ramp_wedge_18.stl`, platform, down-wedge),
    not in the SDF. Lab 5's scenarios are the same world plus actors, not other
    SDF worlds (`coco_lab_ros/config/lab5_scenarios.json`); variants for M4.7:
    the actors, and episode targets.
  - **First conversion** (`lab_web/tools/assets/`, Python + numpy; rough by
    design, M4.2 replaces the decimation): `arena.glb` 60,220 B, 964 triangles,
    82 footprints; `robot_high.glb` 856,968 B, 18,680 triangles; `robot_low.glb`
    189,372 B, 3,908 triangles; joints kept (4 wheels, 2 arm joints, 2 fingers).
    World Spec v1 agrees with the converted SDF exactly (70 / 70 boxes; ramps).
  - **3D in the page** (`render/scene3d.ts`): follow (sprung, look-ahead),
    orbit and robot-eye cameras, the Plan lens on the floor, floor picking.
    Opt-in `?camera=follow|orbit|robot_eye`; the default flips in M4.5 (D1).
  - **Measured** (laptop and **emulated**, all on AC; `docs/RESULTS.md` "M4.1",
    `v2/data/m4/m41/`): 60 fps (the display cap) in every run — RTX 4050 (all
    cameras, the fetch mission with every layer), Intel integrated GPU,
    emulated phone at 4× and 6× CPU; p95 frame 17.0–19.5 ms. Emulated 4G:
    first computation 3.2 s, 3D world 5.1 s, live model 8.9 s.
  - **Phone preview (permission 4):** `lab_web/tools/preview_phone.sh`
    (Tailscale Funnel, static build, `/coco-labs/` only, off after 2 h).
    Started 17:48 IST, **off at 19:48 IST**:
    `https://coco-live.taile7cb60.ts.net/coco-labs/?view=arena&camera=follow&perf`.
    Re-run `lab_web/tools/preview_phone.sh start` for another 2 h. Guide:
    [`v2/PHONE_GATE_M4.md`](PHONE_GATE_M4.md).
  - **Phone default flag:** `PHONE_DEFAULT_CAMERA = '3d'` (`lab_web/site.config.ts`);
    D1 applies when Gautham records his results.
  - **Screenshots awaiting Gautham's review** (the visual target, first pass):
    `v2/data/m4/screens/reference/follow_toward_ramp.png`, `orbit_wide.png`,
    `robot_eye.png`. Known: flat lighting, everything the SDF's greys (the ramps
    are low-contrast), the LiDAR fan aliases on the floor — M4.4 and M4.6.
  - **Tests at the checkpoint's end** (`b1fc5fe`, AC): packages 3,498 / 0 / 0,
    build tools 175 / 0 / 0 (+6), vitest 403 / 0 / 0 (`v2/data/m4/m41/suites.txt`).
    **Known for M4.2:** CI's tool job has no numpy and fails on any skipped test;
    `test_assets3d.py` needs numpy and skips the robot without ROS's xacro.
    M4.2's pipeline removes both before the PR.
  - **Next:** M4.2, the asset pipeline (ADR 0006), the manifest, size budgets in
    CI, World Spec v2 (ADR 0007 drafted) and the agreement check.
- **M4.2 asset pipeline (2026-10-11).**
  - **Pipeline** ([ADR 0006](adr/0006-asset-pipeline.md)): standard-library
    Python converters (`convert_world.py`, `convert_robot.py` from the committed
    expanded `coco_robo2.urdf`, which records the xacro's sha256) write
    full-resolution sources; `compress.mjs` (meshoptimizer 1.2.0, the one new,
    pinned dev dependency) shares each level's triangle budget by water-filling,
    simplifies, computes 40° crease normals and writes `EXT_meshopt_compression`;
    `build_assets.mjs` writes the manifest and `--check` regenerates byte for
    byte. `@gltf-transform` was tried and removed: it pulled `sharp` and 30
    libvips builds for textures we do not have. No textures, so no KTX2 (the
    ADR says when it would join). The page decodes with three's `MeshoptDecoder`.
  - **Measured:** `arena.glb` 27,640 B (964 triangles), `robot_high.glb` 540,152 B
    (20,000), `robot_low.glb` 143,892 B (4,412). **First scene 567,792 B desktop,
    171,532 B phone** (budget 5 MB); robot 540,152 B (budget 1.5 MB). Manifest:
    `lab_web/public/assets3d/manifest.json`, [`v2/ASSETS.md`](ASSETS.md) — every
    file's sources (sha256), licence (Gautham's own work, Apache-2.0; no
    third-party assets), checksum, size.
  - **World Spec v2** ([ADR 0007](adr/0007-world-spec-elevation.md)):
    `worlds/coco_arena_v2.yaml` = v1 + `elevation` (8 wedges, 4 platforms, derived
    from v1's `ramps`); `worldspec.normalize` reads v1 and v2; v1's files and
    canonical bytes unchanged (its generator's `--check` passes).
  - **In CI:** `lab_web/tools/test_worldspec_sdf.py` — v1's 70 boxes and v2's 12
    primitives against the converted recorded SDF within 1 mm (a 2 mm change to a
    box or a wedge is caught); `test_assets3d.py` (budgets, licences, sources,
    compression, joints; no numpy, no ROS, no skips); `test/assets3d.test.ts`
    (byte-for-byte regeneration). M4.1's CI blockers are gone.
  - **Tests at the checkpoint's end** (AC): packages **3,500 / 0 / 0** (coco_lab
    776: +2 World Spec cases; the first full run caught three over-long lines in
    `worldspec.py`, fixed, and `coco_lab` re-run alone), build tools **181 / 0 / 0**
    (+6), vitest **404 / 0 / 0** (+1) (`v2/data/m4/m42/`).
  - Screenshots awaiting review: none new (the compressed assets render as the
    M4.1 references).
  - **Next:** M4.3, the Arena model: kinematic terrain following on v2, contact
    events, teleop preemption with the command source, the gated grasp, reset
    home, additive schema fields; flat-scene hashes byte-identical.
- **M4.3 Arena model (2026-10-11 → 12).** [`v2/ARENA_MODEL.md`](ARENA_MODEL.md)
  "Terrain, the command source and the grasp".
  - **Terrain** (`coco_lab/terrain.py`; World Spec v2 only): kinematic following —
    height from the surface under the wheel base, pitch and roll from its four
    corners (REP-103); slopes free, rims and a platform's sides walls
    (`worldspec.terrain_map`); a contact stops the robot; the LiDAR meets a ramp
    where it rises above the beam. SIMPLIFIED MODEL: no suspension, forces, slip
    or tip-over (invariant 10).
  - **Command source** STOP > TELEOP > MISSION | PLANNER on every tick (derived,
    not hashed); M1's teleop-preempts-autonomy rule kept exactly (98 of M1's and
    97 of M2.11's 100 committed sessions mix goals and teleop,
    `v2/data/m4/m43/mixed_sessions.json`); the new `autonomy` input hands back.
  - **Gated grasp** (`coco_lab/grasp.py`): the Stack's gate (0.151–0.1565 m ahead,
    10 mm lateral), an approach_server-like approach (CREEP_SPEED 0.03 m/s,
    proportional last step), pick, carry, release; reset puts the targets back.
    Constants pinned to `coco_config` and `approach_server` in
    `coco_lab_ros/test/test_sketch_constants.py`. All four colours drive up their
    ramp under the planner and pick (test).
  - **Additive schema fields:** `coco.robot.state.v1` 9–15 (z, pitch, roll, wheel
    speeds, command source, contact); `coco.truth.pose.v1` 7–9 (z, roll, pitch,
    float32 since M4.7).
  - **Flat scenes byte-identical:** every flat golden-trace and hash test passes
    unedited; CI keeps replaying M1's committed sessions (every tick).
  - **Measured — determinism** ([`v2/data/m4/m43/determinism/`](data/m4/m43/determinism/)):
    100 recorded terrain sessions × 700 ticks, Chromium 156, Firefox 157, WebKit
    27.2 and Pyodide-in-Node: **70,000 ticks per engine, 0 mismatched**. The
    sessions exercise (in CPython): 53 reach a platform, 37 grasps reach carry, 33
    releases, 20 contact sessions, every command source. CI now replays 3 of them
    in all three browsers on every pull request.
  - **Measured — fidelity** (`v2/FIDELITY_v1.md` §4, `v2/data/m4/m43/`): the
    Arena's terrain against Gazebo's ground truth at every recorded pose of Lab
    4's 17 fetches (52,751 rows; 15 climbed onto a platform): height |e| p95 0.0 /
    7.4 / 0.0 mm (flat / slope / platform), max 15.1 mm at a ramp's foot; pitch
    max 1.37°. Not compared: the v2 LiDAR against Gazebo's scans (UNRESOLVED).
  - **In the page:** `?world=v2`; E grasps, Tab hands back; the targets, the
    wheels and the arm in 3D. Screenshots: `v2/data/m4/screens/m43/`.

- **M4.4 3D renderer (2026-10-12).** `lab_web/src/arena/render/` (`quality.ts`,
  `drape.ts`, the overlay pass in `Renderer.ts`).
  - **Quality tiers** (high / medium / low) chosen from measured frame time, with
    settling and hysteresis; below about 24 fps on the low tier the page falls back
    to top-down with a notice; a quality select and `?quality=` override it.
  - **Two passes** (README §5.3): the world tone-mapped (Neutral), lit by a
    `RoomEnvironment` and shadowed (the shadow camera follows the robot); the
    computation layers over it, unlit and exact. Decals are draped over the
    terrain. Walls between the camera and the robot are cut away; "low walls"
    (0.35 m) is a toggle. Picking hits the walkable surface.
  - **Measured** ([`v2/data/m4/m44/quality_check.json`](data/m4/m44/quality_check.json),
    balanced, AC): on the RTX 4050 the page stays on the **high** tier, frame
    interval p50 16.7 ms, p90 16.7 ms over 20 s; on SwiftShader at 20× CPU
    throttling the low tier drew 20 fps and the page **fell back to top-down with
    the notice**; 0 page errors.
  - **Deviations:** no baked ambient occlusion (owed); instance picking uses the
    floor ray, not GPU ids; without WebGL 2 the page shows its panels and a notice
    (a Canvas 2D view is parked in `IDEAS.md`).
  - **For Gautham to look at** ([`v2/data/m4/screens/m44/`](data/m4/screens/m44/)):
    `cutaway_side.png` (the cut walls read as large grey slabs with dark inner
    faces), `low_walls_orbit.png`, `phone_landscape.png`.
- **M4.5 cameras and controls (2026-10-12).** `src/prefs.ts` (integrity rule 7's one
  storage module), `src/arena/controls.ts`, `Hud.tsx`, `Help.tsx`, `motor.ts`.
  - Remappable keys (`KeyboardEvent.code`); latched STOP (R releases; hold R 1 s
    resets home); Shift precision; E grasp; Tab autonomy; C / V cameras; 1–5
    lenses; P, [ ] pause and step; H help. Camera moves of 0.4 s through an
    overhead pose; reduced motion cuts. "MODEL · kinematic" badge in the HUD.
    Tank mode; touch buttons; two-finger orbit and zoom. The plain Arena opens in
    **follow** (D1); mission, play, replay and run pages stay top-down.
  - **Measured** ([`v2/data/m4/m45/`](data/m4/m45/), balanced, AC):
    `controls_check` **9 / 9** checks (default follow, drive and HUD, STOP latches
    with 0 m moved, hold R resets, cameras cycle, transitions' longest frame
    16.8 ms, help and remap, Tab hands back, 0 page errors). Key press to visible
    motion over 100 presses: follow median **44.2 ms** (p95 48.1, max 50.2);
    top-down median **43.2 ms** (p95 46.7, max 59.9). Budget about 50 ms: met.
- **M4.6 lenses in 3D (2026-10-12).** Layers lift onto the terrain; belief as
  columns (1 m = certain); the scan at the LiDAR's height; Watch shows at most two
  computation layers; Inspect opens top-down.
  - **Measured** ([`v2/data/m4/m46/`](data/m4/m46/)): all **15** lens × level
    combinations ran in 3D on World Spec v1 and on v2, Watch ≤ 2 computation
    layers, 0 page errors; the timeline moves the robot in every camera, follow
    follows in a replay, the camera is kept while seeking, step keys work, 0 page
    errors (replay `lab5_crossing_dwb_1`, Case File `lab4_b1_colours_s5_red`).
  - **For Gautham** ([`v2/data/m4/screens/m46/`](data/m4/screens/m46/)), one
    shot per lens and level: the LiDAR fan's sheet and moiré are heavy in 3D
    (`decide_watch.png`).
- **M4.7 Case Files in 3D (2026-10-12).** The adapter carries truth z, roll and
  pitch (float32); all 100 Case Files re-converted from the raw runs (the same
  messages plus the 3D truth columns), packed at zstd level 19: **40,019,390 B**
  for all 100 (`lossless.json` regenerated from the adapter's output; the derived
  `moments.json` re-derived identical, so Play and Learn are unchanged). A
  recording without 3D truth (the 16 older replays) shows the **planar recording**
  chip and is never given an invented height (invariant 11). In 3D the body stands
  at recorded truth; the belief is the footprint. The 3D scene is prepared during
  the download and held aside until the world is set.
  - **Measured** (emulated 4G, RTX, balanced, AC;
    [`v2/data/m4/m47/casefile_check_4g_at_26b6259.json`](data/m4/m47/casefile_check_4g_at_26b6259.json),
    at `26b6259`, before zstd 19): 100 / 100 open, **99 / 100** first frame
    (including 3D) within 2 s, median 828 ms, max 2,007 ms
    (`lab2_rl_fidelity_1_tour`), seek max 38.2 ms, 0 console errors. After zstd
    19 (`a28b587`) that file measured 1,843 / 1,836 / 1,826 ms in three runs; the
    full 100 are re-measured in M4.10.
- **M4.8 missions and the ghost race (2026-10-12).** Every arena beat of the
  mission YAML names a camera (validated). `coco_lab/race.py`: Race the planner's
  ghost — pure pursuit on the A* path, teleop inputs only, three levels
  (warm-up, into-the-room, the-long-way: ghost 7.3 / 17.5 / 23.4 s); stars by time
  against the ghost, contacts and path length (`docs/v2/CHALLENGES.md`); every M3
  level hash unchanged. 18 generated submissions
  ([`v2/data/m4/m48/race_submissions.json`](data/m4/m48/race_submissions.json)).
  - **Measured at the checkpoint** ([`v2/data/m4/m48/checkpoint_run/`](data/m4/m48/checkpoint_run/)):
    `coco verify` (Node, no browser) **18 / 18** matched; reproduced exactly in
    Chromium 156, Firefox 157 and WebKit 27.2, **17 / 18** each — the 18th,
    `the-long-way/slow`, was a 17.9 KB link the server refused (HTTP 431).
    Fixed: links carry their inputs deflated (`z=`); re-measured in M4.10.
- **M4.9 the launch, drafts (2026-10-12).** A light landing (the low-detail robot
  first, the full one on takeover); `tools/demo_record.mjs` rewritten for 3D (the
  recording itself is Gautham's to approve); `v2/USABILITY_TEST_M4.md` written
  (decision D5's five-person test, Gautham's). Release notes
  (`releases/v2.0.md`) updated in M4.10 from `RESULTS.md` only.
- **M4.10 screenshot tests (2026-10-12).** CI's screenshot step failed on two replay
  scenes (2.2 % of pixels): the planar-recording chip moved the canvas to a
  different fraction of a pixel and the photo of the page region shifted by one
  pixel, every drawn pixel unchanged. The harness now reads the canvas's own
  pixels; the baselines were remade from the **public M3 site**, not from the
  code under test, and this build matches them with **0 differing pixels** in all
  five scenes.

- **M4.10 measure and close (2026-10-12 → 13).** [`v2/M4_RESULTS.md`](M4_RESULTS.md);
  `docs/RESULTS.md` "COCO Lab v2 · M4.3" and "COCO Lab v2 · M4"; evidence
  [`v2/data/m4/m410/`](data/m4/m410/) (every harness JSON, the run logs and the three
  runner scripts). Balanced, on AC at the start and end of every kept run.
  - **Every agent-owned criterion met:** RTX high tier, fetch mission: median 61 fps, slowest
    second 60 (3 × 30 s); M2 stress at medium: median 60–61, slowest second 56 / 59 / 60;
    Intel integrated, medium: 61 / 60; key → motion median 45.1 ms (follow), 44.0 ms
    (top-down); camera moves' longest frame 16.8 ms; cold start on emulated 4G: first
    computation ≤ 3,694 ms, 3D world ≤ 3,605 ms, live model ≤ 8,521 ms (n = 5); Case Files
    100 / 100 within 2 s on emulated 4G (max 1,773 ms; the robot's mesh follows its
    placeholder body — **Gautham to judge** whether that is "including 3D geometry"); race
    links 18 / 18 in three browsers and `coco verify`; 30 minutes: 0 context losses, 0
    errors, 0 long tasks (the observer proven to see one); phone widths (emulated) 21 / 21;
    fallback with its notice.
  - **Found and fixed by the measurement:** the Play page ignored every deflated `z=` link
    (`62f6338`); replay pages had lost their runs list (`7e72010`; CI now runs
    `replay_check.mjs`); the screenshot test failed on a one-pixel layout shift (it now reads
    the canvas; baselines from the public M3 site, 0 differing pixels); `test_play_levels`
    had no race input. Also: `?perf` shows "3D world drawn", "3D robot in it" and
    "input → motion" so the phone rows can be read on the phone.
  - **Case Files repacked at zstd level 19:** 40,019,390 B for all 100 (same messages).
  - **Suites at the close** (`23ad3b2` + a docstring fix; balanced, AC, Node 24.21.0,
    Python 3.12.3, NVIDIA 580.178.04): packages **3,523 / 0 / 0** (coco_lab 797, re-run
    alone after its two lint failures — the `play.py` docstring this checkpoint edited —
    were fixed), build tools **192 / 0 / 0**, vitest **436 / 0 / 0** (46 files). M4.0's
    baseline: 3,498 / 169 / 403; every count higher, none removed
    (`v2/data/m4/m410/suites_m4final.out`).
  - **Release notes** (`releases/v2.0.md`) updated for the 3D launch from `RESULTS.md`
    only; `CHALLENGES.md` regenerated (six challenges); the phone guide
    (`v2/PHONE_GATE_M4.md`) describes the build M4 ships.
  - **Screenshots awaiting Gautham's review:** [`v2/data/m4/screens/m410/`](data/m4/screens/m410/)
    (`terrain/`, `reference/`, four phone layouts), with `m43/`, `m44/`, `m46/`. Known: the
    LiDAR fan's moiré in 3D; cut walls as grey slabs; on a portrait phone the 3D view is
    short and the joystick sits below the timeline.
  - **Next (Gautham):** review the PR and the screenshots; the phone gate
    (`v2/PHONE_GATE_M4.md`, preview: `lab_web/tools/preview_phone.sh start`); the
    consolidated usability test (`v2/USABILITY_TEST_M4.md`); then merge and publish v2.0.

## Capabilities (README §2), with evidence class

Classes as README §3 defines them: MODEL, STACK, REMOTE, HARDWARE (none
exist), UNRESOLVED, CONCEPT.

| Capability / result | Class | Caveat | Evidence |
|---|---|---|---|
| Smac and `coco_lab` find the same optimal cost on 36/36 pairs | STACK + MODEL | — | `docs/RESULTS.md` Phase 1C; `docs/data/lab1c/conformance/` |
| Sketch LiDAR against Gazebo: 86.7% of beams within 5 cm | MODEL vs STACK | Turns diverge (no wheel slip) | `docs/labs/LAB2_LOCALISE.md`; `docs/data/lab2/fidelity/` |
| Kidnapping, model: 18/20 with injection vs 0/20 without | MODEL | — | `docs/labs/LAB2_LOCALISE.md` |
| Kidnapping, Stack: 2/10 vs 0/10 (Fisher p = 0.237) | UNRESOLVED | — | `docs/data/lab2/kidnap_ab.json` |
| Loop closure damaged maps on both real SLAM backends | STACK | Cause unattributed | `docs/labs/LAB3_MAP.md` |
| Search: 14/16 complete, 39/39 looks correct | STACK | All 16 replay byte for byte through `coco_lab` | `docs/labs/LAB4_SEARCH.md` |
| Lab 5: 54 runs, 0 void | STACK | DWB 0/5 at the hairpin; nobody swerved head-on | `docs/labs/LAB5_MOVE.md` |
| Run 15 mechanism reproduced 9/9 | STACK | Exact "0 of 819" not reproduced | `docs/labs/LAB5_MOVE.md` |
| D\* Lite less work than A\* in 191/200 teaching worlds | MODEL | 2.9× *more* work on one real costmap | `docs/RESULTS.md` Phase 6 |
| Latched STOP; drive command p50 4.6 ms; STOP 6.2 ms | STACK | Local network | `docs/live/LIVE.md` |
| Phone on mobile data drove the robot; RTT about 282–293 ms; disconnect stop about 0.54 s | REMOTE | Robot simulated | `docs/live/PART_C_REPORT.md` |
| v1 site baseline (cold start, warm edit, frame rate, sizes) — laptop | MODEL | Phone not yet measured | `docs/v2/BASELINE.md` |
| The Arena: identical per-tick hashes in Chromium, Firefox, WebKit and Pyodide-in-Node (100 sessions, 15,000 ticks each) | MODEL | Laptop; not yet on a phone | `docs/v2/data/m1/determinism/` |
| The Arena: 60 fps at 50k points + 20k segments; goal → computation on screen in 40 ms median (warm); first visible computation 0.75–3.3 s cold | MODEL | Laptop, power-saver; phone pending Gautham | `docs/v2/M1_RESULTS.md` |
| Lab 1's three recorded full-stack runs played in the Arena viewer | STACK | Played, not re-measured | `docs/v2/data/m1/replay/` |

**Unresolved, kept labelled** (README §2): DWB's hairpin stall; why no
controller swerved; D\* Lite's extra work on the real costmap; loop-closure
damage; exact Run 15; recovery from confident AMCL divergence; the
collision-monitor residual; untested remote behaviours (phone STOP, second
spectator, mid-mission preemption, remote mission completion, idle and
session caps, the cause of the disconnect, the stale Nav2 "executing"
label).

## Open questions (README §8) and the defaults in force

| ID | Decision | Default until Gautham decides |
|---|---|---|
| G1 | Primary audience | Learners first |
| G2 | Priority against the robot project and job hunt | Not an agent decision; agents respect announced robot batch windows |
| G3 | Canonical robot stack | The robot repo is canonical; `coco-labs` robot packages are frozen, not deleted |
| G4 | Monthly cloud budget | Zero; no cloud resources are created before M5 and an explicit budget |
| G5 | Will a physical robot exist within a year? | Assume no; no "real robot" wording anywhere |
| G6 | License and outside contributions | Unchanged from the current repo |

## Plan-change log

Changes to `README.md` happen only at a milestone boundary, by Gautham,
as a dated entry here (README §0).

| Date | Change | Reason | By |
|---|---|---|---|
| 2026-10-08 | **Live console errors are fixed, not waived.** The quiet Live probe moves from `docs/IDEAS.md` into M0 (fix A.2), so the M0 exit criterion "no console errors in any view" is met before merging. | Independent review 2026-10-08: the criterion was not met and STATUS.md overstated it. | Gautham (M0-close / M1 prompt §0.1) |
| 2026-10-08 | **Gripper wording corrected.** README §2 correction 2 and M0.6 now read "two fingers and a magnet; the magnet does the holding". README sha256 `4b003e50…a2ab6` → `23214733…175935c`. | The robot-stack record (RESULTS "The magnet fires before the fingers close") shows fingers *and* a magnet; "magnet, not two-finger" was wrong. Raised by the review. | Gautham (prompt §0.2) |
| 2026-10-08 | **One-off permission to edit three published release texts** (`live-v1.0`, `lab1-v1.0`, `lab4-v1.0`): wording only, never assets, tags or targets. | Their "real robot" wording describes the Gazebo stack; agents otherwise never edit releases. | Gautham (prompt §0.3) |
| 2026-10-08 | **One-off permission to merge PR #19** once the fixes are pushed, CI is green and the M0-close conditions hold. Merging deploys Pages. | Closes M0 (README §9.9 review done). | Gautham (prompt §0.4) |
| 2026-10-08 | **Canonical checkout from M1 on is `~/coco_labs_ws/src/coco-labs`**, fast-forwarded to the merged `main`. `~/ros2_ws(personal)` and its worktrees are left untouched and no longer used for COCO Lab. | `CLAUDE.md` and the scripts already default to that path; the review flagged the stale clone as a risk of building the wrong tree. | Gautham (prompt §0.5) |
| 2026-10-09 | **Measurement conditions.** The standard is the **balanced** power profile **on AC power**. An agent may `powerprofilesctl set balanced` before measuring and must restore the original profile afterwards. Every harness records the power profile, AC or battery, CPU governor and load average next to its results (`lab_web/tools/perf/conditions.mjs`). Power-saver numbers already measured are **kept** as a worst-case row, never deleted or replaced. "Laptop cold start" = time to **first visible computation** (README's definition; M1 met it). "Live model ready" is reported separately as a secondary metric; in M2 it becomes a budget: **≤ 10 s on emulated 4G for the Plan lens**, because the new lenses need the live model. | M1.10 measured in power-saver without a stated standard; M1.5 recorded no profile, so the two were not comparable. | Gautham (M1-review / M2 prompt §0.1) |
| 2026-10-09 | **WebKit libraries stay private** in `~/coco_lab_m1_ws/webkit_libs` (four `.deb`s unpacked with `dpkg -x`); no sudo, nothing installed system-wide. `lab_web/tools/setup_webkit_libs.sh` re-creates them from pinned versions with sha256 checksums; documented in `docs/v2/CHECKOUTS.md`. | Cross-browser determinism needs WebKit; the host lacks four of its media libraries and agents do not use sudo. | Gautham (prompt §0.2) |
| 2026-10-09 | **One-off permission to merge PR #20** (M1), only under the M1-review conditions (prompt A.5: recommendation MERGE, or MERGE AFTER FIXES with every fix done; the three suites pass; every CI check on PR #20 passes after the last push; 0 console errors in all views of a production build). Merge commit, no squash or rebase, branch kept. Merging deploys Pages and makes the Arena the bare URL's landing page — expected. A build-time switch (`LANDING=arena\|v1`, default `arena`, `lab_web/site.config.ts`) lets the landing page be reverted in one commit if the phone results are bad. | Closes M1's agent-measurable part after an independent review (README §9.9). | Gautham (prompt §0.3) |
| 2026-10-09 | **"Retiring the v1 lab views" (M2) means:** their code is removed from `main` while a **frozen build of v1**, built from the tag `coco-lab-v1-final`, is served at **`/v1/`**. Every old URL (`?view=…`, `?bundle=…`, `?v=…`) keeps working, by redirecting either to `/v1/` or to its v2 equivalent. Removing working public views is otherwise forbidden; this is how M2 retires them without breaking a link. | README §7 M2 exit criterion "the old per-lab views are retired; their release tags remain", reconciled with "never break a public URL". | Gautham (prompt §0.4) |
| 2026-10-09 | **One-off permission for one fix outside the M1 review's allowed list:** `coco_schemas/setup.py` gains `tests_require=['pytest']`, so CI's `build-and-test` actually runs the `coco_schemas` suite (it collected 0 tests and failed on PR #20). Then merge PR #20 under the A.5 conditions. | The review found the schema and compatibility tests had never run in CI (M1's "schema tests in CI" was false); the fix is test discovery only, no behaviour change. | Gautham (answer to the reviewer's question, 2026-10-09) |
| 2026-10-10 | **Learner labels TESTED and UNRESOLVED are kept.** README §3 now lists MEASURED, TESTED (a property or unit test proves it), ASSUMPTION, SIMPLIFIED MODEL, SIMULATION RESULT, REAL ROBOT RESULT, INFERENCE, UNRESOLVED. README copied byte for byte from the owner's file (checked with `cmp`): sha256 `23214733…175935c` → `20376086…911e86`. `CLAUDE.md` follows. | M2.8 added TESTED beside README's labels as a deviation for the owner to rule on (`docs/IDEAS.md`); theorem-like claims fit no other label. | Gautham (M2-review / M3 prompt §0.1) |
| 2026-10-10 | **The frozen v1 site becomes a built artifact, not a per-deploy build.** In M3.0 v1 is built once, its pinned Pyodide self-hosted, and the output committed to an orphan branch `v1-site` (never `main`); the Pages deploy copies `/v1/` from that branch at a pinned commit, verified by checksum. The build-from-source script stays as a weekly CI check that the archive is still reproducible, not part of every deploy. ADR 0003 is updated. | Building `/v1/` on every deploy breaks as the toolchain ages (old Node, a Pyodide CDN version that disappears). | Gautham (M3 prompt §0.2) |
| 2026-10-10 | **One-off permission to merge PR #21** (M2), only under the M2-review conditions (prompt A.5: recommendation MERGE, or MERGE AFTER FIXES with every fix done; the three suites pass; every CI check on PR #21 passes after the last push; 0 console errors in all views and all 22 URL forms). Merge commit (`gh pr merge 21 --merge`), no squash, branch kept. | Closes M2's agent-measurable part after an independent review (README §9.9). | Gautham (M3 prompt §0.3) |
| 2026-10-10 | **Release texts and the v2.0 release remain Gautham's to publish.** Agents prepare drafts only. | — | Gautham (M3 prompt §0.4) |
| 2026-10-10 | **`/v1/` is built from `9f58b83`, not from the tag's commit `3571169`.** `9f58b83` is the M0 merge: the v1 views with M0's public fixes — no "real robot" for the Gazebo stack, "Live Stack (simulated)" (`dbf1f60`), and the quiet Live probe that opens no socket until `/healthz` answers (`40b6dc2`) — and no M1 code. A one-off M2 fix outside the review's allowed list; M3.0's `v1-site` is built from the same commit. The tag `coco-lab-v1-final` is unchanged and remains v1's freeze point. | The M2 review found that the tag's build undoes M0.6 at `/v1/` ("real robot" in `LiveView.tsx` and `SearchLab.tsx`, the tab named plain "Live") and that its Live view opens a socket on load; ADR 0003 had left `v1/?view=live` unchecked. | Gautham (answer to the reviewer's question, 2026-10-10) |
| 2026-10-10 | **Case Files without a source bag are built from what exists** (M3.3). Run 15: the 9 Lab 5 `mislocalised_*` reproduction bags (STACK), with the historical run quoted from `docs/RESULTS.md` and labelled "original not recorded; exact Run 15 UNRESOLVED". The A\* myth: the committed conformance JSON plus the three Lab 1C bags. SLAM: the two tour drive bags plus each backend run's `record.json`. Every manifest cites the checksum of what it actually uses; the robot repo is not searched. | Run 15 was a robot-project traverse_demo run never recorded as a COCO Lab bag; the exhibit and the SLAM backend runs kept no bags (B.5 "a recording is missing"). | Gautham (answer to the reviewer's question, 2026-10-10) |
| 2026-10-11 | **README revision 2: 3D becomes the default experience.** Copied byte for byte from the owner's `~/Downloads/README.md` (checked with `cmp`): sha256 `20376086…911e86` → `cf53bb8c…48c8799`. M4 is now "3D Arena" and the public v2.0 launch; cloud batch moves to M5, interactive sessions M6, hardware M7. New invariants 9–11, integrity rules 7–8, agent rules 6–7. | The owner's revision of the plan at the M3/M4 boundary. | Gautham (M4 prompt §0) |
| 2026-10-11 | **D1:** 3D is the default experience. Top-down is a camera mode and the automatic fallback. If the phone fails the M4 feasibility gate, phones default to top-down and desktops to 3D. | README rev 2 §8. | Gautham |
| 2026-10-11 | **D2:** "M4 · 3D Arena" comes before cloud work. Cloud batch is M5, interactive sessions M6, hardware M7. | README rev 2 §8. | Gautham |
| 2026-10-11 | **D3:** the first world is COCO's Gazebo arena converted from its SDF, with dressing outside the operating area. | README rev 2 §8. | Gautham |
| 2026-10-11 | **D4:** the Arena stays planar kinematics plus kinematic terrain following; no physics engine in the browser. | README rev 2 §8. | Gautham |
| 2026-10-11 | **D5:** M3 merges quietly; the public v2.0 launch waits for M4; the phone baseline is measured now; one consolidated five-person usability test at the end of M4 replaces the M1–M3 usability tests. | README rev 2 §8. | Gautham |
| 2026-10-11 | **D6:** Case File scans load after the first frame (ADR 0005 amended: the ordered layout, chosen by measurement); the narrowed storage guard is accepted and generalised into one preferences module (M4.5). | README rev 2 §8; M3.9's one failed criterion. | Gautham |
| 2026-10-11 | **One-off permissions for the M3-close / M4 session:** implement D6 in the M3 review; merge PR #22 quietly (merge commit, branch kept, no release, tag or announcement) under the A.6 conditions; stop leftover M3-session processes that would skew measurements (listed in the review; never robot-project processes); a temporary phone preview through Tailscale Funnel in M4.1 (static files only, no collision with Live's `/ws` and `/healthz`, turns itself off after 2 hours, recorded here). | Closes M3 and starts M4. | Gautham (M4 prompt §0) |


## M5.0 setup complete — 2026-10-14

- Milestone M5 · Focus and polish; checkpoint M5.0; exit criterion: install revision 3 and establish the baseline before defects.
- Initial checkout clean, no local-only commits; fetched origin; main fast-forwarded `d9ae36539747c25215151ade84587950204ed100` → `6c286b7`; M4 merge is the main head. Branch `v2/m5-focus` created.
- README copied byte for byte from `~/Downloads/README.md`; `cmp` passed; line 1 is `# COCO Lab v2 — Master Plan: Play, Compare, Research`; sha256 `b6289ef9882cb864387fe6d1815fe17beec1cd49931c238748c5ca6f3c6fc663`.
- Gautham's notes found and preserved at `docs/v2/usability/2026-10-pre-m5.md`, but every result field and usability response is blank. Phone: Nothing Phone (1), **recorded by Gautham** in the session; phone result not supplied, pending Gautham. No inferred pass/fail; D1 fallback not applied. Inputs: `docs/v2/M5_DESIGN_INPUTS.md`.
- Baseline: packages **3523 / 0 / 0**, web **436 / 0 / 0** and typecheck passed, tools **192 / 0 / 0**. Evidence `docs/v2/data/m5/setup/BASELINE.md` and its logs. Initial setup failures retained and corrected without product/test changes. Conditions: balanced (original profile, unchanged), AC online, NVIDIA RTX 4050 driver 580.178.04; no simulator or robot batch active.
- Screenshots awaiting review: no new M5 screenshots yet.
- Full operational prompt saved verbatim at `docs/v2/M5_PROMPT.md`. Preliminary M5.1 audit: `docs/v2/data/m5/defects/`; no source fix, hash change or workflow disablement.
- Next: M5.1 defects. The README §7 roadmap places `[Gautham: 3-person test + phone measurement]` before M5, and §2 says those results are due before design work. Completed notes or an explicit waiver remain requested; the Nothing Phone (1) reply provides the model only. No M5 design work may proceed on inferred results or inferred waiver.
- Session report: `docs/v2/data/m5/setup/SESSION_REPORT.md`. No files moved or removed, no ADR, no new parked idea, no M5 screenshots. No enumerated stop condition was hit; the owner prerequisite remains unresolved.

### M5 approved plan-change log

The owner approved E1–E8 by issuing the M5 prompt. Decision wording and rationale follow README §8 and its referenced architecture; M6+ items are recorded only, never implemented in M5.

| Date | Change | Reason | By |
| --- | --- | --- | --- |
| 2026-10-14 | E1: Play, Compare, Research; title and About replace the four-mode navigation. | Three purposes, three modes; focus the existing dashboard surface. | Gautham (M5 prompt) |
| 2026-10-14 | E2: Depot from World Spec v3; browser, Gazebo SDF and Nav2 map; arena retained as Proving Ground (M6). | Author worlds once and retain the reference for existing recordings. | Gautham (M5 prompt) |
| 2026-10-14 | E3: ROS-shaped model, graph panel, Gazebo worlds, ROS ghosts; own-ROS bridge M7; invariant 2 narrowed to control boundary. | Make “ROS 2 at its core” concrete without per-player cloud cost; keep Stack control behind coco.v1. | Gautham (M5 prompt) |
| 2026-10-14 | E4: glass-box MoveIt-style Grasp Assist in the model, explicitly badged (M6). | Show the manipulation decisions honestly within the kinematic model. | Gautham (M5 prompt) |
| 2026-10-14 | E5: public v2.0 after M5 and owner gates; Depot games as v2.1. | Polish and launch what exists before adding worlds and games. | Gautham (M5 prompt) |
| 2026-10-14 | E6: service-worker static asset cache allowed. | Cache app, Pyodide and assets for returning visitors; never personal data. | Gautham (M5 prompt) |
| 2026-10-14 | E7: one cookieless aggregate counter allowed, off until owner configures it. | Aggregate visits without personal data, fingerprinting or per-user tracking. | Gautham (M5 prompt) |
| 2026-10-14 | E8: slim/archive agent files; AGENTS.md canonical; nothing deleted except committed test cache. | Reduce startup overhead while preserving history and engineering rules. | Gautham (M5 prompt) |


## M5 continuation decisions — 2026-10-14

| Date | Change | Reason / scope | By |
| --- | --- | --- | --- |
| 2026-10-14 | Pre-design phone/three-person prerequisite explicitly waived. | No waiting for observations; implement M5.1–M5.11. The blank committed template stays unchanged. | Gautham (continuation prompt) |
| 2026-10-14 | Nothing Phone (1) is the primary phone design target; other phones remain supported. | Landscape Play, safe areas, thumb controls, portrait Compare/Research; hardware facts assumed until measured. | Gautham |
| 2026-10-14 | M5 Phone criterion moves from Gautham to agent. | Measure real USB-debugging phone with CDP when connected; emulated Nothing Phone (1) checks always, labelled emulated and insufficient alone to meet Phone. If absent: pending, connect phone over USB. | Gautham |
| 2026-10-14 | Five-person usability remains Gautham-owned, public-launch gate only. | Does not block implementation or pull request. | Gautham |
| 2026-10-14 | Add 60 fps phone cap (optional 120), tier pixel-ratio cap, installable manifest and haptics. | Ten-minute real-phone heat run determines defaults; unsupported APIs fail silently. Add phone connection question once at M5.4 without waiting. | Gautham |

Current checkpoint: M5.1 defects resumed from c11bf9e. The old prerequisite is waived; no implementation blocker remains. adb is not installed at preflight; real-phone checks pending, connect phone over USB and provide adb access. No simulator/batch active.


## M5.1 defects — 2026-10-14

- Shared browser/CLI/reference limits: `coco_lab/coco_lab/link_limits.json`, 10× valid committed-payload maxima measured by `lab_web/tools/link_inventory.mjs`; encoded 177780 chars, JSON 133330 bytes, 11930 ticks, 1960 inputs, first tick 500, IDs 240 chars. JSON string parsing fixes the preliminary audit's escaped-log artifact. Clear refusal and <50 ms regression checks cover z, s, c/l, replay IDs and run fields, compression bombs and the crafted 10^12 first tick.
- State hash v2 covers mutable nested behaviour; v1 default/layout preserved. ADR `docs/v2/adr/0008-state-hash-v2.md`. V2: 100 sessions ×150 ticks in each of Chromium, Firefox, WebKit and Pyodide-in-Node, 0 differences (`data/m5/defects/determinism-v2/`). Original v1 flat corpus: 100 sessions, 15000 hashes/chain unchanged (`data/m5/defects/v1-flat/check.json`). Golden traces in the package suite unchanged.
- 137 distinct committed Play links verified under their layouts (`data/m5/defects/committed-play-verified-final.json`). Eleven early M3 raw-JSON hashes already differed at c11bf9e, with no M5 change; their documented legacy verification is restored without changing canonical score hashes (`v1-mismatch-baseline.json`, `legacy-play-verified.json`). No v1 stop condition fired.
- Race planner/Grasp/Autonomy locked with explanatory toast; central input filtering admits teleop/STOP only. Unit and browser checks cover desktop and both emulated Nothing Phone (1) orientations. Goal picking: six physical canvas clicks, applied goal cells within one cell in follow/orbit; stale matrices refreshed and a missed floor ray no longer creates a goal at the robot (`data/m5/defects/browser-goal-applied/check.json`).
- Case Files fetch/cache robot_low first; 3D readiness awaits actual mesh. Emulated 4G, shared browser cache, **100/100 <=2 s** with real mesh; maximum **1871.39990234375 ms** from fetch start to rendered mesh frame (`data/m5/defects/casefile-first-frame/first-frame.json`), balanced on AC, driver 580.178.04. Earlier battery browser evidence is retained and not used as a performance-budget result.
- Frozen v1 reproducibility job explicitly disabled, full recipe kept; wheel/catalog/index metadata do not reproduce. Strict pinned archive fetch/deployment untouched. Explanation `data/m5/defects/V1_WORKFLOW.md`; regression in `lab_web/tools/test_m5_workflow.py`.
- Suites: packages **3534 passed / 0 failed / 0 skipped** (`packages-verified.txt`); web typecheck passed, **456 / 0 / 0** (`vitest-final.txt`); tools **193 / 0 / 0** (`tools.txt`). Initial lint failures retained, corrected and re-run. Focused close: 42 web, 14 Python lint/hash tests pass.
- Screenshots awaiting Gautham: `data/m5/screens/defects/race-desktop.png`, `race-nothing-landscape.png`, `race-nothing-portrait.png` (emulated, 4× CPU proxy).
- Phone: local adb provisioned without system changes; no connected device (`data/m5/phone/ADB_CHECK_M51.txt`). Real Phone criterion pending: connect phone over USB. Assumptions and provisional settings in `docs/v2/PHONE_PROFILE.md`. Blank usability template unchanged; pre-design gate waived.
- Files moved: screenshots from defect harness output to `docs/v2/data/m5/screens/defects/`; no deletion. No new ideas. Next: **M5.2 agent overhead**, archives and slim current-state files; retain all history. M5 is not closed.


## M5.2 agent overhead — closed 2026-10-15

- Full CLAUDE archived verbatim, PROJECT_STATE archived with link repair, prior STATUS moved to this history; no claim text lost. AGENTS 178 lines, CLAUDE 3, PROJECT_STATE 8; current STATUS under 200. Before documents total 4867 lines; structural counts, not a measured startup-time claim.
- Five RL root scripts moved with git mv to coco_rl/scripts; root discovery, resume hook and active docs/evaluate references repaired. No training launched. Full move and six cache-untracking paths: data/m5/agent-overhead/MOVES.md. Physical cache retained, ignored by /node_modules/.
- Suites: packages 3534 passed (including coco_rl 251); web 456 passed, typecheck passed; tools 195 passed. Clean logs under data/m5/agent-overhead/. First runner interrupted by a comment edit while executing; all tests passed but shell exit 2, then clean rerun passed. Two late M5.1 harness-format failures corrected; initial evidence retained, full tools rerun green.
- M5.3 baseline: five canvas images zero differences; five replays zero errors; 22 URL forms and six archive views zero errors. Missing local /v1 fixed by copying checksum-verified pinned archive, unchanged. Baseline bundle bytes under data/m5/code-shape/before/bundles.json.
- Conditions: balanced on AC, original profile unchanged; NVIDIA driver 580.178.04. No new performance-budget measurement. ADB empty; real Phone pending USB. No owner row marked done. Prior defect screenshots awaiting owner review; no new look change.
- ADR unchanged (0008); owner changes E1–E8 and continuation log retained. No new plan deviation, idea or stop condition. Next M5.3 scene core, lazy shells and unchanged-behaviour proof. M5 not closed; no PR or release.


## M5.3 code shape — closed 2026-10-15

- ArenaApp split into sceneCore, original ArenaSceneView and three lazy shells. Source-equivalence proof shows original logic/JSX byte-identical; no Python or hash/golden change. Engine isolated in one hashed chunk; fflate excluded to avoid loading engine for 2D Play. Dist check enforces boundaries.
- Suites unchanged: packages 3534, web 456, tools 195 passed; typecheck/build/dist checks pass. Five final zero-difference canvas scenes, five replays, 22 legacy URL forms and six archive views, zero errors. coco verify: all 137 links match in one invocation. Goal/race regression checks pass including both emulated Nothing Phone (1) orientations.
- Loaded app-asset gzip bytes before → after: Arena 346019→346348; Learn 73178→73173; Play 87413→87448; Case Files 75244→75242; Live 80877→80876. Excludes generated Pyodide JavaScript and Python/WASM, not final title-budget measurement. Full report/data: data/m5/code-shape/REPORT.md and final/.
- Balanced on AC, driver 580.178.04; no new performance-budget claim. ADB empty; Phone pending USB. No owner row completed. No look change; prior defect screens await review. No new ADR/idea/deviation/stop. Next M5.4 Night Shift references and licence/colour checks, phone reminder once.


## 2026-10-15 · M5.4 Night Shift complete

Start SHA `007f749`, branch `v2/m5-focus`; checkpoint commit `[M5.4] Establish Night Shift`.
Single TS token source supplies initial CSS and renderer palettes, dark default/light theme,
fonts/type/spacing/radius/elevation/motion. Outfit and Manrope OFL fonts and Lucide ISC icons
are self-hosted; source, package integrity, font files, icon-tree and licence checksums
are in `docs/v2/DESIGN_ASSETS.json`, checked by the build. Existing CAD finishes/lighting
are tuned; custom floor shader emits sRGB, verified against actual pixels in both themes.
No model, geometry, hash or golden trace change. Previous canvas PNG baselines are preserved.

Report: `docs/v2/data/m5/design-system/REPORT.md`; colour method/results in COLOUR_REVIEW.md
and colours-final.json; all references under `docs/v2/data/m5/screens/reference/final/`.
Twelve real-rendered title/Play/Compare captures cover 1440×900, 844×390 and both emulated
Nothing Phone (1) orientations. Zero console errors, one measured GL context per reference.
Both colour-vision simulations and both-theme swatches retained; Gautham's look review pending.

Suites: 3534 packages, 461 web, 195 tools pass; typecheck/build/dist/asset manifests pass.
Five deterministic canvas checks are pixel-identical to the intentional M5.4 baselines;
22 legacy URL forms + six archive views and five replays pass with zero console errors.
Interrupted tools run and stale-local-build archive failure retained; final reruns pass.
Conditions and actual software renderer recorded; no performance budget inferred from
CPU-heavy concurrent suites/system driver build. Balanced/AC, NVIDIA 580.178.04 reported.
Node 24.21.0; Python 3.12.3 pinned workspace venv.

Notes remain blank, prerequisite waived; N1 addressed, N2 phone reference layouts addressed
for M5.4, mode interactions continue M5.5–M5.7. ADB reports no device: real Phone row pending
USB. The one connection question is recorded in STATUS, without waiting. Provisional phone
60 fps/optional120, auto tier and DPR1.5–2 target; real heat run still pending. Five-person
usability remains owner-owned and a launch gate only. No files moved/removed, new ADR,
parked idea or stop condition. No release, merge, cloud work or robot-project edit.
Next: M5.5 actual title/app shell, About, Settings and route migration.


## 2026-10-15 · M5.5 app shell complete

Start 592d1d9; branch v2/m5-focus. Actual title renders CAD then warms one
self-hosted worker; three purpose routes, About, persistent live Settings and
legacy route migration. REPORT: data/m5/app-shell/REPORT.md. Packages 3534,
web 466 (before 461), tools 195 passed; typecheck/build/dist passed. Fifty URL
forms plus six frozen archive views, five zero-difference canvas scenes, five
replays pass. Both hash versions/specs warm/cold initial world and 25 hashes
match; corrupt warm ZIP recovery passes. No model/hash/golden change.
Twenty mode views plus four light Settings captures under screens/app-shell/
revision3 await Gautham. Emulated Nothing Phone (1), not real measurements;
balanced/AC, NVIDIA 580.178.04, software renderer functional checks only.
ADB no device; Phone pending USB. Notes remain blank; N2 app-shell disposition
updated. No files moved/removed, ADR, parked idea, stop condition or deviation.
Next M5.6 Play; launch still gates on real phone and owner usability.


## 2026-10-17 · M5.6 Play complete

Start c5afb3d, branch v2/m5-focus. Full-screen corner HUD, cached known/built
minimap, sprung 5.2 m / 40° collision-aware follow, real half-height cap faces
and edges, filled LiDAR/hits with rays only in Compare Inspect. Five vision
stages read model data without enabling estimators; M5.7 adds richer costmap
layers. Cards retain six existing games plus Free roam; full scorecard metrics,
thresholds, scored route/ghost, existing timeline replay and real first-drive
tutorial. Skip via Settings/Escape and completion remembered. Phones get safe
areas, 128 px dead-zone joystick, thumb arc, fullscreen/landscape requests,
portrait card, optional haptics, 60/optional120 cap, tier DPR caps, original icon
and manifest. Other purposes can rotate after installed Play. Desktop has no
joystick, including in its menu. Submitted-frame FPS replaces raw rAF counting;
known-visible persistent stalls can downgrade the existing quality controller.

Evidence: data/m5/play/REPORT.md and SOURCE.json. Packages 3534 (unchanged),
web 477 (before 466), tools 195 (unchanged) pass; typecheck/build/dist pass.
Fifty URL forms plus six archive views, five recordings and five canvas checks
pass. CLI 166/166 plus latest map delta 1/1 match. Four old PNGs unchanged;
attract's full-screen canvas/vision-off appearance intentionally updated, old
PNGs/JSON preserved at screens/pre-play-hud with hashes. No Python model,
World Spec, MCAP golden or v1 state hash changes. Actual six camera clicks land
within one cell; race forbidden inputs absent in three layouts. Frozen hashes
and logs across vision/walls, actual scan hits, focus, historical replay and
hidden pause pass. Tutorial real drive → goal/search → X and reload pass.

Strict Focus includes every visible control, the world and joystick: desktop7,
compact7, emulated landscape8, portrait1; no scroll. Twenty-four more game/menu
layouts pass and phone targets are >=48 px. Screens/play/README.md indexes the
final desktop/compact and both emulated phone orientations plus scorecards;
Gautham's soft review pending, no feedback yet. N2 disposition updated. Notes
stay blank, prerequisite waived. No owner row marked done.

Node24.21.0, Python3.12.3 pinned venv, reported NVIDIA580.178.04. Initial and
closure captures balanced/AC; some resumed captures balanced on battery.
Functional software-GL/CPU4× emulation is not a performance budget result or
real Adreno measurement. ADB empty Oct17; real Phone pending USB and real heat
run; provisional60fps/auto medium DPR1.5 (high2/low1), optional120. Five-person
usability remains owner-owned and launch-only. Profile unchanged/restoration
not needed. No whole files moved/removed, new ADR, plan decision, parked idea
or stop condition. Minimap source extracted; baseline copies retained. Failed
focus/target, stale local build and daemon-interrupted artifacts retained,
corrected closure checks pass. Next M5.7 Compare; no merge/release/cloud work.


## 2026-10-17 — M5.7 costmap and scissor foundations (checkpoint remains open)

Start SHA 8b426db, branch v2/m5-focus. Added independent MODEL static, current
LiDAR obstacle, Nav2-style inflation and combined layers; additive costmap.layers
schema/transport; optional worker Compare costed graph without changing Arena
state; 1/2/4 scissor rectangles with portrait stacking. Original request/UI still
defaults to two panes. No new visible design, whole-file move/removal, ADR or
owner decision. Historical M2 vectors/golden fixtures unchanged.

Evidence: docs/v2/data/m5/compare/REPORT.md and its linked logs, generated M5
cross-language vectors and recorded Stack comparison JSON. Web 482 passed
(before 477); tools 197 (before 195); typecheck/build/schema generation pass.
Affected-package run: coco_lab 821 passed with three new-file lint failures;
after corrections, all 19 lint/costmap checks pass. coco_schemas 231 passed.
Two integration checks preserve state bytes/hash/chain/graph for v1 and v2.
No startup/FPS claim: balanced on AC, RTX 4050 driver 580.178.04, conditions
recorded. ADB no phone; real Phone row pending USB. Existing M5.4–M5.6
screenshots still await owner review. No pre-design observations or new
feedback. No stop condition, no parked idea. M5.7 not complete.

Next: wire 2/4 controls and costmap hover/bands, existing algorithm families,
difference/timeline/results and evidence-backed tours; run closure checks and
capture desktop/emulated Nothing Phone (1) landscape/portrait. Then M5.8–M5.11.

M5.7 follow-through: worker/client now accept a validated two/four-planner list,
run every pane against the same graph/start/goal, and tag distinct traces.
Legacy two-pane scene callbacks remain compatible. Expanded 2/4 × v1/v2
integration checks: 4 passed, typecheck passed. UI wiring remains next.

## 2026-10-18 · M5.7 Compare complete

Native six global / three control / three localization references; costmap layers,
one-context 2/4 panes, timelines, results, difference patterns and twelve evidence-backed
tours. Play costmap snapshot preserves state/input log. ADR 0009 optimizes exact v2
encoding; reference bytes and pre-change hashes match, v1/goldens unchanged.
All twelve package suites pass; affected coco_lab after cache: 834. Web 486, tools 204,
new harness checks 48. Typecheck/build pass; 50+6 URLs, five pixel-identical canvases,
five replays, eight layouts and desktop/both emulated-phone family windows pass.
Evidence: data/m5/compare/REPORT.md; screenshots: data/m5/screens/compare/README.md.
No real USB phone connected; real Phone pending. Mapping comparison parked for M7.
No files moved/deleted. Next: M5.8 searchable Recordings library, then M5.9–M5.11.

## 2026-10-18 · M5.8 Recordings library complete

100 Case Files + 65 conversions retain separate cards, original investigations and
evidence. Search/four filters/failures and direct viewer links; native phone filter
sheet. Web 488, tools 205, typecheck/build pass. Eleven package suites pass; affected
ROS adapter rerun with canonical generated-schema PYTHONPATH after import failure.
Four layouts: all 165 entries, 60 failure representations, no early recording fetch,
zero console errors. See data/m5/recordings/REPORT.md and screens/recordings/README.md.
No files moved/deleted or owner rows completed. Next: M5.9 cache/counter.

## 2026-10-18 · M5.9 static cache and counter implemented

Static allowlist/content hashes, canonical network-first index and cache-first static
assets; real deploy refresh, cache cleanup, offline title and worker-disabled modes
pass. Zero third-party requests with empty counter setting; no account created.
3569 package tests; web 490 + corrected asset-doc regression 1; tools 207 pass.
Warm-start diagnostic misses 3 s; explicitly NOT MET, with isolated timing/profiling
next in M5.11. Browser asset audit confirms cache hits, no model asset network fetch.
See data/m5/caching/REPORT.md and COUNTER.md. Original PNG app icon exports added
to licence/checksum manifest. No evidence deleted or owner gate completed.
Next: M5.10 launch drafts, then M5.11 measurement/PR.

## 2026-10-18 · M5.10 launch drafts complete

Three-mode release draft, 75-second demo narrative, 80.001-second actual silent
local recording, owner-run usability protocol and landscape phone guide. Demo has
zero console errors, MODEL/STACK labels retained, conditions/renderer recorded;
initial failed take preserved. No release/deploy/announcement/account action.
See data/m5/launch/REPORT.md. Prior functional suites apply to unchanged runtime;
final suites/acceptance checks continue in M5.11. No owner row marked complete.
Next: final verification, measurement, append-only results, push and PR; never merge.


## 2026-10-19 · M5.11 measure and prepare pull request

Implementation commits `50817a3`, `00a42aa`; branch `v2/m5-focus`; session began at `bf3fb3e`. Final [acceptance matrix](M5_RESULTS.md), [closure report](data/m5/close/REPORT.md), [screenshots](data/m5/close/SCREENSHOTS.md).

Visible-computation instrumentation, actual keyboard goals/grid controls, theme AA text and retired-worker cache cleanup fixed. Compare static pixels shared and invalidated on cost batches; retained oracle is byte-identical over seeded grids/costs/themes/states/differences. No model/hash/scientific claim change.

Packages 3569 /12 suites; web 493 /62 files; tools 209; focused conditions 56; typecheck/build/dist/licence checks pass. Four engines each 100×150 v2 ticks match old reference; 15000 v1 hashes unchanged; golden fixtures unchanged; 166+1 links verify. Fifty URL forms +six archive views, five replay and five identical canvas checks pass. Eight final Compare layouts each one context and no errors.

Balanced/AC, original balanced unchanged; NVIDIA 580.178.04 and actual Intel Vulkan/Mesa renderer captured. Compare initial 11.516654854743376 fps failed; final Intel four panes median 60.02508511003504 fps passes. Play nominal 60 on both physical GPUs; 30.162183333333335-minute soak has zero errors/loss/driving long tasks. Phone emulation 600.225 s median 60/minimum 58 fps, 20 touch trials median 82.90000000596046 ms; package background load disclosed, no physical-phone or thermal inference.

Default warm starts <=2694.199951171875 ms; desktop cold title <=2028.2000000029802 ms and model/3D <=9786.999755859375 ms. Emulated phone cold computation slightly misses 10 s; optional terrain warm diagnostics miss 3 s. Title app+worker 271628 gzip bytes passes app-only CI check, but background interpreter adds 268476 (540104 total), so strict all-JavaScript budget remains not met. No waiver invented.

ADB available but no device; real Phone pending USB, provisional settings unchanged. Blank notes retained, N1/N2 addressed, no observations/feedback invented. Five-person owner usability and independent review pending; public launch not ready. Full moves/removals remain in M5.2 MOVES, none new. ADRs 0008/0009 and E1–E8/October14 continuation decisions retained; only mapping comparisons parked for M7. No stop condition. Next: push and open unmerged PR; never release or deploy.

M5.11 submission: branch pushed, [PR #25](https://github.com/GauthamCodes/coco-labs/pull/25) open into main and unmerged. Evidence commit `6d984fd`, implementation `00a42aa`. CI running/queued at submission; not yet asserted green. Final documentation follow-up records PR and next steps. Strict payload/emulated startup misses, real-phone and owner usability gates remain explicit. No releases/deployment or merge.

## 2026-10-20 · Independent M5 review

Review branch v2/m5-review, original fe9d544; [report](reviews/M5_REVIEW.md).
CI bytecode scan and determinism-verdict defects fixed; title idle/input gate,
modal/portrait/secondary-touch STOP and Settings navigation fixed. Preload
attempt regressed and was removed with all measurements retained. Fresh
3569/493/219 suites, v1 15000, v2 four×15000, CLI153, URL50+6, replay5/canvas5
pass. Balanced/AC measurements and screenshot identity retained. Open-tab cache
version mixing remains unfixed; native CPython continuous differences reported.
Phone absent, owner usability pending. No merge/deploy or M6 worktree changes.


## 2026-10-20 M5 closure attempt

Deploy publication separated from main merging in `51c2216`; focused gate test
passes. Exact review-head CI requested before the one-time PR #26 merge.
Native/Pyodide diagnosis reproduces the review's exact 0.446011142799704 m DWA
maximum at tick 48. Selection first changes tick 47 due to obstacle-grid cost
0 vs 22, not a near-tie. First numeric MPPI frame difference tick 1. Owner
explicitly requires report/stop for non-tie causes; no algorithm fix, hash bump
or golden change. Final closure remains pending. Full trace/report under
`docs/v2/data/m5/closure-20261020/`; earlier evidence retained. Phone absent.


PR #26 integration: exact head a81f8f4 passed Lab 39438277138 (all three jobs;
deploy skipped), then merged through GitHub as d8b6d4c. Local merge d353e36
retains both append-only RESULTS/history additions and current dated decisions.
No force-push, PR #25 merge or deployment. Closure remains at non-tie report stop.

## V3 · Launch (2026-12-01 to 2026-12-02)

Branches v3/launch, v3/coherence, v3/polish, v3/release, v3/reaudit-fixes (worktree r6; v3 worktree could not be entered). PR #53 `4a3629e` (Part A: audit fixes, leaderboard verification labels + weekly sharded re-verify, paper focus), #54 `fd3160c` (site map, welcome, Fleet in the 3D SIM), #55 `b4e8062` (perf: title JS 311,452 → 282,716 B; user guide; P2s), #56 `e5121fd` (CHANGELOG, CITATION 3.0.0, image release tag, launch drafts), #57 `c3e4def` (re-audit: 4 P0, 5 P1 fixed). Release v3.0.0 on `c3e4def`; coco-ros2:3.0.0 `sha256:909c5f83c12b5557a11294686e2290c3a863c121482d23626db50fc35bc981e3`. Details: docs/v3/V3_STATUS.md.
