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
| V6.1 Hosting design, cost, broker, infra code, security tests | **done; stopped for approval** | [HOSTING.md](HOSTING.md), [ADR 0016](../v2/adr/0016-hosted-ros2-sessions.md), `docs/v6/data/hosting/` |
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

## V6.1 results (2026-12-12)

- **One hosted session needs 3 CPUs** (laptop, software GL like a server): the released image misses RTF 0.9 under
  software rendering even uncapped (0.65–0.70 driving: the camera's rendering holds every step). The **hosted profile**
  (camera sensor removed, 4 ms physics step; `hosting/image/`) runs at RTF 0.994–1.001 pinned to 3 CPUs, peak 1.4 GB,
  READY in 43 s, command-to-motion 186–232 ms. A Docker-style CPU **quota** halves RTF (0.43–0.48): sessions are
  **pinned** with `--cpuset-cpus` instead. Table: HOSTING.md §3.
- **Azure for Students fits one F4s_v2 (4 vCPU) in Central India:** 0.17 USD/h, so **0.175 USD per session-hour**
  (derived; one session per VM), **13.85 USD/month at 2 h a day**. The subscription has no v5/v6 quota and 3 spot vCPUs.
  The existing `leadscan` VM spends ≈ 4.66 USD/day on the same credit, and the balance isn't readable here.
- **Broker** (queue, cap, one per visitor, 10 min, renew, teardown, status, proof-of-work bot check, budget guard that
  deallocates the VM) and **infrastructure** (`deploy.sh plan|apply|verify|destroy`, cloud-init, Caddy TLS, internal
  network, host firewall, systemd hardening): 41 broker tests; **15/15 isolation attacks blocked** on a real Docker
  daemon (CI runs them every PR); load test at the cap (40 visitors) holds every rule. `deploy.sh plan` ran; **no cloud
  resource was created.**
- Site: `?view=status` says honestly that hosted sessions are not running yet (fetches nothing until deployed).

## Not verified (honest list)

- Everything on the VM: RTF there, the host firewall, user-namespace remapping, the real image read-only and non-root,
  TLS, internet latency, the deallocation call, nightly shutdown, budget alert (HOSTING.md §11).
- The hosted image build (needs the 5.4 GB base image; built on the VM at first boot).
- The browser half (Try real ROS 2, queue UI, MODEL fallback banner): V6.5.

## Waiting for Gautham (V6.5 is blocked on these)

1. **Yes or no** to creating the session host (one F4s_v2 + static IP + P6 disk, group `coco-lab-v6`, Central India)
   **with a hard monthly cap** (suggested 15 USD).
2. Check the **student credit balance**; `leadscan` costs ≈ 140 USD/month on the same subscription.
3. Domain: free `coco-ros2.centralindia.cloudapp.azure.com` or yours.
4. Open hours, and whether to add the auto-start identity (one more small cloud resource).
5. Bot check: built-in proof of work (default) or Cloudflare Turnstile.

## Next

V6.2 (simplified Play and its challenges) continues now: it needs no cloud. V6.5 waits for the answers above.
