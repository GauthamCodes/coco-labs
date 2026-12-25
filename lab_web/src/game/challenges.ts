// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The challenges, in one list of three (V10; Gautham, 2026-12-25: fewer choices). The Drive page shows it under the two worlds, and Pause shows it
 * while somebody drives. Each has an address that starts it at once. One with an `activity` can also begin where COCO stands
 * (activities.ts); a round starts the model again, because it has its own orders and things to carry.
 *
 * The others left the list, not the site: their addresses still open them, and All pages names them (`ALSO`).
 */
import type { ActivityId } from './activities';
import type { FetchColourId, GameKind } from './session';

export type PlayWorld = 'depot' | 'proving';
export interface Challenge {
  id: string;
  title: string;
  text: string;
  /** starts it, from wherever somebody is */
  href: string;
  activity?: ActivityId; level?: string;
  /** a round with its own orders: which, and how many things it asks for */
  round?: { game: GameKind; colour?: FetchColourId; orders: number };
  /** the worlds in which it can begin where COCO stands (`level`: one drawn in the world editor) */
  worlds: (PlayWorld | 'level')[];
  /** it reads only what a robot sends as well, so it also works while real ROS 2 is connected */
  live: boolean;
}

/** The races against the planner (coco_lab/levels; test/v9_rounds.test.ts holds the ids to them). The list starts the first. */
export const RACES = [{ id: 'warm-up', name: 'Race COCO’s planner, a short way', says: 'To the ring, against the path that A* found.' }, { id: 'into-the-room', name: 'Race COCO’s planner into the room', says: 'The same race, with the ring in a room.' }, { id: 'the-long-way', name: 'Race COCO’s planner the long way', says: 'The same race, over the longest way of the three.' }] as const;

const at = (base: string) => (q: string) => `${base}?view=play&${q}`;

export function challenges(base: string): Challenge[] {
  const to = at(base);
  return [
    { id: 'rod', title: 'Fetch a coloured rod', text: 'Pick up the red rod and bring it back, against the clock.', href: to('game=fetch_colour&colour=red'), round: { game: 'fetch_colour', colour: 'red', orders: 1 }, worlds: [], live: false },
    { id: 'forklifts', title: 'Dodge the forklifts', text: 'Take a can across their lanes. Nobody stops for COCO.', href: to('game=rush_hour'), worlds: [], live: false },
    { id: 'race', title: 'Race COCO’s planner', text: 'To the ring, against the path that A* found.', href: to(`game=free&world=proving&activity=race&level=${RACES[0].id}`), activity: 'race', level: RACES[0].id, worlds: ['proving'], live: false },
  ];
}

/** The one that COCO can also do while real ROS 2 is connected. */
export const whileLive = (base: string): Challenge => ({ id: 'park', title: 'Park precisely', text: 'Stop inside the bay, facing the arrow.', href: at(base)('game=free&world=depot&activity=park'), activity: 'park', worlds: ['depot', 'proving', 'level'], live: true });

/** What has left the list and still has its address. */
export const ALSO = (base: string): readonly { name: string; says: string; href: string }[] => {
  const to = at(base), here = (activity: ActivityId) => to(`game=free&world=depot&activity=${activity}`);
  return [
    { name: 'Which rod?', says: 'Choose the colour COCO is to fetch.', href: to('game=fetch_colour') },
    { name: 'Deliver', says: 'Fetch two things and bring each to its dock, against the clock.', href: to('game=fetch_rush&seed=1') },
    { name: 'Deliver three things', says: 'The long round.', href: to('game=fetch_rush&seed=1&mode=full') },
    { name: 'Race the recording', says: 'Deliver two things against COCO’s real ROS 2 software, recorded in Gazebo.', href: to('game=fetch_rush&seed=1&race=nav2') },
    ...RACES.slice(1).map(({ id, name, says }) => ({ name, says, href: to(`game=free&world=proving&activity=race&level=${id}`) })),
    { name: 'Where is COCO?', says: 'It was carried off. Look around, then point to the place on the map.', href: here('lost') },
    { name: 'Park precisely', says: 'Stop inside the bay, facing the arrow.', href: here('park') },
    { name: 'Follow the waypoints', says: 'Drive through five rings, in order.', href: here('waypoints') },
    { name: 'Map the world', says: 'Drive until COCO’s laser has seen 60 % of the floor.', href: here('map') },
    { name: 'Watch the safety zones', says: 'Drive close to something and see which zone it enters.', href: here('safety') },
    { name: 'Find the marker', says: 'It shows up once COCO’s laser has seen the place.', href: here('find') },
  ];
};
