**Open it: https://gauthamcodes.github.io/coco-labs/**

8.0.1 is about being right. The algorithms, the robot, the answers, the chapters and Build were held against something that is not our own code: formulas, small solvers, SciPy, ROS 2's and Gazebo's own programs. Four students who had never seen the site brought their own programs and robots, eight checkers went over the other pages, and six testers used it all in a real browser, on a desk and as on a phone. And Drive looks like a game again: a dial for the speed, buttons for the camera, the map and ROS 2 in reach of your thumbs, and Pause as a menu. Hold a phone sideways to drive.

What the site said wrong until now:

- The browser model and ROS 2 "agree on 77 of 80 planned routes and in 25 to 39 of 70 drives". Some of those routes lead onto a raised floor that ROS 2's flat map does not have. Without them, the same program finds a path in both on all 62 routes, and of 54 drives COCO finishes 50 to 54 in ROS 2 (each tried three times, two have to work) and only 21 to 38 in the browser.
- The leaderboard showed no touch of a wall for the waypoint driver. COCO's body was inside one in 227 of its 370 drives. The page now says what it counts.
- Near forklifts it is 13 touches against 6, not 20 against 8. The Kalman filter's oval holds COCO 71 times in 100, not 95. And the leaderboard put Dijkstra above A* although their paths are equal.

Repaired: in "Test your own method" one program can no longer spoil another's map, ordinary Python files load, and a mistake is told where you look. Build reads a robot's file as ROS and Gazebo do, and says where they would not. The ROS 2 package from the page was built and driven in COCO's own stack. With real ROS 2, STOP can no longer be undone by a thumb that is still on the stick. The world no longer runs too fast while you move the stick, and everything in Drive can be done by keyboard. An experiment with one route no longer hangs, and a damaged link says so.

Still not good: COCO's body can enter a wall before the model counts it, our RRT* leaves out a step, and the Kalman filter is too sure of itself. Each repair would change stored results.

[Everything that changed](https://github.com/GauthamCodes/coco-labs/blob/v8.0.1/CHANGELOG.md) · [How it was checked](https://github.com/GauthamCodes/coco-labs/blob/v8.0.1/docs/v8.0.1/STATUS.md) · Nobody has built COCO: all of this is simulation.
