// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type { Concept } from './model';

export const CONCEPTS: Record<Concept, {
  title: string; area: string; intro: string; game: string; gameName: string; lesson: string;
  ros: string; evidence?: { url: string; label: string }; question: string;
}> = {
  motion: {
    title: 'How do two wheels steer a robot?', area: 'Robot motion',
    intro: 'Slow the right wheel. Watch which way the robot turns and where its wheel readings say it went.',
    game: 'free&world=depot', gameName: 'Free Drive', lesson: 'drift-and-kidnap',
    ros: 'In ROS 2, the drive controller turns speed and steering commands into wheel commands. Wheel readings give the robot a running position estimate.',
    evidence: { url: '?view=learn&lesson=drift-and-kidnap&step=ros2', label: 'See COCO’s odometry and localisation evidence' },
    question: 'position-error',
  },
  sensing: {
    title: 'What can a robot see with a laser?', area: 'Sensing',
    intro: 'Turn the robot to sweep the room. Compare where each beam really hits with the distance the robot reads.',
    game: 'fog_scout', gameName: 'Fog Scout', lesson: 'topics-and-frames',
    ros: 'ROS 2 reports one distance for each beam in a LaserScan message. The full COCO stack sends simulated LiDAR scans on /scan in Gazebo.',
    evidence: { url: '?view=learn&lesson=topics-and-frames&step=ros2', label: 'See COCO’s ROS 2 messages and frame evidence' },
    question: 'position-error',
  },
  planning: {
    title: 'How does a robot find a way around a wall?', area: 'Path planning',
    intro: 'Switch the search method. Watch the places it checks before it draws a route. Draw a wall or move the goal to try it again.',
    game: 'free&world=depot', gameName: 'Free Drive', lesson: 'astar-vs-dijkstra',
    ros: 'Nav2’s planner finds a route across a map. The ROS 2 stack has a choice of planners, including Theta*. The recorded test uses a fuller model of the robot and warehouse.',
    evidence: { url: '?view=learn&lesson=astar-vs-dijkstra&step=ros2', label: 'See the COCO Nav2 planning evidence' },
    question: 'any-angle',
  },
  localisation: {
    title: 'How does a robot know where it is?', area: 'Localisation',
    intro: 'Give the robot another laser scan. Compare a cloud of possible positions with a filter that tracks a single best guess.',
    game: 'lost_found', gameName: 'Lost & Found', lesson: 'drift-and-kidnap',
    ros: 'Nav2’s AMCL uses many position guesses and scores how well each matches the laser scan. These two model filters use the same scan and wheel readings in this room.',
    evidence: { url: '?view=learn&lesson=drift-and-kidnap&step=ros2', label: 'See how AMCL is set up in the COCO stack' },
    question: 'position-error',
  },
};
