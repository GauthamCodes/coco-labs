// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Research's tools: where each one is and what it is for (V9: one index of seven with a line each, in place of a row of tabs). */
export type Tab = 'studio' | 'experiments' | 'benchmarks' | 'leaderboard' | 'gap' | 'recordings' | 'datasets' | 'editor' | 'fleet' | 'compare' | 'inside';
/** `label`: its name, in the index and at the top of its page. `says`: what it is for, in the index. `start`: what to do there, on its page. `up`: where it is reached from, if not from the index. */
export interface Tool { id: Tab; label: string; href: string; says: string; start?: string; up?: { name: string; href: string } }

/** Every tool that has a page. */
export const TABS: readonly Tool[] = [
  { id: 'inside', label: 'Look inside COCO', href: '?view=arena', says: 'Its search, its guesses, its map and its moves, while it drives where you send it.' },
  { id: 'compare', label: 'Compare', href: '?view=compare', says: 'Watch up to four methods work on the same route, side by side.' },
  { id: 'experiments', label: 'Set up an experiment', href: '?view=workbench&tab=experiments', says: 'Choose the methods and the routes. Your browser runs them all and tells you which did better, and how certain that is.' },
  { id: 'studio', label: 'Test your own method', href: '?view=workbench&tab=studio', says: 'Write a planner or a controller in Python, and test it against COCO’s own.', start: 'Run this one first. Then change a line and see the difference.' },
  { id: 'recordings', label: 'Recordings', href: '?view=research', says: 'Drives recorded from ROS 2 in Gazebo, to replay step by step.' },
  { id: 'leaderboard', label: 'Leaderboard', href: '?view=workbench&tab=leaderboard', says: 'How every method did on the same fixed routes, and how to add one.' },
  { id: 'gap', label: 'The browser model against ROS 2', href: '?view=workbench&tab=gap', says: 'The same routes in both, and how often the two agree.' },
  // not in Research's index (Gautham, 2026-12-25): reached from the leaderboard, from chapter 12 and its question, from Drive, and from the end of Research
  { id: 'benchmarks', label: 'Benchmarks', href: '?view=workbench&tab=benchmarks', says: 'The fixed sets of routes behind the leaderboard, drawn on the floor.', start: 'The fixed sets of routes that every method is measured on.', up: { name: 'Leaderboard', href: '?view=workbench&tab=leaderboard' } },
  { id: 'fleet', label: 'A fleet of COCOs', href: '?view=workbench&tab=fleet', says: 'Send up to four robots through the Depot together and see who has to wait.', start: 'Choose a situation and two ways to plan for it. Both drive it, side by side.', up: { name: 'Research', href: '?view=workbench#rs-fleet-deadlocks' } },
  { id: 'editor', label: 'Draw a world', href: '?view=workbench&tab=editor', says: 'Put walls and shelves on a floor of your own, then plan or drive on it.', start: 'Pick a part, then draw it on the floor.', up: { name: 'Drive', href: '?view=play' } },
  { id: 'datasets', label: 'Download the data', href: '?view=workbench&tab=datasets', says: 'The results of the runs behind every answer and every set of routes, as files.' },
];
const tool = (id: Tab) => TABS.find((t) => t.id === id)!;
/** The seven that Research lists. */
export const TOOLS: readonly { title: string; tools: readonly Tool[] }[] = [
  { title: 'Try things out', tools: [tool('inside'), tool('compare'), tool('experiments'), tool('studio')] },
  { title: 'Look things up', tools: [tool('recordings'), tool('leaderboard'), tool('gap')] },
];
