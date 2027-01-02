*A draft from 25 December 2026, kept as a record: v8.0.0 went out with [V10's notes](../v10/RELEASE_NOTES.md).*

**Open it: https://gauthamcodes.github.io/coco-labs/**

COCO is a simulated warehouse robot that you can drive in your browser. There is nothing to install.

- **Drive** it through a warehouse, or send it somewhere and watch it find its way. There are six challenges.
- **Learn** how it does that, in a book of 14 short chapters with something to try in each.
- **Build**: take COCO apart, change a number in its file, or look at a robot of your own.
- **Research**: seven questions about planning and steering, answered by runs that your browser can repeat exactly.
- **Run real ROS 2**: COCO's own software in the Gazebo simulator, on a computer that GitHub lends you, free within its monthly hours.

New in 8.0: every page has one design, the lists are shorter, and the first page takes 1.4 MB. COCO no longer gets stuck beside a shelf.

Still not good: on GitHub's free computer real ROS 2 runs at about half of real time. The browser model is not ROS 2: they agree on 77 of 80 planned routes, but only on 25 to 39 of 70 drives.

[Everything that changed](https://github.com/GauthamCodes/coco-labs/blob/v8.0.0/CHANGELOG.md) · [User guide](https://github.com/GauthamCodes/coco-labs/blob/v8.0.0/docs/guide/README.md) · Nobody has built COCO: all of this is simulation.

<!-- v8.0.1, 27 December 2026: "77 of 80" and "25 to 39 of 70" compare routes that ROS 2's map does not have. Right: docs/v8.0.1/data/ros2_ends.txt -->
