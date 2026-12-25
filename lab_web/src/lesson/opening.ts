// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the picture that opens each chapter (public/learn, from tools/v10/moments.py): what is on it, and what its colours say, in numbers. The contents show it with
 * a short key, the chapter with its legend. test/v10_learn.test.ts holds the numbers to the data the pictures were made from (tools/v10/moments.json).
 */
import type { ChapterId } from './chapters';

export interface Opening {
  alt: string;
  /** what a colour stands for */
  colour: string;
  /** the ends of the scale, blue first, and what stands between them on the legend (where: 0 to 1) */
  from: string; to: string; between?: readonly { name: string; at: number }[];
  /** what else is drawn */
  also?: string;
}

export const OPENING: Readonly<Record<ChapterId, Opening>> = {
  'two-wheels': { alt: 'COCO from behind, after an S-shaped drive. The tracks of its left and its right wheels lie on the floor, and in each bend the inner track is green and the outer one red.', colour: 'How fast the wheel rolled', from: '0', to: '0.4 m/s', between: [{ name: '0.2', at: 0.5 }] },
  laser: { alt: 'COCO between two racks from above. The beams of its laser end at the racks beside it and at a forklift ahead.', colour: 'How far the laser measured', from: '5 m', to: '1 m', between: [{ name: '3 m', at: 0.3174 }, { name: '2 m', at: 0.5693 }] },
  'chicken-and-egg': { alt: 'The warehouse from above, its walls cut open. The part of the floor that COCO has seen is covered with blue squares, with red ones where it met something.', colour: 'How sure COCO is of a wall', from: '0 %', to: '100 %', between: [{ name: '50 %', at: 0.5 }] },
  'drift-and-kidnap': { alt: 'COCO between two racks. Four hundred small arrows lie on the floor around it, red where they fit what its laser sees, green where they fit badly.', colour: 'How well a guess fits, the best being 1', from: '0.2', to: '1', between: [{ name: '0.6', at: 0.49 }] },
  'astar-vs-dijkstra': { alt: 'The warehouse from above, its walls cut open. Nearly the whole floor is covered with squares, blue at the start and red far away, and a white path leads into the racks.', colour: 'How far a square is from the start', from: '0 m', to: '32 m', between: [{ name: '10 m', at: 10 / 32 }, { name: '20 m', at: 20 / 32 }] },
  'why-paths-keep-distance': { alt: 'COCO in an aisle. Along the foot of both racks lie rows of squares, red next to the rack, then yellow, green and blue.', colour: 'What a square costs', from: '0', to: '252', between: [{ name: '126', at: 0.5 }] },
  'what-controllers-optimise': { alt: 'COCO from the front. More than a hundred short ways fan out ahead of it, from blue to red, and one of them is white.', colour: 'What each way would cost', from: '2.0', to: '1.1', also: 'White is the one COCO took.' },
  'replan-or-repair': { alt: 'A pallet stands across the aisle. The old path runs into it. Coloured squares lie along the old and the new path, and the new one leads round the pallet.', colour: 'In which order the repair checked them', from: 'first', to: '1,159th', also: 'Orange is the new path.' },
  'stop-wins': { alt: 'COCO waits before a forklift lane, beside a person. Outlines on the floor show where the forklift will be next, across the crossing.', colour: 'Where they will be', from: 'in 4 s', to: 'now', between: [{ name: '2 s', at: 0.5 }] },
  'which-bay-first': { alt: 'Four blocks of light stand in front of the racks, the more likely the rod is there, the higher and redder. COCO’s orange path leads to the highest first.', colour: 'How likely the rod is there', from: '0 %', to: '40 %', between: [{ name: '20 %', at: 0.5 }] },
  grasping: { alt: 'COCO’s open gripper from close by. On the floor below it lies a small patch of coloured squares, red in the middle. A blue can stands a little further on.', colour: 'How far off the can may stand', from: '20 mm', to: '0', between: [{ name: '10 mm', at: 0.5 }] },
  fleet: { alt: 'Two COCOs nose to nose in an aisle. Their two planned paths run side by side, and where the robots stand both have the same green.', colour: 'When the robot will be there', from: 'first move', to: 'tenth' },
  'read-a-recording': { alt: 'COCO stands still at the end of a wall. Its track behind it runs from blue to green, and the ring around it is red.', colour: 'When COCO was there', from: '0 s', to: '23 s', between: [{ name: '10 s', at: 10 / 23.2 }], also: 'White is the path it was to drive.' },
  'topics-and-frames': { alt: 'COCO with red, green and blue axes on its body and on its laser. The laser’s beams run out to pallets and walls.', colour: 'How far the laser measured', from: '5 m', to: '1 m', between: [{ name: '3 m', at: 0.3174 }, { name: '2 m', at: 0.5693 }], also: 'Red is ahead, green left, blue up.' },
};
