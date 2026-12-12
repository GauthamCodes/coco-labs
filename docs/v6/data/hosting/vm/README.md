# V6.5 session host on Azure: first deployment (2026-12-12/13 UTC)

Gautham approved creating the host on 2026-12-13 ("yes you can do so"), asked for `leadscan` to be stopped and
for the credit to be checked. Everything here was measured on the real VM; nothing is estimated.

## Credit and the other project (read-only queries, before creating anything)

- Billing-profile credit (`Microsoft.Consumption/credits/balanceSummary`): current balance 65.19 USD,
  pending eligible charges −53.36 USD, **estimated balance 11.83 USD**.
- December so far by resource (Cost Management query): `leadscan` VM 4,828.93 INR, its IP 128.68 INR,
  backup storage 0.09 INR. `leadscan` was running as Standard_B4as_v2.
- `leadscan` deallocated (`az vm deallocate`); its site stops answering. Its static IP and disk still bill.

## Where it could run

- Policy "Allowed resource deployment regions": koreacentral, uaenorth, southeastasia, austriaeast,
  malaysiawest. **Central India (the V6.1 recommendation) is refused** (`RequestDisallowedByAzure`).
- Standard_F4s_v2 `az vm create --validate`: SkuNotAvailable (capacity) in malaysiawest, koreacentral,
  austriaeast, uaenorth; QuotaExceeded in southeastasia (6 regional cores, 4 still counted for `leadscan`).
- Standard_D4s_v4 and D4as_v4 validate in malaysiawest, koreacentral and austriaeast. Chosen: **D4s_v4
  (Intel) in Malaysia West, 0.216 USD/h** (retail API), the nearest allowed region to India.
- Cap set to **7 USD/month** (below the 15 approved) so that December's worst case stays inside the credit.

## The VM (`host.txt`)

Intel Xeon Platinum 8272CL, 4 vCPU (2 cores × 2 threads), 16 GB, kernel 7.0.0-1020-azure, hosted image
`coco-ros2-hosted:5.0.0-h1` built at first boot from `ghcr.io/gauthamcodes/coco-ros2@sha256:7510691f…`.
First boot (packages, 5.4 GB pull, build) finished in about 15 minutes; TLS by Caddy + Let's Encrypt worked
first time. Azure's auto-shutdown schedule does not exist in Malaysia West (`LocationNotAvailableForResourceType`),
so `coco-nightly-deallocate.timer` on the VM replaces it; `deallocate-self.txt` is the VM deallocating itself
through that unit and its deallocate-only managed identity.

## Isolation on the VM

- First run (`isolation-first-run-test-network.jsonl`): 14/15. `host_service` failed: a container reached a
  host service. The test had created its own network, whose random bridge name the host firewall (keyed on
  `br-coco`) does not cover. The broker stayed closed (the verified file was revoked within a minute; no
  session ran; the site did not point at the host).
- `probe_host.sh` (hosting/measure/): on the real session network `coco-sessions` (bridge br-coco) a
  container got **BLOCKED**; on a network built like the test's it reached the host. The test now runs on
  the real network on the VM.
- Second run (`isolation-real-network.jsonl`): **15/15**, including host_service BLOCKED, egress and DNS
  blocked, the metadata service blocked, sessions blocked from each other, non-root, no capabilities,
  read-only root, pids/memory/CPU/tmpfs limits. The test image is alpine:3.20 on the real network with the
  broker's own run arguments, not the ROS image.

## One real session, through the public API (`session-*.json`, `vm_session.py`, `vm_hold.py`)

- Proof of work 18 bits: 0.19–0.4 s on this laptop. **Time to READY: 65.5 s, 58.8 s, 61.4 s, 61.9 s.**
- The real foxglove_bridge answered over `wss://coco-ros2.malaysiawest.cloudapp.azure.com/s/<id>/bridge`
  (serverInfo); 240 s held = 47,871 messages; DELETE ended the session.
- With nobody connected a session ends after 90 s (`idle_s`), as designed.

## Real-time factor: the target is missed

`rtf-4cpu-held.txt` (`vm_rtf2.sh`: Gazebo `/stats` sim and real time, 30 s apart, a visitor connected,
not driving): **0.811, 0.814, 0.811 with all 4 vCPUs** (container at ~349 % CPU). With the V6.1 default of
3 vCPUs (cpuset 0-2) samples were lower (since start 48 s sim in 71 s real, 0.68), not measured with the
window method. Busiest processes: `gz sim` ~156 %, then platform_server, the Nav2 container, the arbiter,
odom_relay, cmd_vel_relay and foxglove_bridge (together ~160 %).

**V6.1 set RTF ≥ 0.9 as the condition for pointing the site at the host. It is not met**, and on this
subscription the remaining options are closed: F4s_v2 has no capacity in any allowed region, the v5/v6
families have 0 quota, and 8 vCPUs exceeds the 6-core regional quota. The site therefore still says hosted
sessions are not running (`HOSTED_DEPLOYED` null on main); the change that points it at this host is ready
on branch `v6/host-site` for Gautham's decision.

## Cost of this deployment

The broker's meter recorded 0.515 VM-hours (it starts after first boot; the VM ran about 0.85 h from create to
deallocate, ≈ 0.18 USD at 0.216/h). The VM is deallocated; the static IP (≈ 3.65 USD/month) and the disk
remain until `deploy.sh destroy`.
