// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.4: "How algorithms move the robot", the Learners' path. It builds nothing new: each step opens the
 * existing Compare (same map, start, goal and seed; one thing changed) through an existing lesson preset,
 * points to the recorded-Stack tour that tells the real story, and to the Concepts playground. The captions
 * explain what each algorithm does, in plain words; they make no measured claim (the tours carry those, with
 * their evidence).
 */

export type StepId = 'planner' | 'controller' | 'parameter' | 'localiser';

export interface PathStep {
  id: StepId;
  /** what changes, in one line */
  title: string;
  question: string;
  /** the two (or more) things being compared, with Compare's own names */
  compares: [string, string];
  /** the lesson preset Compare opens with (generated/missions.json id) */
  lesson: string;
  /** the recorded-Stack tour (tours/stories.json id) */
  story: string;
  /** the Concepts playground topic */
  concept: string;
  /** why the robot moves differently */
  why: string;
  watch: string[];
  core: boolean;
}

export const PATH: PathStep[] = [
  {
    id: 'planner', core: true, title: 'Same start and goal, a different planner',
    question: 'Two planners, one map. Do they find the same path, and how much work does each do?',
    compares: ['astar', 'dijkstra'], lesson: 'find-a-path', story: 'story-astar', concept: 'planning',
    why: 'Both search the same costmap from the same start to the same goal. Dijkstra grows its search evenly in every '
      + 'direction until it reaches the goal. A* adds a guess of the distance still to go, so it searches towards the goal '
      + 'first. The path can come out the same while the work done is very different.',
    watch: ['the explored cells spreading out', 'where the two paths differ, if they do', 'how many cells each expanded'],
  },
  {
    id: 'controller', core: true, title: 'Same path, a different controller',
    question: 'The plan is fixed. Who decides what the wheels do, and why do the two robots drive differently?',
    compares: ['dwa', 'rpp'], lesson: 'avoid-things', story: 'story-hairpin', concept: 'control',
    why: 'The global path is the same line; the controller turns it into wheel speeds many times a second. A DWA-style '
      + 'sampler tries many short arcs and scores each one for clearance, progress and heading. Pure pursuit steers '
      + 'towards a point a fixed distance ahead on the path. Near obstacles and in tight turns they choose differently.',
    watch: ['the arcs the sampler considers', 'the look-ahead point pure pursuit chases', 'speed in the tight turn'],
  },
  {
    id: 'parameter', core: true, title: 'Same planner, a different parameter',
    question: 'Change one number. Does the robot now keep further from the walls, or does something else change?',
    compares: ['astar', 'dijkstra'], lesson: 'find-a-path', story: 'story-44mm', concept: 'maps',
    why: 'Two numbers shape the costmap. The robot radius marks where the robot cannot fit at all: if that band closes a '
      + 'gap, no planner can use it. The inflation radius only adds cost: it spreads a penalty further out from every wall, '
      + 'so the planner weighs a shorter route against staying in cheaper cells. Open the controls and move "Inflation '
      + 'radius": the map, start and goal stay the same. The path, its cost and the work done change, but not always in the '
      + 'direction you expect, so check the numbers under each robot.',
    watch: ['the orange cost band around walls', 'the cost and expansions under each robot', 'whether the path moves at all'],
  },
  {
    id: 'localiser', core: false, title: 'Same localiser, with and without recovery',
    question: 'The wheels and the LiDAR disagree. Can the robot work out where it is again once it is lost?',
    compares: ['mcl', 'mcl_augmented'], lesson: 'where-it-is', story: 'story-run15', concept: 'localisation',
    why: 'Both are particle filters (MCL): many guesses of where the robot is, and the ones that match the scan survive. '
      + 'The second one also injects a few fresh random guesses when the scan stops matching, so it can find the robot '
      + 'again after losing it; the first can only refine the guesses it already has.',
    watch: ['the particle cloud shrinking or splitting', 'the estimate against the true pose'],
  },
];

/** Compare opened on this step: the lesson's preset, plus `path=` so Compare shows this step's caption. */
export const compareHref = (s: PathStep) => `?view=compare&tour=${s.lesson}&path=${s.id}`;
export const storyHref = (s: PathStep) => `?view=compare&tour=${s.story}&path=${s.id}`;
export const conceptHref = (s: PathStep) => `?view=concepts&topic=${s.concept}`;
export const stepOf = (id: string | null) => PATH.find((s) => s.id === id) ?? null;
export const nextStep = (s: PathStep) => PATH[PATH.indexOf(s) + 1] ?? null;
