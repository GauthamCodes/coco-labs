// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** What Compare shows when a lesson opens it: the family and the algorithms, from the lesson's lens (moved
 *  unchanged out of Tours.tsx in V6.4, so the Learners' path can be tested against it). */
export type PresetFamily = 'global' | 'control' | 'localise';
export function lessonPreset(id: string, lens: string): { family: PresetFamily; names: string[] } {
  return {
    family: lens === 'move' ? 'control' : lens === 'localise' ? 'localise' : 'global',
    names: lens === 'move' ? ['dwa', 'rpp'] : lens === 'localise' ? ['mcl', 'mcl_augmented'] : id === 'world-changes' ? ['astar', 'dstar_lite'] : ['astar', 'dijkstra'],
  };
}
