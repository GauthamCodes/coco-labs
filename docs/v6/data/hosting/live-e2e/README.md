# Real ROS 2 from the live website (2026-12-13 UTC)

Gautham accepted RTF 0.81 and chose the method that consumes least (on demand). After #94 was deployed, the host
was opened (`deploy.sh open`), moved to main 9fe9a311 (`deploy.sh update`, which revoked the security result),
and verified again on the VM: **15/15** on the real session network (host_service BLOCKED).

## The live site, end to end (`browser.json`, `browser-1.jpg`, `browser-2.jpg`; run at 2026-12-13T21:43:11.594Z)

`lab_web/tools/v6/hosted_e2e.mjs https://gauthamcodes.github.io/coco-labs/ … https://coco-ros2.malaysiawest.cloudapp.azure.com`
(Chromium, RTX 4050, this laptop over the internet):
- Play from `?live=hosted`: proof of work in the page (about 1.3 s), "Starting Gazebo and Nav2 for you…",
  Connecting, then **LIVE · ROS 2 in Gazebo at 69.3 s** from the click.
- **Driving: W held 2 s moved COCO 0.874 m** in the map frame, read from the stack's own telemetry on the gateway
  socket (22.999, 6.000 → 23.874, 5.990). `browser-1.jpg` shows the stack's scan, the arbiter's
  "passing teleop" and /odom.
- A second visitor from the same address was refused in words ("one per address") and kept the browser model.
- Disconnect ended the session at the broker (DELETE). No page errors.

Not every run went straight to LIVE: the first run after the update stopped at "connected to the bridge; waiting
for COCO's pose" for its 300 s window; the next three reached LIVE in 64.5–69.9 s. That first run is unexplained
(the first session after a boot and a verify); a direct probe right after it received /tf, /odom, /scan and
/amcl_pose through the proxy.

## On demand: the host switched itself off (`idle-close-watch.txt`)

The last session ended at about 21:44 UTC. Azure reported the VM running at 22:04:20 and **deallocated at
22:04:51**: the broker's idle close (`idle_close_s` 1200) deallocated it through its deallocate-only identity,
with nobody touching it.

## Found and fixed while doing this

- `deploy.sh` `open`, `close` and `update` only printed their commands (the run helper executed for
  apply, destroy and verify only); `update`'s last step tripped on git's ownership check.
- With the host off, the status page and Play waited for the browser's TCP timeout ("Checking the session
  server…" for tens of seconds): the first request now gives up after 8 s and says the host is switched off.
- This network changed its public address again (192.140.152.80); the owner-only SSH rule now lists three.
