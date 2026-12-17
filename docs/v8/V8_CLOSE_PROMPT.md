# COCO Lab V8 close (Gautham, 2026-12-17: record in STATUS)

Verbatim, as Gautham sent it:

1. Release v7.1.0 now: changelog, citation, GitHub release, GHCR tag. State the speed result honestly: real Codespace 0.49–0.53 RTF while driving (target 0.8 missed), CI 0.99. Live smoke after deploy.

2. Prebuild: approved. 1 region (Southeast Asia), 1 kept version, rebuild only on devcontainer changes. Gautham is checking his billing page for a payment method himself. If GitHub shows anything that would charge rather than block, stop and ask.

3. One combined Codespace test on Gautham's account, deleted afterwards: verify the port fix from the public site (Chrome and Firefox), and measure click → driving with the prebuild. Report every stage. Record the core-hours used.

4. Contact physics at the 8 ms step: before anything with the arm or gripper is offered in LIVE, test a grasp and gripper close in Gazebo at 8 ms. If it's unstable, use 8 ms for driving-only sessions and 4 ms when manipulation is used, or keep 4 ms; report which.

5. One time-boxed speed attempt (budget: at most 3 Codespace core-hours in total, then stop and report). Profile on a real Codespace first, then try in order, measuring each:
   - lower LiDAR and costmap update rates
   - turn off Nav2 servers COCO Lab doesn't use (for example the smoother, waypoint follower, docking)
   - fewer bridge topics
   - merge or remove Python helper nodes
   Each change must keep the round gate passing. Ship what helps; record what didn't.
   Also show sim-time speed honestly in the UI ("Simulation running at 0.5× real time") so visitors aren't confused.

6. Dependabot #103: regenerate the protocol code, and merge if every check passes; otherwise close it and pin.

Then stop. Final report: release URL; prebuild size and storage used; click → driving per stage; port fix verified?; 8 ms contact result; speed attempt before → after; core-hours used; not verified; PRs, deploys, smoke.
