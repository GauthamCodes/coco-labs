**Open it: https://gauthamcodes.github.io/coco-labs/**

COCO is a simulated warehouse robot that you can drive in your browser. There is nothing to install.

- **Drive** it through a dark warehouse and see what its laser measures, in colour. Send it somewhere, or try one of three challenges.
- **Learn** how it finds its way, in a book of 14 short chapters with something to try in each.
- **Build**: take COCO apart, change a number in its file, or look at a robot of your own.
- **Research**: seven questions about planning, steering, knowing where COCO is, and several robots at once, answered by runs that your browser can repeat exactly.
- **Real ROS 2**: COCO's own software in the Gazebo simulator, on a computer that GitHub lends you, free within its monthly hours.

New in 8.0: the whole site is the simulator. You are in the warehouse as soon as the page is there, and its colours come from what the robot measures and computes. There is less to choose from. After ten seconds of reading COCO moves 0.2 s after you press, where it took 6.8 s (measured on a laptop, drawn without its graphics chip, in a window the size of a phone's, on 10 Mbit/s). On a phone one drives sideways; Gautham tried that on his own: the screen turns, driving is smooth, and it goes back upright. And with real ROS 2, nothing that drives in the same moment as STOP can undo it any more.

Still not good: whoever comes by a link straight into a drive sees the warehouse after 2 s, but can drive only after 7.3 s on that line. On GitHub's free computer real ROS 2 runs at about half of real time; with the new look it was tried on a laptop only. The browser model is not ROS 2: with the same planning code they agree on 77 of 80 routes, but in driving only on 25 to 39 of 70. Nobody who is new to the site has tried it yet.

[Everything that changed](https://github.com/GauthamCodes/coco-labs/blob/v8.0.0/CHANGELOG.md) · [User guide](https://github.com/GauthamCodes/coco-labs/blob/v8.0.0/docs/guide/README.md) · Nobody has built COCO: all of this is simulation.

<!-- v8.0.1, 27 December 2026: "77 of 80" and "25 to 39 of 70" compare routes that ROS 2's map does not have. Right: docs/v8.0.1/data/ros2_ends.txt -->
