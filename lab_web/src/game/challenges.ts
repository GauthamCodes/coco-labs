// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.2: every Play challenge in one list, each tied to the concept it teaches. Play's home shows the
 * chosen world's challenges; inside Free Drive the challenge sheet shows the same list. An "activity"
 * starts in place (activities.ts); a "game" is one of the existing rounds, opened by its own link
 * (nothing was removed: the full menu stays at ?view=play&list=all).
 */
import type { ActivityId } from './activities';

export type PlayWorld = 'depot' | 'proving';

export interface Challenge {
  id: string;
  title: string;
  concept: string;
  text: string;
  /** an in-world activity, or a game opened by its link */
  activity?: ActivityId;
  href?: string;
  /** the worlds it runs in (`level`: a world-editor level) */
  worlds: (PlayWorld | 'level')[];
  /** what the visitor is looking at: the browser model, or a recorded ROS 2 run in Gazebo */
  evidence: 'MODEL' | 'MODEL + STACK';
  /** with LIVE connected: the activity reads the stack's own pose and scan (not yet verified on a live stack) */
  live: boolean;
}

export function challenges(base: string): Challenge[] {
  const g = (q: string) => `${base}?view=play&${q}`;
  return [
    { id: 'park', activity: 'park', title: 'Park precisely', concept: 'Pose and tolerance', text: 'Stop in the bay, facing the arrow.', worlds: ['depot', 'proving', 'level'], evidence: 'MODEL', live: true },
    { id: 'waypoints', activity: 'waypoints', title: 'Follow the waypoints', concept: 'Waypoint following', text: 'Five rings, in order.', worlds: ['depot', 'proving', 'level'], evidence: 'MODEL', live: true },
    { id: 'map', activity: 'map', title: 'Map the world', concept: 'Mapping from a laser scan', text: 'Explore until the LiDAR has seen 60 % of the floor: fog marks the rest.', worlds: ['depot', 'proving', 'level'], evidence: 'MODEL', live: true },
    { id: 'safety', activity: 'safety', title: 'Watch the safety zones', concept: 'Collision monitor', text: "COCO's real stop, slow and limit zones, lit by the scan.", worlds: ['depot', 'proving', 'level'], evidence: 'MODEL', live: true },
    { id: 'deliver', href: g('game=fetch_rush&seed=1'), title: 'Deliver an object', concept: 'A pick-and-place mission', text: 'Fetch Rush: orders against the clock.', worlds: ['depot'], evidence: 'MODEL', live: false },
    { id: 'fetch_colour', href: g('game=fetch_colour'), title: 'Fetch a coloured rod', concept: 'Choosing a target', text: 'Pick a colour; COCO fetches that rod.', worlds: ['depot'], evidence: 'MODEL', live: false },
    { id: 'rush_hour', href: g('game=rush_hour'), title: 'Dodge the forklifts', concept: 'Moving obstacles', text: 'Carry a canister across busy lanes.', worlds: ['depot'], evidence: 'MODEL', live: false },
    { id: 'fog_scout', href: g('game=fog_scout'), title: 'Explore the dark', concept: 'Building a map', text: 'Fog Scout: map from scans, find the marker.', worlds: ['depot'], evidence: 'MODEL', live: false },
    { id: 'lost_found', href: g('game=lost_found'), title: 'Where is COCO?', concept: 'Localisation', text: 'Lost & Found: place the robot from one scan.', worlds: ['depot'], evidence: 'MODEL', live: false },
    { id: 'race', href: g('game=fetch_rush&seed=1&race=nav2'), title: 'Race Nav2', concept: 'Your driving vs a real planner', text: 'Race a recorded Nav2 run in Gazebo. Write your own planner in Studio.', worlds: ['depot'], evidence: 'MODEL + STACK', live: false },
  ];
}

export const forWorld = (all: Challenge[], world: PlayWorld | 'level') => all.filter((c) => c.worlds.includes(world));
