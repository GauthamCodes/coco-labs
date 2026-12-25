// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: what each colour means where COCO is looked into, and in every recording. The same as on every plan of the site
 * (src/design/brush.ts): orange is where COCO goes, blue is what it knows or believes, and COCO itself, walls and words
 * have the colour of the text. A plan is dark, because something runs; in 3D the world stands on the pale stage.
 */
import { ALARM } from '../../design/brush';
import type { CameraMode } from './scene3d';

export interface Palette {
  background: string; free: string; occupied: string; unknown: string;
  /** the search: next to check, checked, and the path it found */
  frontier: string; closed: string; closedAlpha: number; path: string;
  lidar: string; lidarAlpha: number;
  /** COCO where it really is, solid; where it believes it is, an outline */
  robot: string; believed: string;
  /** the circle the planner keeps clear */
  footprint: string; goal: string; pick: string;
  particles: string; particlesAlpha: number; estimate: string; covariance: string; covarianceAlpha: number; odometry: string;
  mapFree: string; mapOccupied: string; landmark: string; landmarkAlpha: number; graphNode: string; graphEdge: string; graphLoop: string;
  candidate: string; candidateAlpha: number; rejected: string; rejectedAlpha: number; chosen: string; lookahead: string; localWindow: string;
  belief: string; beliefAlpha: number; detection: string; actor: string; bay: string;
}

/** From above, on a dark floor. */
export const PLAN: Palette = {
  background: '#12171B', free: '#1C2329', occupied: '#C6CFD4', unknown: '#606F79',
  frontier: '#F2C230', closed: '#3F6FD1', closedAlpha: 0.6, path: '#E6731A', lidar: '#7FA8F5', lidarAlpha: 0.5,
  robot: '#EEF2F4', believed: '#7FA8F5', footprint: '#A9B4BB', goal: '#EEF2F4', pick: '#EEF2F4',
  particles: '#7FA8F5', particlesAlpha: 0.6, estimate: '#7FA8F5', covariance: '#7FA8F5', covarianceAlpha: 0.22, odometry: '#F2C230',
  mapFree: '#29343C', mapOccupied: '#7FA8F5', landmark: '#F2C230', landmarkAlpha: 0.45, graphNode: '#A9B4BB', graphEdge: '#7FA8F5', graphLoop: '#F2C230',
  candidate: '#7FA8F5', candidateAlpha: 0.45, rejected: ALARM, rejectedAlpha: 0.6, chosen: '#E6731A', lookahead: '#F2C230', localWindow: '#A9B4BB',
  belief: '#7FA8F5', beliefAlpha: 0.55, detection: '#F2C230', actor: '#A9B4BB', bay: '#74818A',
};
/** In 3D, on the pale stage. */
export const STAGE: Palette = {
  ...PLAN,
  background: '#E9EDEF', free: '#D3DADD', occupied: '#98A4AB', unknown: '#C3CBD0', frontier: '#D9A400', closed: '#2A5FCB', closedAlpha: 0.4,
  lidar: '#2A5FCB', robot: '#14191D', believed: '#2A5FCB', footprint: '#4A555D', goal: '#14191D', pick: '#14191D', particles: '#2A5FCB', estimate: '#2A5FCB', covariance: '#2A5FCB',
  odometry: '#A87B00', mapFree: '#DDE3E6', mapOccupied: '#2A5FCB', landmark: '#A87B00', graphNode: '#4A555D', graphEdge: '#2A5FCB', graphLoop: '#A87B00', candidate: '#2A5FCB',
  lookahead: '#A87B00', localWindow: '#4A555D', belief: '#2A5FCB', detection: '#A87B00', actor: '#4A555D', bay: '#4A555D',
};
export const paletteFor = (camera: CameraMode): Palette => (camera === 'topdown' ? PLAN : STAGE);

/** The order in which a search looked at the squares, first to last: one blue, from deep to pale. */
export const ORDER = ['#1D3A78', '#2F5BB0', '#4F82DB', '#8DB2F2', '#DCE8FC'] as const;
/** The light over the stage in 3D, and what the hall is made of. */
export const HALL = { sky: '#FFFFFF', ground: '#B4BDC2', light: '#FFFFFF', ambient: 1.35, key: 1.7, floor: '#C9D0D4', walls: '#A3AEB4' } as const;
