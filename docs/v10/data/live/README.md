# Drive on COCO's real ROS 2 software in the new look, 2026-12-26

Evidence class: LIVE. COCO's own ROS 2 stack (Jazzy, Nav2, the arbiter, the two gateways) in Gazebo Harmonic on the
maintainer's laptop, started as in docs/v9/data/live (`docker/coco-ros2/entrypoint.sh --level depot` without Docker), on
mains power. The page is the built site of the branch `v10/look`, in Chromium on the NVIDIA or Intel chip. The phone is
emulated. `lab_web/tools/v9/live_shots.mjs` made these files; distances are Gazebo's own.

- Held sideways, driven by finger: STOP with a second finger, the stick still pushed: on after 207 ms, 0.061 m further.
- With keys: STOP while Nav2 drives, after 209 ms and 0.033 m; with Pause open, 208 ms and 0.054 m. After STOP and after
  letting go of it COCO stood still (0 m). The telemetry comes five times a second, so no time can be finer than 0.2 s.
- Nav2 reached all four goals. Gazebo then had COCO 0.23 to 0.37 m from the place that was clicked: Nav2 stops within
  0.25 m of it by COCO's own idea of where it is, and that was 0.02 to 0.18 m off.
- Taking over by hand from Nav2 works, and so do a cart in Gazebo and going back to the model.
- The simulation ran at 0.5 to 0.6 of real time: this laptop simulated and drew the page at once.

## Again on the same day, in the final light (final_light/)

After the hall got its least light and COCO's messages changed. The same way; the live picture of Run real ROS 2 is from here.

- Held sideways, by finger: STOP with a second finger, the stick still pushed: on after 104 ms, 0.097 m further.
- With keys: STOP while Nav2 drives, after 105 ms and 0.048 m; with Pause open, 207 ms and 0.057 m. Then it stood still (0 m).
- Nav2 reached all four goals, 0.28 to 0.37 m from the place that was clicked by Gazebo's own measure.
- Taking over by hand, a cart in Gazebo and going back to the model work.

## Before the release, 27 December (release/)

After the repair of STOP: what drives in the same moment as STOP can no longer undo it ([before and after](../release/stop_race.json)). The same way, on the Intel chip.

- With keys: STOP while Nav2 drives after 209 ms and 0.030 m; with W held from the same moment 209 ms and 0.030 m; with Pause open 207 ms and 0.060 m. Then it stood still (0 m).
- Held sideways, by finger: STOP with a second finger, the stick still pushed: after 203 ms, 0.073 m further.
- Nav2 reached all four goals, 0.24 to 0.36 m from the place that was clicked by Gazebo's own measure. Taking over by hand, a cart in Gazebo and going back to the model work.
