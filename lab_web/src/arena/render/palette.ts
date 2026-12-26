// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: what each colour means where COCO is looked into, and in every recording: the same as on every plan of the site
 * (src/design/brush.ts), dark from above and in 3D. What COCO measures or computes has the site's one scale of colours
 * (src/design/turbo.ts): searched squares, the laser, guesses, tried moves, the map it draws, how likely a bay is. They
 * have no colour here. Orange is where COCO goes, blue is where it believes it is, and COCO itself has the colour of the text.
 */
import { ALARM, css, DARK, NEXT, OVER } from '../../design/brush';

export interface Palette {
  background: string; free: string; occupied: string; unknown: string;
  /** the search: next to check, and the path it found, which lies on squares that have colours of their own */
  frontier: string; closedAlpha: number; path: string;
  lidarAlpha: number;
  /** COCO where it really is, solid; where it believes it is, an outline */
  robot: string; believed: string;
  /** the circle the planner keeps clear */
  footprint: string; goal: string; pick: string;
  particlesAlpha: number; estimate: string; covariance: string; covarianceAlpha: number; odometry: string;
  landmark: string; landmarkAlpha: number; graphNode: string; graphEdge: string; graphLoop: string;
  candidateAlpha: number; rejected: string; rejectedAlpha: number; chosen: string; given: string; lookahead: string; localWindow: string;
  beliefAlpha: number; detection: string; actor: string; bay: string;
}
/** What has the scale of colours instead of one. */
export const SCALED = ['closed', 'heatmap', 'lidar', 'particles', 'candidate', 'mapOccupied', 'belief'] as const;
export type Colour = keyof Palette | (typeof SCALED)[number];
export const scaled = (c: Colour): c is (typeof SCALED)[number] => (SCALED as readonly string[]).includes(c);

export const PLAN: Palette = {
  background: '#0B1016', free: css(DARK.free), occupied: css(DARK.wall), unknown: css(DARK.near),
  frontier: NEXT, closedAlpha: 0.86, path: OVER, lidarAlpha: 0.55,
  robot: DARK.ink, believed: DARK.known, footprint: DARK.quiet, goal: DARK.ink, pick: DARK.ink,
  particlesAlpha: 0.9, estimate: DARK.known, covariance: DARK.known, covarianceAlpha: 0.22, odometry: css(DARK.now),
  landmark: css(DARK.now), landmarkAlpha: 0.45, graphNode: DARK.quiet, graphEdge: DARK.known, graphLoop: css(DARK.now),
  candidateAlpha: 0.9, rejected: ALARM, rejectedAlpha: 0.6, chosen: OVER, given: DARK.path, lookahead: DARK.path, localWindow: DARK.quiet,
  beliefAlpha: 0.8, detection: css(DARK.now), actor: '#DFE7ED', bay: css(DARK.wall),
};
/** The light over the hall in 3D, and what it is made of. */
export const HALL = { sky: '#9FB4CC', ground: '#0B1016', light: '#FFE9CF', ambient: 0.75, key: 1.5, floor: '#2A333D', walls: '#5B6B7C' } as const;
