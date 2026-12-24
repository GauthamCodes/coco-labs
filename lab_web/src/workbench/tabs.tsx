// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** Research's tools: where each one is and what it is for (V9: one index with a line each, in place of a row of tabs). */
export type Tab = 'studio' | 'experiments' | 'benchmarks' | 'leaderboard' | 'gap' | 'recordings' | 'datasets' | 'editor' | 'fleet' | 'compare';
export interface Tool { id: Tab; label: string; href: string; says: string }

export const TOOLS: { title: string; tools: Tool[] }[] = [
  { title: 'Try things out', tools: [
    { id: 'studio', label: 'Algorithm Studio', href: '?view=workbench&tab=studio', says: 'Write a planner or a controller in Python and test it against COCO’s own.' },
    { id: 'compare', label: 'Compare', href: '?view=compare', says: 'Watch up to four methods work on the same route, side by side.' },
    { id: 'editor', label: 'World editor', href: '?view=workbench&tab=editor', says: 'Draw a floor with walls and shelves, then plan or drive on it.' },
    { id: 'fleet', label: 'Fleet', href: '?view=workbench&tab=fleet', says: 'Send several COCOs through the Depot together and see who has to wait.' },
  ] },
  { title: 'Look things up', tools: [
    { id: 'benchmarks', label: 'Benchmarks', href: '?view=workbench&tab=benchmarks', says: 'The fixed sets of routes every method is measured on.' },
    { id: 'leaderboard', label: 'Leaderboard', href: '?view=workbench&tab=leaderboard', says: 'How every method did on the fixed sets of routes, and how to add yours.' },
    { id: 'gap', label: 'Model vs ROS 2', href: '?view=workbench&tab=gap', says: 'The same routes in the browser model and in ROS 2 with Gazebo.' },
    { id: 'recordings', label: 'Recordings', href: '?view=research', says: 'Drives recorded from ROS 2 in Gazebo, to replay step by step.' },
    { id: 'datasets', label: 'Datasets', href: '?view=workbench&tab=datasets', says: 'The results and the recordings as files you can download.' },
  ] },
];
const EXPERIMENTS: Tool = { id: 'experiments', label: 'Experiments', href: '?view=workbench&tab=experiments', says: 'Choose a floor, the methods and the routes, and run them all in your browser.' };
export const TABS: Tool[] = [EXPERIMENTS, ...TOOLS.flatMap((g) => g.tools)];
