Continue COCO Lab (repo GauthamCodes/coco-labs, live at https://gauthamcodes.github.io/coco-labs/), starting from main (681534c or later). Worktree ~/coco_labs_ws/worktrees/v3, branch v3/launch. Save this prompt as docs/v3/V3_PROMPT.md, track progress in V3_STATUS.md, commit [V3.n] per step and push. Ship as several PRs, each merged and deployed under the gate with the live smoke test.

All earlier rules and the standing authority still apply, including the rules against guessing (verify before relying, done only if tested, an honest "not verified" list, the MODEL/STACK/LIVE labels, never invent numbers, disk ≥ 8 GB, never while Gautham's FR3 or Isaac work runs).

Why: the R1–R6 roadmap is complete: Play, Learn, Workbench, Studio, the leaderboard, COCO-Bench, the paper, Live ROS 2, the world editor, fidelity knobs, the new algorithms and the fleet. All of it was built and checked by the same agent that wrote it. V3 makes it coherent, independently checked and release-ready.

Gautham's decisions on the R6 questions (2026-12-01: record them in STATUS)
Sampled leaderboard entries: keep the per-merge sampling, but label those entries "sample-verified (k of n runs)" on the board. Add a weekly scheduled full re-verify, sharded so every job stays under 1 hour. First check whether GitHub Actions minutes are free for this public repository on standard runners; report what you find, and don't buy anything.
The paper: keep it focused on COCO-Bench v1. Mention R6 only as "since then" or future work. Don't submit anything.
Multi-robot in the 3D SIM view: yes, as part of V3 (Part B). LIVE multi-robot stays future work.
The phone: Gautham's job. Use the real phone only if adb devices lists it.
Part A · Independent audit (do this first, and don't fix anything during it)
Spawn a separate subagent that has not seen this project's history. Give it only the live URL and this brief. It acts out four people, each with a scripted journey on the live site, at desktop and emulated-phone sizes:
First-time visitor: what is this? Can I play within 30 s?
Student: the Explorer track for Module 1, and one Builder exercise.
Researcher: build an experiment on depot-nav-100, reproduce it from its link, export it, open the notebook.
ROS developer: Studio → export a planner as a ROS 2 package; Docker → Connect to ROS 2 → drive, set a goal, STOP; then the world editor → download a package.
The audit report (docs/v3/AUDIT.md):
every defect, ranked P0 (broken or misleading), P1 (confusing or ugly), P2 (polish), each with a screenshot and steps to reproduce
inconsistencies between sections: names, styles, labels, navigation
claims on the site that don't match the evidence
the time each persona needed to reach its goal
Then fix every P0 and P1 in PRs, and re-run the four journeys with a fresh subagent to confirm. Fix P2s where cheap; list the rest.
Part B · Coherence and polish
One design language across Play, Learn, Workbench, Studio, Leaderboard, Fleet and the editor: the same type, colours, buttons, panels and empty, loading and error states. One clear site map in the top bar. Remove dead ends, and surface or merge duplicate pages (for example a separate ?view=fleet).
Onboarding: a 3-step first visit (what COCO Lab is, the three doors, "try this first"), skippable and remembered in prefs.
Multi-robot in the 3D SIM view: every robot drawn, with its namespaced TF frames, its plan and its footprint, in its own colour. 60 fps must hold with 4 robots on the emulated phone at the default tier.
Performance re-check on the live build: title JS size, time to first visible frame, live-model ready time, Play fps, Studio run time. Compare with M5 and G2 numbers; fix any regression of 10% or more.
User documentation (in the site and in docs/guide/): Getting started for each of the four personas, the Algorithm API, the Docker and Live ROS 2 quick start (including the browser permission prompt), the world editor, and the experiment/link/export workflow. Short, with screenshots of the live site.
Part C · v3.0 release (Gautham authorises this, 2026-12-01)

Once A and B are merged, deployed and pass the live smoke test:

Release notes: write CHANGELOG.md for v2 → v3 (G1–G2, R1–R6, V3), and bump CITATION.cff to version 3.0.0 with today's date.
Tag and release: create the tag v3.0.0 on the merged main and a GitHub release with the notes, the paper PDF and the Docker image tag (also push ghcr.io/gauthamcodes/coco-ros2:3.0.0).
Zenodo: don't connect it; that needs Gautham's account. Write the steps in docs/v3/ZENODO.md.
Part D · Launch kit refresh (drafts only; Gautham publishes)
A real 60–90 s demo video recorded from the live site with Playwright screen capture (no voice, no copyrighted music): title → Play → SIM → Workbench experiment → Studio → Connect to ROS 2 → Fleet. Commit the MP4 if it's under 25 MB; otherwise give its local path. Add a shot list.
The repository README front page: what it is, the live link, 3 short GIFs from the same capture, the quick starts, cite and licence.
Drafts: a LinkedIn post (plus a short version) and résumé bullets, with every number taken from evidence and the evidence linked in a comment block.
Stop and report if
A golden or model hash changes.
The audit finds a claim on the site that the evidence contradicts and you can't correct it honestly.
A release step would need anything beyond the tag, the GitHub release and the GHCR tag.
Final report
Audit: defects found (P0/P1/P2 counts), fixed, re-audit result, time per persona before → after
Coherence: changes; multi-robot SIM (fps with 4 robots)
Performance: table vs M5/G2, regressions fixed
Docs: pages written
Release: tag, release URL, GHCR tag, CHANGELOG
Launch kit: video path/size, README, drafts
Leaderboard: weekly full re-verify (shards, longest job); Actions cost finding
Not verified (honest list):
Tests, determinism, parity, Play fps:
PRs, merges, deploys, live smoke:
Questions for Gautham:
