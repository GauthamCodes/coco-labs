# Hosted ROS 2 sessions · design, cost and evidence (V6.1)

**Status 2026-12-12:** designed, built and tested on the laptop. **No cloud resource exists.** Creating one
needs Gautham's explicit "yes" (V6 reserved item); the questions are at the end. Decision record:
[ADR 0016](../v2/adr/0016-hosted-ros2-sessions.md).

Every number below is **measured** with the evidence path beside it, **derived** (arithmetic on measured
numbers, shown), or **not verified**. n is 1 per configuration unless stated; one run is not a rate.

## 1. What a visitor gets

Press **Try real ROS 2** and, with nothing to install, the visitor drives COCO in real Gazebo, Nav2 and COCO's
safety arbiter on a server, alone, for 10 minutes. It's the same coco-ros2 stack as today's local LIVE,
reached through the website. STOP always wins, and every session starts with STOP latched (the gateway's
existing behaviour), explained by a banner. When the service is full, closed or offline, Play runs the
browser MODEL with the banner "Real ROS 2 is busy; you're in the browser model". Local Docker stays under
Advanced.

## 2. Architecture

```
browser (GitHub Pages)                       one VM (Ubuntu 24.04)
┌───────────────────────┐  https / wss   ┌──────────────────────────────────────────────────────────┐
│ Try real ROS 2         ├──────────────▶│ Caddy :443  automatic TLS (Let's Encrypt), no access log  │
│  1 GET /api/challenge  │               │   │                                                      │
│  2 POST /api/sessions  │               │   ▼ 127.0.0.1:8780                                       │
│  3 poll: queue, ETA    │               │ coco-broker  queue · cap · 1 per visitor · 10 min ·      │
│  4 wss /s/<id>/bridge  │               │   renew · teardown · budget guard · websocket proxy      │
│  5 wss /s/<id>/ws      │               │   │ docker (one container per session, CPU-pinned)       │
└───────────────────────┘               │   ▼ br-coco: internal, no inter-container traffic        │
                                         │ coco-ros2-hosted  Gazebo (software GL) · Nav2 · arbiter  │
                                         │   · coco.v1 gateway (STOP latched) · read-only bridge    │
                                         └──────────────────────────────────────────────────────────┘
```

| Piece | Where | Tested by |
| --- | --- | --- |
| Session broker (queue, cap, 1 per visitor, 10 min, 1 renewal when nobody waits, start and idle timeouts, teardown, status) | `hosting/broker/coco_broker/core.py` | `hosting/broker/tests/test_core.py` (exact, clock-driven) |
| HTTP API + websocket proxy (token per session, origin check, frame rate cap, subprotocol pass-through) | `coco_broker/server.py` | `tests/test_server.py` (real websocket upstreams) |
| Containers and isolation flags | `coco_broker/runtime.py` | `tests/test_runtime.py`, `hosting/tests/test_isolation.py` |
| Bot check: proof of work (no account, no third party); Turnstile optional | `coco_broker/botcheck.py` | `tests/test_botcheck.py` |
| Budget guard: meters VM hours, deallocates itself at the cap | `coco_broker/budget.py` | `tests/test_budget.py` |
| Hosted image profile | `hosting/image/Dockerfile.hosted`, `hosted_profile.py` | §3 measurements use the script's output |
| VM: cloud-init, Caddy, Docker daemon, network, firewall, systemd | `hosting/infra/` | `deploy.sh plan` (no resources) |
| One deploy script | `hosting/infra/deploy.sh plan / apply / verify / destroy` | `plan` only: creating is Gautham's call |
| Status endpoint + status page | `GET /api/status`; site `?view=status` | `lab_web/test/v6_hosted_status.test.ts` |

## 3. Measurement: what one session costs

**Method.** `hosting/measure/session_cost.sh` runs the coco-ros2 image's own entrypoint natively; only paths
change, and each run's `entrypoint.diff` shows them. It renders the way the image does on a server without
a GPU: a user-space Xvfb with Mesa llvmpipe, `LIBGL_ALWAYS_SOFTWARE=1`. The run happens inside a cgroup,
the same mechanism as Docker's limits, after 40 s idle. One visitor (`visitor_load.mjs`, coco.v1 only)
claims control, measures command-to-motion latency five times, then alternates Nav2 goals 1.5 m apart. The
real-time factor is Δ(Gazebo sim time) / Δ(wall time) from `/world/<id>/stats`.

**Host:** Intel i5-13420H (4 P-cores at up to 4.6 GHz with 2 threads each, plus 4 E-cores), 15 GB, on AC
power, `balanced` profile (`docs/v6/data/hosting/session-cost/host.json`). The laptop's NVIDIA GPU was
not used, except in the one reference row.

| Run (evidence dir) | Configuration | READY s | RTF idle | RTF driving | CPU cores driving | Peak MB | Command→motion ms | Nav2 goals succeeded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `q0` | image as released, software GL | 40.3 | 0.754 | 0.703 | 4.51 | 1561 | 172–193 | 11/12 |
| `q0-breakdown` | image as released, software GL (repeat, CPU breakdown) | 39.3 | 0.743 | 0.653 | 4.46 | 1481 | 186–234 | 5/6 |
| `q0-sw-threads` | image as released, software GL (repeat, per thread) | 40.3 | 0.707 | 0.649 | 4.44 | 1476 | 173–193 | 5/6 |
| `q0-gpu-threads` | image as released, laptop GPU (reference only) | 35.3 | 0.894 | 0.87 | 4.01 | 1298 | 185–193 | 7/8 |
| `q0-sw-nocam` | camera removed, 2 ms step, software GL | 39.3 | 0.925 | 0.884 | 4.2 | 1404 | 187–219 | 7/8 |
| `q0-sw-nocam-step4` | camera removed, 4 ms step, software GL | 38.3 | 1.001 | 1.0 | 3.33 | 1396 | 191–233 | 7/8 |
| `hosted-q300` | hosted profile, CFS quota 3 cores | 76.8 | 0.48 | 0.434 | 3.0 | 1397 | 186–440 | 5/6 |
| `hosted-pin0-1` | hosted profile, pinned to CPUs 0-1 (2 CPUs) | 60.5 | 0.751 | 0.689 | 1.98 | 1401 | 188–198 | 7/8 |
| `hosted-pin0-2` | hosted profile, pinned to CPUs 0-2 (3 CPUs) | 43.3 | 0.994 | 0.999 | 2.37 | 1413 | 186–232 | 11/12 |
| `hosted-pin0-3` | hosted profile, pinned to CPUs 0-3 (4 CPUs) | 42.3 | 1.001 | 0.998 | 2.92 | 1396 | 180–192 | 11/12 |

Generated by `python3 hosting/measure/summarize.py docs/v6/data/hosting/session-cost`. In every run, the
last goal is the one the measurement window cut off ("executing"); no goal failed. Not results, kept as
records: `q0-sw-step4-INVALID` and `q0-sw-nocam-step4-INVALID` changed a world file the level doesn't load
(their `INVALID.txt` explains), and `hosted-q200-INCOMPLETE` was stopped mid-run.

**What this shows**
1. **The released image misses RTF 0.9 under software rendering, even with 12 CPUs** (0.65–0.70 driving).
   The CPU isn't exhausted (4.5 of 12 cores). The per-thread breakdown (`q0-sw-threads/cpu_breakdown_drive.json`)
   shows Gazebo's simulation thread (0.77 core) waiting on its render thread (0.71 core).
2. **The RGB-D camera is that render load.** With it removed, RTF is 0.925 idle and 0.884 driving, as fast
   as the laptop GPU (0.894 and 0.87). The simulation thread then saturates one core (0.95,
   `q0-sw-nocam/cpu_breakdown_drive.json`): the 2 ms physics step is the next limit.
3. **Camera removed + 4 ms step = RTF 1.00**, with the simulation thread at 0.63 core
   (`q0-sw-nocam-step4`). This is the **hosted profile**.
4. **A CFS quota breaks it.** With `--cpus`-style 3-core quota, RTF fell to 0.43–0.48 and latency to 440 ms.
   Gazebo's bursty threads (llvmpipe starts one per visible CPU) spend the quota early in each period, then
   everything stalls. **Pinning** (`--cpuset-cpus`) has no such throttle.
5. **One hosted session needs 3 CPUs:** 3 pinned CPUs give 0.994 / 0.999, while 2 give 0.751 / 0.689.
   Memory peaks at 1.4 GB. READY in 42–43 s. Command-to-motion latency (gateway → arbiter →
   ros2_control → odometry → gateway, on loopback) 180–232 ms.

**The hosted profile changes exactly two things** (`hosted_profile.py`, applied at image build; the
measured `hosted-pin*` runs used the script's own output): the robot's `rgbd_camera` sensor is removed (the
LiDAR, IMU, wheels, arm and gripper are unchanged; Play's LIVE view doesn't use the camera), and the
physics step goes from 2 ms to 4 ms. The level index and the stack's start-up log say so. Recorded STACK
runs used the original image and aren't affected. Hosted sessions are labelled **LIVE (hosted profile)**.

## 4. Where it can run: Azure for Students, measured from the subscription (read-only)

Evidence: `docs/v6/data/hosting/azure/subscription.json` (no ids or e-mail in it).

- **Subscription:** "Azure for Students", enabled; billing currency INR (92.9 per USD in the usage records).
- **Quota** (`az vm list-usage`, 2026-12-12; nothing requested or changed):
  - 6 regional vCPUs. In Southeast Asia, 4 are used by the existing `leadscan` VM (B4as_v2).
  - **0 vCPUs** for the D/E/F v5 and v6 families.
  - 4 for **Fsv2** and the older v3/v4 families; 10 for Basv2 (burstable: Gazebo would run out of credits).
  - 3 spot vCPUs.
- **Current spend:** December so far ≈ 4,724 INR (≈ $50.8), almost all `leadscan` (432.6 INR, ≈ $4.66,
  per day). **The remaining student credit can't be read from the CLI** (the credits API refuses this
  account). See the questions.
- **Prices:** `docs/v6/data/hosting/azure/prices.json`, from the public retail API, Linux VM meters only,
  USD per hour. Central India is the cheapest region for every candidate:

| Size | vCPU / RAM | Pay-as-you-go | Spot | Sessions per VM (derived: 3 CPUs each, 1 left for the host) |
| --- | --- | --- | --- | --- |
| Standard_F2s_v2 | 2 / 4 GB | 0.085 | 0.0157 | 0 (2 CPUs measured too slow) |
| **Standard_F4s_v2** | 4 / 8 GB | **0.17** | 0.0314 | **1** |
| Standard_D4as_v4 | 4 / 16 GB | 0.123 | 0.0227 | 1 (AMD EPYC; slower per thread than Fsv2: not measured) |

Spot F4s_v2 would need 4 spot vCPUs; the subscription has 3.

**Recommended: one Standard_F4s_v2 in Central India, pay-as-you-go, cap 1 session, open for set hours.**
Fsv2 has the highest per-thread speed the subscription can use, and per-thread speed is what limits
Gazebo.

**The VM's per-thread speed is lower than the laptop's P-cores.** Whether 3 vCPUs hold RTF ≥ 0.9 there is
**not verified** until the VM exists. `deploy.sh apply` is followed by the same `session_cost.sh`
measurement on the VM before the site points at it. If it falls short, the options are all 4 vCPUs for
the session (then Caddy and the broker share them), or D4as_v4.

## 4b. What the real deployment found (2026-12-13)

`docs/v6/data/hosting/vm/README.md`. The subscription allows only five regions (koreacentral, uaenorth,
southeastasia, austriaeast, malaysiawest), so Central India above was never possible; F4s_v2 had no capacity in
any of them. The host is **Standard_D4s_v4 in Malaysia West (0.216 USD/h)**. Security 15/15 on the VM. A real
session is READY in about 61 s, but the **real-time factor is 0.81 with all 4 vCPUs**, under the 0.9 this section
required, so the site does not point at it until Gautham decides. The prices in §5 are Central India's; at
0.216 USD/h the derived cost per session-hour is 0.221 USD.

## 5. Cost

**Derived**, from the prices above, the static public IP (0.005 USD/h, as in the `leadscan` usage records,
≈ 3.65 USD/month), and the 64 GB P6 OS disk that the student offer lists as free ("P6 LRS Disk - Free" in
the usage records):

- **Per session-hour:** one session per VM, so (0.17 + 0.005) = **0.175 USD per session-hour** when the VM
  runs only while someone drives. An idle open hour costs the same.
- **Per month**, by how long the service is open:

| Open | VM hours | VM | + IP | Month |
| --- | --- | --- | --- | --- |
| 1 h a day | 30 | 5.10 | 3.65 | **8.75 USD** |
| 2 h a day | 60 | 10.20 | 3.65 | **13.85 USD** |
| 4 h a day | 120 | 20.40 | 3.65 | **24.05 USD** |
| Always (730 h) | 730 | 124.10 | 3.65 | **127.75 USD** |

Capacity at 2 h a day is 60 session-hours a month: up to 360 ten-minute sessions, one at a time.

## 6. Budget guard (three layers)

1. **On the VM, hard.** The broker meters its VM's hours at the retail price plus the fixed costs, kept in
   `/var/lib/coco-broker/budget.json` so a restart can't reset it. At 80 % the status page says so. At the
   cap it ends every session, refuses new ones, and **deallocates the VM** through Azure's API with the
   VM's managed identity. That identity's only role is deallocate-self (`role-deallocate-self.json`): no
   secret on the VM. A guest shutdown wouldn't stop Azure billing. Tested: `test_budget.py`.
2. **Nightly auto-shutdown** (`az vm auto-shutdown`, free) deallocates the VM every day at the set time.
3. **An Azure budget** on the resource group, with alerts at 80 % and 100 % to Gautham's e-mail (given to
   Azure only, never written to the repository).

**Not covered by the guard:** the subscription's other spending (`leadscan`). If the student credit runs
out, Azure disables the whole subscription, both projects included.

## 7. Session model

| Rule | Value | Where |
| --- | --- | --- |
| Session length | 10 min from READY (configurable) | `limits.session_s` |
| Renewal | +5 min, once, only if nobody waits | `renew_s`, `max_renewals` |
| Concurrent sessions | the number of CPU slots (1 on F4s_v2) | `runtime.cpusets` |
| One per visitor | HMAC of the address, salt rotates daily, memory only. A second request from an address with an open session is **refused** (`limit`), never given that session: an address can be shared (school, office, carrier NAT), and the open ticket carries its token, URLs and control code (fixed 2026-12-12 after the browser e2e below) | `server.Visitors`, `core.Broker.request` |
| Queue | FIFO, position and estimated wait, max 30, then "busy" | `limits.queue_max` |
| Queue keep-alive | a visitor who stops polling for 30 s is dropped | `poll_timeout_s` |
| Start timeout | 300 s, then torn down | `startup_timeout_s` |
| Idle | a running session with no connection for 90 s ends | `idle_s` |
| Bot check | proof of work, 18 bits (about 2^18 SHA-256 in the browser), signed, expiring, single use | `botcheck.py` |
| Wait estimate | when the slot this visitor will get frees, plus a 60 s start | `core.Broker.eta` |

**Load test at the cap** (`hosting/measure/run_load_local.sh`, evidence `docs/v6/data/hosting/load-local/`).
Setup: the real broker over HTTP, 40 visitors at once (each its own address, each solving the proof of
work), real containers under the broker's isolation flags with a stand-in payload that becomes READY
after 4 s, cap 2. Result:
- the cap held (at most 2 active, 151 samples); 32 accepted; 8 refused "busy";
- queue positions contiguous, wait estimates non-decreasing, admission first come, first served (by the
  broker's admission numbers);
- one ticket per visitor; 12 sessions reached READY in the window.

The stack's own behaviour at the cap (one real session on F4s_v2) is measured on the VM: **not verified**.

## 7b. The browser half, end to end on this machine (V6.5 preparation, no cloud)

`hosting/measure/e2e_browser_local.py` runs the real broker server (proof of work at 18 bits, queue, tokens, origin
check, websocket proxy, tick loop) on 127.0.0.1 with a stand-in runtime: a session is READY after 4 s and its
upstream is a recorder. `lab_web/tools/v6/hosted_e2e.mjs` drives a site built with `VITE_COCO_HOSTED_BASE` (a
local-only override). Result (`docs/v6/data/hosting/e2e-browser/`): the page solved the proof of work in the browser,
queued, started and reached READY in 17.3 s; both websockets arrived at the upstream **through the proxy** (the
bridge with its `foxglove.sdk.v1` subprotocol); a second visitor from the same address was refused in words and kept
the browser model; leaving ended the session (DELETE; the stand-in stopped it). **Not exercised:** a real coco-ros2
container behind the proxy (no image on this laptop, and the disk was below the 8 GB floor); the VM itself.

**Defect found by this run and fixed:** a repeat request from the same address used to return the open ticket with
its token, so anyone sharing that public address who solved the proof of work could drive another visitor's session.
Now refused (`core.Broker.request`; tests `test_core.test_one_session_per_visitor`,
`test_server.test_second_visitor_queues_with_position_and_eta`). The page also ends its session when it is closed
(`pagehide`, DELETE with keepalive), so a reload is not refused for long.

## 8. Isolation and security tests

`hosting/tests/test_isolation.py` runs the broker's **exact** `docker run` arguments against a real Docker
daemon, with Alpine as the payload. The isolation comes from the arguments and the network, not the image.
CI runs it on every PR (`lab.yml`, the step fails if any test is skipped). Laptop result, 15/15 passed
(`docs/v6/data/hosting/security/isolation-laptop.jsonl`):

| Attempt | Result |
| --- | --- |
| reach the internet by IP / resolve a name / reach the cloud metadata service | blocked / no DNS / blocked |
| a default route | none (only the session subnet) |
| reach another session's gateway | blocked |
| the host reaches a session (the proxy needs it) | yes |
| identity | uid 1000, CapEff 0, CapBnd 0, NoNewPrivs 1 |
| write the image / write /tmp | read-only / tmpfs |
| mount, the Docker socket, sysctl, sysfs, see host processes | all refused; 3 processes visible |
| secrets in the environment | none (`COCO_GATEWAY_ORIGINS HOME HOSTNAME PATH PWD ROS_HOME SHLVL`) |
| fork bomb | stopped at 255 processes (limit 256); the host kept answering |
| memory hog | killed by the kernel (exit 137) in 0.6 s |
| CPU hog (6 busy loops) | 100.46 % of its 1 pinned CPU |
| fill /tmp | stops at its size (64 MB in the test) |
| **reach a service listening on the host** | **reachable without the host firewall** (expected) |

The last row is why `hosting/infra/firewall.sh` exists: it drops new connections from the session bridge
to the host, and anything forwarded from it. It needs root, so it can't run on the laptop.
`deploy.sh verify` runs the same tests on the VM with `ISOLATION_HOST_FIREWALL=1`, where that row must
read "blocked". **Not verified until the VM exists**, and enforced in code rather than by a checklist: the
broker on the VM is configured with `verified_file` and **refuses every session until that file exists**.
Only `deploy.sh verify` writes it, and only when every isolation test passed on that host with the firewall
on (`test_server.py::test_security_gate_keeps_the_service_closed_until_verified`). Also on the VM: daemon user-namespace remapping
(`daemon.json`), and the real coco-ros2 image starting under `--read-only` and a non-root user.

## 9. Transport and domain

TLS by Caddy with Let's Encrypt; websockets `wss://<domain>/s/<id>/bridge` and `/s/<id>/ws` behind a
per-session token. Default domain: Azure's free `coco-ros2.centralindia.cloudapp.azure.com`
(`--dns-label`), or a domain of Gautham's (`--domain`). The site's CSP gains exactly that host's `https:`
and `wss:` origins when `HOSTED_SESSIONS` is set at deploy (V6.5), and `check_dist` enforces it.

## 10. Alternatives (`docs/v6/data/hosting/alternatives.json`, quoted from the providers' pages 2026-12-12)

| | What | Cost | For COCO |
| --- | --- | --- | --- |
| **Oracle Cloud Always Free** | Ampere A1 (Arm): "equivalent to 2 OCPUs and 12 GB of memory"; 10 TB egress | 0 | Needs an **arm64 build** of the image (not built). 2 Arm cores against the 3 laptop CPUs one session needs: probably too slow (**inference, not measured**). "Idle Always Free compute instances may be reclaimed". "Out of host capacity" errors occur. |
| **Hetzner Cloud CCX23** | 4 dedicated AMD vCPU, 16 GB | €0.1178/h, cap €73.49/month (Helsinki) to €108.99 (Singapore), excl. VAT | x86, so the image runs unchanged. Flat monthly cap, but Europe or Singapore only, a separate account and billing, and many plans marked "currently unavailable" on the fetch date. |

Azure stays the recommendation: Gautham's existing subscription, the nearest region, and per-hour billing
that a schedule keeps small.

## 11. Not verified (honest list)

- Everything on a VM: RTF of one hosted session on F4s_v2, READY time there, the host firewall, user-namespace
  remapping, the real image under `--read-only` and `--user 1000`, the TLS certificate, latency over the
  internet, the budget deallocation call against real Azure, the nightly shutdown, the budget alert.
- The hosted image build (`Dockerfile.hosted`): it needs the 5.4 GB base image, which doesn't fit this
  laptop's disk. It's built on the VM at first boot. Its edits are the script that produced the measured
  `hosted-pin*` trees.
- Concurrency of real sessions on one host: never two simulators on the laptop (AGENTS.md).
- The browser half of hosted sessions (Try real ROS 2, queue UI, fallback banner): V6.5, after approval.
- `Caddyfile` and `cloud-init.yaml` are checked only as files: the rendered cloud-init parses as YAML and
  is 3,283 bytes (Azure allows 64 KB); Caddy isn't installed here to validate its file. Every `az` flag
  `deploy.sh` uses was checked to exist in this CLI's `--help`; `deploy.sh plan` ran and created nothing.
- The browser-side proof of work (WebCrypto) is V6.5; its cost on a phone is not measured.

## 12. Questions for Gautham

1. **Approve creating the session host**: one Standard_F4s_v2 VM, a static IP and a P6 disk in a new
   resource group `coco-lab-v6` in Central India, **with a hard monthly cap**. Suggested: **15 USD/month**,
   which covers about 2 hours a day (§5).
2. **Your student credit.** `leadscan` costs ≈ 4.66 USD a day (≈ 140 USD a month) on the same subscription.
   The remaining balance can't be read from here; it's on the Azure Sponsorships balance page. If the credit
   is nearly gone, Azure disables the subscription, both projects included. Downsizing or stopping
   `leadscan` is your call, not something V6 will do.
3. **Domain:** the free `coco-ros2.centralindia.cloudapp.azure.com`, or a domain of yours?
4. **Open hours:** which daily window (for example 18:00–20:00 IST)? Starting automatically needs one more
   cloud resource (a GitHub Actions identity allowed only to start/deallocate this VM, no stored secret).
   Without it, `deploy.sh` can start the VM by hand.
5. **Bot check:** the built-in proof of work (no account, no third-party script) is the default. Cloudflare
   Turnstile instead needs your Cloudflare account and loads Cloudflare's script on the page.
