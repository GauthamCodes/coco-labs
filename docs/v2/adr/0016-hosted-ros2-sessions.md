# ADR 0016 · Hosted ROS 2 sessions (no install)

- **Status:** accepted for V6.1 (design, code, tests); **deployment waits for Gautham's explicit "yes"** (V6.5).
- **Date:** 2026-12-12
- **Context:** V6 prompt Part 1; [docs/v6/HOSTING.md](../../v6/HOSTING.md) has the measurements and costs.

## Context

Gautham's 2026-12-12 direction makes one goal the only goal: anyone can drive COCO in real ROS 2 and a real
simulator from the website with nothing to install. Today LIVE needs the visitor to run the 5.4 GB coco-ros2
image themselves. The image, its coco.v1 gateway (STOP latched at start, code access, origin checks) and the
read-only foxglove_bridge already work end to end (PR #85).

## Decision

1. **One container per visitor session, on one VM, behind a small broker.** The broker
   (`hosting/broker/coco_broker`, tornado, the gateway's own pinned version) owns a FIFO queue with positions
   and wait estimates, a cap, one session per visitor, 10-minute sessions with one renewal when nobody waits,
   start/idle timeouts, and teardown. It proxies each session's two websockets (bridge, gateway) behind a
   per-session token, so no container has a public port. Caddy terminates TLS (Let's Encrypt) on the VM.
2. **Isolation by construction, tested.** `--network` on an *internal* bridge with inter-container traffic off,
   a host firewall closing the bridge to the host and the metadata service, `--read-only` + tmpfs, all
   capabilities dropped, `no-new-privileges`, a non-root user plus daemon user-namespace remapping, memory
   without swap, a pids limit, `--rm`, no volumes and no secrets. `hosting/tests/test_isolation.py` attacks
   exactly the arguments the broker uses.
3. **CPU by pinning, never by quota.** A CFS quota (`--cpus`) halved the real-time factor (measured: 3-core
   quota, RTF 0.43–0.48). Each slot gets its own `--cpuset-cpus`; the cap is the number of slots.
4. **A hosted image profile.** On a GPU-less server, Gazebo renders sensors in software. Measured: the RGB-D
   camera holds every step, and the 2 ms physics step then saturates one core. The hosted image
   (`hosting/image/Dockerfile.hosted`, the released image pinned by digest + `hosted_profile.py`) removes the
   camera sensor and uses a 4 ms step. It says so in the level index and the stack's log. STACK recordings
   and their evidence are untouched; hosted sessions are labelled LIVE (hosted profile).
5. **Bot check without a third party.** The broker's own proof-of-work (HMAC-signed, expiring, single-use
   challenges). Cloudflare Turnstile stays as an option when a secret is configured.
6. **No tracking.** One-session-per-visitor uses an HMAC of the address under a salt that rotates daily and
   lives only in memory. No cookies, no storage, no access logs (tokens travel in websocket URLs).
7. **Budget guard on the host.** The broker meters the VM's own hours at the retail price. At the hard monthly
   cap it closes and **deallocates the VM** through Azure's API with the VM's managed identity: a guest
   shutdown would not stop compute billing. The identity's only role is deallocate-self. Backstops: a
   nightly auto-shutdown and an Azure budget alert.
8. **Honest fallback.** When the service is full, closed, over budget or unreachable, the site runs the
   MODEL with the banner "Real ROS 2 is busy; you're in the browser model".

## Consequences

- One script (`hosting/infra/deploy.sh plan|apply|verify|destroy`) creates and destroys everything in one
  resource group; `plan` creates nothing and is what V6.1 ran.
- Hosted physics differs from the recordings (4 ms step, no camera). That is labelled, not hidden.
- Capacity is small (sessions per VM are measured in HOSTING.md), so the queue and the fallback are the
  normal experience at busy times, not an error.
- The broker runs with Docker access, which is root-equivalent on the VM. It is small, never passes visitor
  input into docker arguments (session ids are its own tokens), and runs under systemd hardening.

## Alternatives considered

- **Visitor-side Docker (today's LIVE):** kept under Advanced; fails the no-install goal.
- **A GPU VM:** removes software rendering, but the student subscription has no GPU quota; cost is far higher.
- **Oracle Cloud Always Free (Arm) and Hetzner Cloud:** compared in HOSTING.md §Alternatives.
- **Kubernetes or a managed container service:** more moving parts and cost than one VM needs at this scale.
