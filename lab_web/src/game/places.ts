// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: where a drive or a challenge begins. Each place has its picture, wide and upright (public/scene/at-…, taken by the site's own renderer), and what COCO's
 * model holds there (at-….json, tools/v10/places.py: its own scan, people and forklifts). So the picture is there first, and the live world takes its place in the
 * same frame. Only erasable TypeScript here: Node runs this file as it is (tools/v10/scene_pictures.mjs).
 */
import type { Scene } from './render/camera';

type Pose = readonly [x: number, y: number, theta: number];
/** Where COCO stands there and which way it looks, as the worlds and the rounds of coco_lab have it (tools/test_v10_places.py holds them to it). */
export const PLACES = {
  /** the free drive of the Depot: between two racks, a forklift about to cross ahead */
  aisle: [27.5, 16.95, 0],
  /** the Depot's own start, where its small challenges begin */
  hall: [23, 6, 0],
  proving: [0, 0, 0],
  rod: [23, 6, 2.214297],
  forklifts: [20, 16.5, Math.PI / 2],
  deliver: [9.95, 6.05, 5.497787],
} as const satisfies Record<string, Pose>;
export type Place = keyof typeof PLACES;
export type Pictured = 'home' | `at-${Place}`;

/** Which of them a drive begins at. None: a world that somebody drew, and the rounds whose places nobody has taken a picture of. */
export function placeOf(d: { world: string; game: string; seed: number; activity?: string | null; custom?: unknown }): Place | null {
  if (d.custom) return null;
  if (d.game === 'fetch_colour') return 'rod';
  if (d.game === 'rush_hour') return 'forklifts';
  if (d.game === 'fetch_rush') return d.seed === 1 ? 'deliver' : null;
  return d.world === 'proving' ? 'proving' : d.activity ? 'hall' : 'aisle';
}

/** A camera (from, to: m; its lens up and down: degrees) and the shape of the picture it was set for (how much wider than high). */
interface Shot extends Scene { shape: number }
/** COCO's arm as Home shows it: raised, the gripper forward */
export const UP = [-1, -0.95] as const;
/** Home's first scene: the aisle, COCO from the side */
const HOME: { wide: Shot; tall: Shot } = {
  wide: { from: [26.781, 17.645, 0.35], to: [27.698, 17.246, 0.222], fov: 50, shape: 1.6, arm: UP }, tall: { from: [26.691, 17.538, 0.5], to: [27.5, 16.95, 0.29], fov: 66, shape: 0.75, arm: UP },
};
/** Behind COCO, looking the way it looks. */
const behind = ([x, y, th]: Pose): { wide: Shot; tall: Shot } => {
  const on = (far: number, high: number): [number, number, number] => [x + far * Math.cos(th), y + far * Math.sin(th), high];
  return { wide: { from: on(-1.15, 0.8), to: on(2.4, 0.05), fov: 55, shape: 1.6 }, tall: { from: on(-1.35, 0.95), to: on(2.2, 0.08), fov: 72, shape: 0.75 } };
};
/** Racks stand right behind COCO there: from the side, along the aisle. */
const ALONG: { wide: Shot; tall: Shot } = {
  wide: { from: [18.75, 17.15, 0.62], to: [21.6, 16.75, -0.02], fov: 55, shape: 1.6 }, tall: { from: [18.55, 17.1, 0.75], to: [21.4, 16.65, 0.0], fov: 72, shape: 0.75 },
};
export const shotsOf = (of: Pictured) => (of === 'home' ? HOME : of === 'at-forklifts' ? ALONG : behind(PLACES[of.slice(3) as Place]));
/** The page shows a picture as large as the screen and cuts off what is over; the lens follows that. */
export const shot = (of: Pictured) => (aspect: number): Scene => {
  const { shape, ...s } = shotsOf(of)[aspect <= 1 ? 'tall' : 'wide'];
  return { ...s, fov: (2 * Math.atan(Math.tan((s.fov * Math.PI) / 360) * Math.min(1, shape / aspect)) * 180) / Math.PI };
};
/** From Home's place, COCO nearer the middle: where a phone that has just been turned begins its flight. No words need room beside it there, and STOP is on the right. */
export const TURNED = (aspect: number): Scene => ({ ...shot('home')(aspect), to: [27.579, 17.043, 0.2] });
