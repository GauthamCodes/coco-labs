# COCO Lab V6 · status

[Prompt](V6_PROMPT.md) · started 2026-12-12 from main `3df8f3ad` · worktree `~/coco_labs_ws/worktrees/v6` · branch `v6/no-install`.

## Gautham's direction (2026-12-12)

The original goal is now the only goal: anyone can play with real ROS 2 and a real simulator from the website, with
nothing to install (no Ubuntu, no ROS 2, no Docker). The site must look beautiful and serve two kinds of people:

- **Players:** "I just want to drive a robot in a real simulator and see what ROS 2 is."
- **Learners:** "I want to see exactly how algorithms change the way a robot moves, and learn by trying."

Plus a **URDF Studio**. Play becomes one simple entry with a wider range of activities. Anything that doesn't serve the
two kinds of people moves behind "More" or "Advanced"; nothing is deleted. **New reserved item:** anything that creates
cloud resources or spends money or credit needs Gautham's explicit "yes" first. Recorded in README §1, AGENTS.md and
docs/STATUS.md.

## Checkpoints

| Step | State | Evidence |
| --- | --- | --- |
| V6.1 Hosting design, cost, broker, infra code, security tests | in progress | [HOSTING.md](HOSTING.md) |
| V6.2 Simplified Play and challenges | not started | |
| V6.3 URDF Studio (view, edit, import) | not started | |
| V6.4 Algorithms path for Learners | not started | |
| V6.5 Deploy hosting (after approval), Try real ROS 2, URDF spawn, live measurements | blocked on approval | |
| V6.6 Look and feel, persona journeys, v6.0.0 | not started | |

## What exists (reuse before building)

Hosted sessions build on what already runs LIVE today (verified end to end on 2026-12-12, PR #85,
[`live_play.json`](../v5/data/qa-2026-12-12/live_play.json)):

| Piece | Where | What it already does |
| --- | --- | --- |
| coco-ros2 image | `docker/coco-ros2/` (entrypoint, levels, `check.py`, `gw_probe.mjs`); GHCR `coco-ros2:5.0.0` | Headless Gazebo + Nav2 + arbiter + gateway + read-only Foxglove bridge in one container; prints READY and a control code |
| Control gateway | `coco_web/platform_server.py` | coco.v1 only; `remote:=true`, `access:=code`, `origins`, `session_cap_s`, `session_idle_s`, `max_clients`; publishes only `safety.PUBLISH_ALLOWLIST` (never the wheels); STOP latch |
| Read-only topics | `foxglove_bridge` (`client_topic_whitelist: ["(?!)"]`) | Topics, TF and the ROS graph to the browser; clients cannot publish |
| Browser LIVE | `lab_web/src/live/live_source.ts`, `game/hud/LiveConnect.tsx`, `ui/LiveView.tsx`, `live/ConnectChecklist.tsx` | Play and Connect ROS 2 drive the stack; STOP wins (#85). The gateway URL is derived as "bridge port + 1, /ws": a hosted session needs a path-based URL instead |
| Public remote precedent | `docs/live/` (Tailscale Funnel, Cloudflare runbooks) | A scheduled public LIVE ran through a tunnel to the owner's machine; retired in favour of cloud sessions (M9 gate) |
| Azure precedent | another project of Gautham's runs on Azure for Students (a B-series VM with a free `*.cloudapp.azure.com` name) | Shows the subscription can host a VM and a free DNS name; nothing of it is reused here |

## Not verified (honest list)

- Everything in Part 1 that needs a cloud VM: concurrency per VM size, RTF on the VM, live latency. Waits for approval.

## Next

V6.1: measure one session's CPU, memory and startup on this laptop; read the Azure subscription's allowed sizes and
prices (read only); build the broker, infrastructure code, security and load tests; write HOSTING.md and ADR 0016; stop
and ask.
