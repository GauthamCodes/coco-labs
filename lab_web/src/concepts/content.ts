// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import type { Concept } from './model';

export const CONCEPTS: Record<Concept | 'ros2', {
  title: string; area: string; intro: string; game: string; gameName: string; lesson: string;
  ros: string; evidence?: { url: string; label: string }; question?: string; experiment?: string; gamePath?: string;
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
  maps: {
    title: 'How does a robot turn scans into a map?', area: 'Maps and costmaps',
    intro: 'Take a few scans and watch the empty map fill in. Then drag an obstacle to see how the robot leaves room around it.',
    game: 'fog_scout', gameName: 'Fog Scout', lesson: 'log-odds',
    ros: 'Nav2 uses layers for walls, obstacles and the buffer around them. slam_toolbox builds a separate map from scans and position estimates.',
    evidence: { url: '?view=learn&lesson=why-paths-keep-distance&step=ros2', label: 'Read the measured costmap comparison' },
    experiment: '?view=learn&lesson=log-odds&step=try',
  },
  control: {
    title: 'How does a robot steer along a path?', area: 'Robot control',
    intro: 'Change the steering method. See what it aims for and which moves it checks, or try tuning a simple position controller.',
    game: 'free&world=depot', gameName: 'Free Drive', lesson: 'choose-lookahead',
    ros: 'Nav2 can use Pure Pursuit to track a point ahead on the path, or DWB to compare possible moves. The PID chart uses a separate teaching model.',
    evidence: { url: '?view=learn&lesson=choose-lookahead&step=ros2', label: 'See the recorded Nav2 steering comparison' },
    question: 'corner-time',
  },
  dynamic: {
    title: 'What happens when a forklift crosses the route?', area: 'Dynamic obstacles',
    intro: 'Send the robot across the forklift lane. Change the safety rule and see who yields and when the robot finds another route.',
    game: 'rush_hour', gameName: 'Rush Hour', lesson: 'stop-wins',
    ros: 'The COCO stack has a separate stop rule between navigation and the drive motors. The model forklift’s stopping rule is a COCO Lab simulation.',
    evidence: { url: '?view=learn&lesson=stop-wins&step=ros2', label: 'See the recorded stop and drive checks' },
    question: 'forklift-contacts',
  },
  exploration: {
    title: 'Where does a robot go when the map is blank?', area: 'Exploration and SLAM',
    intro: 'Send the robot to the edge of the map it knows. Its next scan can turn part of the dark map into a place it can reach.',
    game: 'fog_scout', gameName: 'Fog Scout', lesson: 'chicken-and-egg',
    ros: 'slam_toolbox combines scans with position estimates and can correct the map when it recognises a place. Here the scanner uses known poses so you can see how the choice of destination changes the map.',
    evidence: { url: '?view=learn&lesson=chicken-and-egg&step=ros2', label: 'See the recorded mapping results' },
    experiment: '?view=compare&tour=build-a-map',
  },
  grasping: {
    title: 'Why can the robot pick up some objects and refuse others?', area: 'Grasp Assist',
    intro: 'Choose an object or move it in and out of the gripper window. The model checks whether the fingers and magnet could hold it.',
    game: 'fetch_colour&colour=red', gameName: 'Fetch by Colour', lesson: 'goal-tolerance',
    ros: 'The COCO stack uses MoveIt for the arm. The model checks the same gripper limits used for the target objects and solves the arm’s joint angles.',
    evidence: { url: '?view=play&game=fetch_colour&race=nav2', label: 'Compare a pickup route with the recorded Nav2 drive' },
    experiment: '?view=workbench&tab=benchmarks#colour-fetch-4',
  },
  multirobot: {
    title: 'How can two robots get past each other in a narrow aisle?', area: 'Working in a fleet',
    intro: 'Ask two robots to swap places. Change how they plan together to see what frees them when each waits for the other.',
    game: 'free&world=depot', gamePath: '?view=workbench&tab=fleet', gameName: 'Fleet Free Drive', lesson: 'replan-or-repair',
    ros: 'ROS 2 keeps each robot’s frames and messages under its own name. The fleet comparisons in COCO Lab use the browser model.',
    question: 'fleet-deadlocks',
  },
  ros2: {
    title: 'How do the parts of a ROS 2 robot talk to each other?', area: 'ROS 2 basics',
    intro: 'Follow the route a laser scan takes from the sensor to the map, the path planner and the drive controller.',
    game: 'free&world=depot', gameName: 'Free Drive', lesson: 'topics-and-frames',
    ros: 'Open the live connection to see messages from the ROS 2 process on your computer. The guided view uses the same panel that checks whether the bridge is connected.',
    evidence: { url: '?view=learn&lesson=topics-and-frames&step=ros2', label: 'Read the ROS 2 frame and recording evidence' },
    question: 'depot-search',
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
