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
