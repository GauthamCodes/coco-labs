Run Codex in ~/coco_labs_ws/src/coco-labs on the laptop, with the charger in, the lid open, and gh auth status logged in. To resume later, paste only: Continue COCO Lab V4: read docs/v4/V4_PROMPT.md and V4_STATUS.md, then carry on.

You are taking over COCO Lab (repo GauthamCodes/coco-labs, live at https://gauthamcodes.github.io/coco-labs/, release v3.0.0) from Claude Code. Before anything else, read docs/HANDOVER.md, AGENTS.md, docs/STATUS.md, docs/OVERVIEW.md, docs/v3/AUDIT.md and docs/v3/AUDIT2.md. Then create the worktree ~/coco_labs_ws/worktrees/v4 on branch v4/purpose. Save this prompt as docs/v4/V4_PROMPT.md, track progress in docs/v4/V4_STATUS.md, commit [V4.n] per step and push.

1. Your authority (Gautham, 2026-12-02: record it in STATUS, AGENTS.md and README §9)

You have the same full authority Claude Code had, and more. You may, without asking:

open, update and merge PRs, using merge commits; deploy (gh workflow run lab.yml --ref main -f confirmation=DEPLOY); create tags and GitHub releases; push Docker images to GHCR
retarget and rebase unpushed work, delete merged feature branches, and remove worktrees you created
change CI, dependencies, structure and design, including big redesigns, if they serve the goal below

After every deploy, run the live smoke test. If it fails, revert at once (git revert -m 1), merge, redeploy, and report.

Only these stay with Gautham, because they can't be undone or aren't yours to do:

force-pushing or rewriting main's history
deleting evidence (~/coco_lab_runs/, recorded datasets, docs/RESULTS.md history)
touching the COCO robot repo or ~/ros2_ws(personal)
publishing outside GitHub (LinkedIn, arXiv, Zenodo, emails)
exposing or rotating secrets
spending money
running Gazebo or heavy jobs while his FR3 or Isaac internship work is running (check first)
2. The goal

COCO Lab has a lot of power (Play, Learn, Workbench, Studio, leaderboard, COCO-Bench, the paper, Live ROS 2, the world editor, the fleet), but a newcomer can't easily see what it's for or where to start. V4 makes it:

Purpose-driven. One clear mission: understand, compare and test robot navigation, in the browser, checked against real ROS 2. Every page answers one question a real person has.
Much easier. Fewer clicks, good defaults, plain language first and detail on demand, no dead ends, and the phone works.
More sophisticated where it counts. Research-grade answers, not just tools.
3. Rules against guessing (inherited; follow strictly)
Reuse before building. List what exists before each step.
Verify every package, API and command by running it.
Done means shown working by a test or a recorded run. Keep an honest "not verified" list.
Labels and numbers: keep the MODEL, STACK and LIVE labels. Never invent numbers. No golden or model hash may change unless it's deliberate and versioned.
Disk: keep at least 8 GB free.
4. What to build (in this order; ship each as its own PR, merged and deployed)
V4.1 Start from intent

Replace the title page's doors with "What do you want to do?", offering four big choices:

Play with a robot
Learn how robots navigate
Answer a research question
Test my own algorithm / connect my ROS 2

Each choice leads to one guided path with a visible "you are here". Keep a quiet "skip to everything" link for returning users. Rewrite all user-facing copy in plain English at about a 9th-grade reading level, with technical terms behind ⓘ tips.

V4.2 Question → Experiment → Answer

The flagship. A researcher picks or types a question from templates, for example:

"Is A* faster than Dijkstra in narrow spaces?"
"How much does sensor noise hurt localisation?"
"Which controller is safest around forklifts?"
"Does my planner beat Theta*?"

The template fills a valid experiment spec with sensible defaults, runs it, and produces an Answer report:

a one-paragraph plain-language finding with honest statistics (N, intervals, effect size, "no significant difference" when true)
2–3 figures
the failures listed, with links that replay them
the model-vs-ROS 2 caveat wherever Gazebo data exists
a reproduce link
export as Markdown or PDF

The finding text is generated only from the computed numbers, never written freely. Test it with at least 8 templates.

V4.3 "Why did it fail?" diagnosis

For any failed run, an automatic explanation built from the trace: it names the tick, what the robot sensed, what the planner or controller decided, and the most likely cause from a fixed, tested set (blocked by inflation, oscillation, localisation divergence, deadlock, goal in lethal cost, timeout). Each cause rule needs tests with real failing runs from COCO-Bench. Show "cause unknown" when no rule matches; never guess.

V4.4 Ease everywhere
Workbench: presets ("quick: 20 runs", "thorough: 100 runs"), an estimated time before running, and results that open on the answer, not on a table.
Studio: a guided first algorithm in 5 minutes.
Live ROS 2: a step-by-step connect wizard that checks each step (Docker running → container healthy → browser permission → connected), with a specific fix for each failure.
The world editor: templates (corridor, warehouse aisle, maze) and drag-to-place.
Phone: each guided path works on a phone in landscape.
The 11 open P2s from V3: fix them all.
V4.5 Purpose-driven games

Finish Rush Hour, Fog Scout and Lost & Found, each built around one concept (dynamic obstacles, exploration and mapping, localisation). Each ends with "what you just saw", linked to the matching Learn lesson and a ready experiment. Reuse the M6 and M7 rules code if it exists; check first.

V4.6 Connect your own ROS 2

Visitors with their own ROS 2 stack can connect it (not only the COCO container). Read their /scan, /odom, /tf, /map and /plan through foxglove_bridge or rosbridge, run COCO Lab's visualisation and the Model-vs-LIVE comparison on their robot, and use clear compatibility checks (which topics and frames were found, and what's missing). Read-only by default; driving only when they explicitly enable it, with a warning.

V4.7 Independent check and release
An independent check in a fresh session with no history: four personas on the live site, at desktop and phone sizes, timing each persona's goal against the V3 audit's numbers. Target: every persona reaches its goal faster than in V3, with no P0 or P1 left.
Ship: fix what it finds, then deploy. Tag and release v4.0.0 with a changelog and an updated CITATION.cff. Refresh the demo video and the README GIFs from the live site.
5. Stop and report if
A golden or model hash changes unintentionally.
A generated answer or diagnosis can't be backed by computed data.
The live smoke test fails and a revert doesn't fix it.
Something would need an action reserved for Gautham in §1.
6. Final report (also at the end of each session)
Steps done (V4.x), PRs merged, deploys, live smoke results:
Intent paths: per path, clicks/time to goal before → after
Question→Answer: templates, example finding (with evidence path)
Diagnosis: causes, tests, coverage on COCO-Bench failures
Games: shipped, linked lessons/experiments
Connect your own ROS 2: what was tested (topics, frames, robots)
Independent check: personas before → after, remaining issues
Release: v4.0.0 tag, release URL, changelog
Not verified (honest list):
Tests, determinism, parity, Play fps, disk free:
Questions for Gautham:

## Gautham, 2026-12-07

1. Run the final V4.7 live persona audit and Play fps on AC now.
2. For any first goal still slower than V3, find the cause (intent page, transitions, welcome overlay, code loading before interactive, Studio editor load) and fix it if it's a real delay. Each fix needs a before/after live measurement.
3. Release rule for v4.0.0: tag and publish when there's no open P0/P1, no first goal is more than 10% slower than V3 live (or the reason is stated and accepted in STATUS), Play stays at 60 fps, and all suites, determinism and parity pass. Then create the v4.0.0 tag and GitHub release, the GHCR image tag 4.0.0, and an updated CITATION.cff.
4. Keep these in "pending", not blocking: the physical phone (Gautham), local real-container driving timings, and remote ROS 2 forwarding.
5. After the release, freeze features. Write docs/v4/V4_RESULTS.md and update docs/OVERVIEW.md and ~/Downloads/COCO_Lab_STATUS.md, then stop and wait for Gautham's next direction.


## Gautham · 2026-12-05

1. The charger requirement applies to performance measurements. Carry on with merges, deploys and functional smoke tests on battery if needed.
2. Re-measure every V4 persona and first goal on the live site after deploy. Compare with the V3 live numbers using the same endpoints and workloads.
3. Default the phone researcher path to about 20 runs and show the answer as runs finish. The landscape target is 172.7 s. Record the quick phone path and the matching 200-run workload separately.
4. Study all 45 unknown no-progress failures. Add tested rules where the trace supports them and report coverage before and after. Keep unknown for the rest.
5. No physical COCO robot exists. Physical robot verification is outside this release.
6. Ship V4.4–V4.6, audit the live site independently in a fresh session, check the real COCO container wizard, refresh the demo and README media, and release v4.0.0.
