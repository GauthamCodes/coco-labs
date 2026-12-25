# The smaller site on COCO's real ROS 2 software, 2026-12-25

Evidence class: LIVE. The same stack as in [the folder above](../README.md), started again on the maintainer's laptop, and the built smaller site
(`v9/smaller`, after the fresh reader's round) in Chromium on the Intel graphics chip, on mains power (performance profile). The phone is emulated.
`lab_web/tools/v9/live_shots.mjs` made these files, and the picture of step 3 on Run real ROS 2.

An upright phone: a finger on the stick for 2.2 s drove COCO 0.62 m; a second finger on STOP took hold after 0.10 s, COCO rolled on 0.085 m and then
did not move, although the first finger still pushed the stick.

With the keys (`live_drive.json`): Nav2 reached all four goals, 0.18 to 0.36 m from the place asked for. STOP while Nav2 drove: 0.21 s after
the space bar, 0.10 s with Pause open; COCO rolled on 4 and 6 cm and then stood still. Taking over by hand ended Nav2's goal and the page said so.
A cart was put into Gazebo and stood upright. After disconnecting, the page was back on the browser model.
