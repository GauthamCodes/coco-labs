# Drive's new look on COCO's real ROS 2 software, 31 December 2026

Evidence class: LIVE. COCO's own ROS 2 stack (Jazzy, Nav2, the arbiter, the two gateways) in Gazebo Harmonic on the maintainer's laptop, started with
`docker/coco-ros2/entrypoint.sh --level depot` without Docker, on mains power, 02:36 to 02:52. The page is the built site of `integrate/overnight` of that hour, in Chromium on
the Intel chip; the phone is emulated. Distances are Gazebo's own; its telemetry comes five times a second, so no time can be finer than 0.2 s. The simulation ran at 0.5 to 0.6 of
real time: this laptop simulated and drew the page at once.

- `live_side.json`, on its side, by finger ([picture](phone.jpg)): STOP with a second finger, the stick still pushed: on after 0.10 s, 10 cm further, then no movement at all. A try before it: 0.21 s and 5 cm.
- `live_drive.json`, with keys: Nav2 reached all four goals, 10 to 35 cm from the place that was clicked. STOP while Nav2 drives, with W held from the same moment, and with Pause open: on after 0.11 to
  0.21 s, 3 to 5 cm further, then no movement. Taking over by hand, a cart in Gazebo and going back to the model work.
- `live_stop_cases.json`, what this version repaired: the page made to stand still for 2.5 and 4.5 s right after STOP, W held all the while: STOP stays on, and only `stop` was sent. STOP let go and pressed again
  60, 120 and 250 ms later: on. Let go, and W 40 and 120 ms later: COCO drives. Pause says what goes on in Gazebo, stopped or not.
- `live_connected.json`: the moment after connecting, which the page "Real ROS 2" shows as its third step.
