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
| A1 independent audit (fresh subagent, live site, 4 personas, desktop + emulated phone) | in progress | — |
| A2 fix P0/P1 | pending | — |
| A3 re-audit (fresh subagent) | pending | — |
| B design language, site map, onboarding | pending | — |
| B multi-robot in the 3D SIM | pending | — |
| B performance re-check | pending | — |
| B user docs | pending | — |
| Leaderboard: sample-verified labels, weekly sharded full re-verify, Actions cost | pending | — |
| Paper: COCO-Bench v1 focus | pending | — |
| C release v3.0.0 | pending | — |
| D launch kit | pending | — |
