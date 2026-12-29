// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
import { addGoal, addSolid, addWall, newLevel, setStart, type Level } from './model';

export const LEVEL_TEMPLATES = ['Empty room', 'Corridor', 'Warehouse aisle', 'Maze'] as const;
type Template = typeof LEVEL_TEMPLATES[number];

export function levelTemplate(title: Template): Level {
  let level: Level = { ...newLevel(), title };
  if (title === 'Empty room') return newLevel();
  if (title === 'Corridor') {
    level = addWall(level, [0.5, 3], [11.5, 3])!;
    level = addWall(level, [0.5, 6], [11.5, 6])!;
    return addGoal(setStart(level, [1.5, 4.5]), [10.5, 4.5])!;
  }
  if (title === 'Warehouse aisle') {
    const centres: [number, number][] = [[3, 2.5], [8, 2.5], [3, 6.5], [8, 6.5]];
    for (const point of centres) level = addSolid(level, 'rack', point)!;
    return addGoal(setStart(level, [1.5, 4.5]), [10.5, 4.5])!;
  }
  level = addWall(level, [4, 0.5], [4, 6.5])!;
  level = addWall(level, [8, 2.5], [8, 8.5])!;
  return addGoal(level, [10.5, 7.5])!;
}
