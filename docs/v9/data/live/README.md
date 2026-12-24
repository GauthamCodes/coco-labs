# Drive on COCO's real ROS 2 software, 2026-12-24

Evidence class: LIVE. COCO's own ROS 2 stack (Jazzy, Nav2, the arbiter, the two gateways) in Gazebo Harmonic on the
maintainer's laptop, started with `docker/coco-ros2/entrypoint.sh --level depot` without Docker. The Depot was generated
from this repository and is identical to the committed record. Drive came from the development server of the branch
`v9/ros2`, in Chromium on the Intel graphics chip, on mains power (performance profile). The phone is emulated.

`lab_web/tools/v9/live_shots.mjs` made these files and the two pictures `aisle.webp` and `drive.webp` of the Run real
ROS 2 page. For `aisle.webp` it hides the controls, so that nothing in the picture looks as if it could be pressed; the
world, the laser and the route are as they were. Distances are Gazebo's own, not what the page draws.

| | upright | on its side | with keys, Nav2 driving | Nav2 driving, Pause open |
| --- | --- | --- | --- | --- |
| STOP pressed to STOP on (ms) | 208 | 105 | 106 | 206 |
| rolled on (m) | 0.085 | 0.093 | 0.054 | 0.054 |
| moved in the next 2 s (m) | 0 | 0 | 0 | 0 |

On the phone a second finger pressed STOP while the first kept the stick pushed. The telemetry comes five times a second,
so the first row cannot be finer than 0.2 s.

- Nav2 reached all four goals it was given to finish. Gazebo then had COCO 0.27 to 0.40 m from the place clicked: Nav2 stops
  within 0.25 m of it by COCO's own idea of where it is, and that was 0.08 to 0.17 m off.
- After letting go of STOP, COCO stayed where it was until it was driven or sent again (0 m in 1.5 s, twice).
- A cart appeared in Gazebo and stood upright. The page does not draw it, and it is too low for COCO's laser.
- The simulation ran at 0.4 to 0.8 of real time: this laptop simulated and drew the page at once.

Found this way and fixed in the same pull request: the page drew Nav2's old route again after STOP; it said "You are
driving" for a moment while STOP was on, or "You are watching" before the code was accepted; a closed comparison went on
drawing; the comparison went on counting after somebody took over by hand; a dark frame appeared around the whole view as
soon as a key was pressed. The laser's dots on one shelf of an aisle were hidden inside it, because COCO's idea of where it is
was some centimetres off; a dot now shows in front of what it lies in.
