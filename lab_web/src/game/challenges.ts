// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * Every challenge, in one list. Drive shows it behind Pause (src/drive/Challenges.tsx). An "activity" begins where COCO
 * stands (activities.ts). A round (an address) starts the model again, because it has its own orders and things to
 * carry. V9: both kinds are in the same two worlds with the same controls; there are no games with a screen of their own.
 */
import type { ActivityId } from './activities';

export type PlayWorld = 'depot' | 'proving';
/** One of several ways to do it: another level, another colour. */
export interface Choice { id: string; name: string; href?: string; level?: string }
export interface Challenge {
  id: string;
  title: string;
  text: string;
  activity?: ActivityId;
  href?: string;
  choices?: Choice[];
  /** the worlds it is in (`level`: one drawn in the world editor) */
  worlds: (PlayWorld | 'level')[];
  /** it reads only what a robot sends as well, so it also works while real ROS 2 is connected */
  live: boolean;
}

/** The races against the planner (coco_lab/levels; test/v9_rounds.test.ts holds the ids to them). */
export const RACES = [{ id: 'warm-up', name: 'Short' }, { id: 'into-the-room', name: 'Into the room' }, { id: 'the-long-way', name: 'The long way' }] as const;

export function challenges(base: string): Challenge[] {
  const at = (q: string) => `${base}?view=play&${q}`, everywhere: Challenge['worlds'] = ['depot', 'proving', 'level'];
  return [
    { id: 'park', activity: 'park', title: 'Park precisely', text: 'Stop inside the bay, facing the arrow.', worlds: everywhere, live: true },
    { id: 'waypoints', activity: 'waypoints', title: 'Follow the waypoints', text: 'Drive through five rings, in order.', worlds: everywhere, live: true },
    { id: 'map', activity: 'map', title: 'Map the world', text: 'Drive until COCO’s laser has seen 60 % of the floor.', worlds: everywhere, live: true },
    { id: 'safety', activity: 'safety', title: 'Watch the safety zones', text: 'Drive close to something and see which zone it enters.', worlds: everywhere, live: true },
    { id: 'find', activity: 'find', title: 'Find the marker', text: 'It shows up once COCO’s laser has seen the place.', worlds: everywhere, live: true },
    { id: 'lost', activity: 'lost', title: 'Where is COCO?', text: 'It was carried off. Look around, then point to the place on the map.', worlds: everywhere, live: false },
    { id: 'race', activity: 'race', title: 'Race COCO’s planner', text: 'To the ring, against the path that A* found.', worlds: ['proving'], live: false,
      choices: RACES.map(({ id, name }) => ({ id, name, level: id })) },
    { id: 'deliver', title: 'Deliver', text: 'Fetch what is asked for and bring it to its dock, against the clock.', worlds: ['depot'], live: false,
      choices: [{ id: 'two', name: 'Two things', href: at('game=fetch_rush&seed=1') }, { id: 'three', name: 'Three things', href: at('game=fetch_rush&seed=1&mode=full') }] },
    { id: 'rod', title: 'Fetch a coloured rod', text: 'You choose the colour, COCO brings it.', worlds: ['depot'], live: false,
      choices: (['red', 'green', 'blue', 'yellow'] as const).map((c) => ({ id: c, name: `${c.charAt(0).toUpperCase()}${c.slice(1)}`, href: at(`game=fetch_colour&colour=${c}`) })) },
    { id: 'forklifts', href: at('game=rush_hour'), title: 'Dodge the forklifts', text: 'Take a canister across their lanes. Nobody stops for COCO.', worlds: ['depot'], live: false },
    { id: 'nav2', href: at('game=fetch_rush&seed=1&race=nav2'), title: 'Race the recording', text: 'Deliver two things against COCO’s real ROS 2 software, recorded in Gazebo.', worlds: ['depot'], live: false },
  ];
}
/** The first link of one that has its own round: what somebody opens who is in the other world. */
export const roundOf = (c: Challenge): string | undefined => c.href ?? c.choices?.find((x) => x.href)?.href;
