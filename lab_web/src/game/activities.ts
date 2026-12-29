// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * V6.2: Play's in-world activities. Each is tied to one robotics concept and is judged here, in pure
 * functions over the tick stream (pose, speeds, contact, LiDAR ranges) the world already sends. Nothing
 * here changes the model: no input is sent, no hash moves. The same functions read a LIVE stream's ticks.
 *
 *   park       pose = position + heading; a tolerance (Nav2's goal checker has both)
 *   waypoints  following a sequence of waypoints (Nav2's FollowWaypoints)
 *   map        an occupancy map is built from what the LiDAR has seen (SLAM's mapping half)
 *   safety     COCO's real collision-monitor zones (gazebo_models/config/nav2_params.yaml), drawn from the scan
 *   find       exploring: a marker shows up once the laser has seen its place (V9; before, the game Fog Scout)
 *   lost       localisation: COCO is carried off, and the driver says where it is (V9; before, Lost & Found)
 *   race       driving against COCO's own planner on the same clock (V9; before, Play's Race the planner's ghost)
 *
 * Targets are placed from the world's occupancy grid (coco_lab.maps: FREE 0, OCCUPIED 1, UNKNOWN 2),
 * deterministically: the same world always gives the same targets.
 */

export type ActivityId = 'park' | 'waypoints' | 'map' | 'safety' | 'find' | 'lost' | 'race';
export const ACTIVITY_IDS: ActivityId[] = ['park', 'waypoints', 'map', 'safety', 'find', 'lost', 'race'];

export interface GridMap { width: number; height: number; resolution: number; origin: [number, number] }
export interface Lidar { angle_min: number; angle_max: number; samples: number; range_max: number; mount: number[] }
export interface Sample { t: number; pose: [number, number, number]; v: number; w: number; blocked: boolean }

export const ACTIVITY_INFO: Record<ActivityId, { title: string; concept: string; goal: string; learn: string }> = {
  park: {
    title: 'Park precisely', concept: 'Pose and tolerance',
    goal: 'Stop inside the bay, facing the arrow.',
    learn: 'A robot’s pose is where it is and which way it faces. COCO’s real software calls a goal reached only when both are close enough: within 25 cm and 14°. This challenge asks for 15 cm and 15°.',
  },
  waypoints: {
    title: 'Follow the waypoints', concept: 'Waypoint following',
    goal: 'Drive through the rings in order.',
    learn: 'A route is often given as waypoints. Nav2’s FollowWaypoints sends them one at a time. Each counts once the robot is close enough, in this challenge 30 cm.',
  },
  map: {
    title: 'Map the world', concept: 'Mapping from a laser scan',
    goal: 'Drive around until COCO’s laser has seen 60 % of the floor it can reach. The map stays dark where it has not looked yet.',
    learn: 'Every laser beam says: free up to here, then something solid. Add up the beams while the robot moves and you get the kind of map SLAM builds.',
  },
  safety: {
    title: 'Watch the safety zones', concept: 'Collision monitor',
    goal: 'Drive slowly towards a wall and see which zone it enters.',
    learn: 'COCO’s ROS 2 software runs Nav2’s collision monitor. When the laser finds something inside one of these zones, it slows COCO down or stops it. The zones have the sizes COCO uses. A fourth rule is not drawn, because it reaches farther the faster COCO goes: it slows COCO when it would touch something within 2 seconds.',
  },
  find: {
    title: 'Find the marker', concept: 'Exploring',
    goal: 'A marker stands somewhere on this floor. It shows up once COCO’s laser has seen the place.',
    learn: 'A robot that explores drives to the edge of its map, because what it has not seen lies behind it.',
  },
  lost: {
    title: 'Where is COCO?', concept: 'Localisation',
    goal: 'COCO was carried off, and the map does not show where to. Look around, then point to the place.',
    learn: 'You compared what you saw with the map. COCO does that with its laser, for hundreds of guesses at a time.',
  },
  race: {
    title: 'Race COCO’s planner', concept: 'Planning and following',
    goal: 'Drive to the ring. The clock starts when you do, and so does the see-through COCO.',
    learn: 'It drives the path that A* found, and no faster than you may.',
  },
};

// ---------------------------------------------------------------------------------------------------
// the grid

const FREE = 0;

/** [column, row] of the cell holding (x, y). Row 0 is the map's TOP row (coco_lab.maps: storage row-major from the top). */
export function toCell(m: GridMap, x: number, y: number): [number, number] {
  return [Math.floor((x - m.origin[0]) / m.resolution), m.height - 1 - Math.floor((y - m.origin[1]) / m.resolution)];
}
/** The map-frame centre of a cell (coco_lab.maps.OccupancyGrid.cell_centre). */
export function cellCentre(m: GridMap, c: number, r: number): [number, number] {
  return [m.origin[0] + (c + 0.5) * m.resolution, m.origin[1] + (m.height - 1 - r + 0.5) * m.resolution];
}
/** occ[r * width + c], r counted from the top; outside the map counts as occupied. */
const at = (m: GridMap, occ: ArrayLike<number>, c: number, r: number) =>
  c < 0 || r < 0 || c >= m.width || r >= m.height ? 1 : occ[r * m.width + c];

/** Every cell within `radius` (m) of (x, y) is free. */
export function clearAt(m: GridMap, occ: ArrayLike<number>, x: number, y: number, radius: number): boolean {
  const [c0, r0] = toCell(m, x, y), k = Math.ceil(radius / m.resolution);
  for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) {
    if (dc * dc + dr * dr > k * k) continue;
    if (at(m, occ, c0 + dc, r0 + dr) !== FREE) return false;
  }
  return true;
}

/**
 * The nearest place to (x, y) with room for COCO: (x, y) itself, if nothing is within `radius` of it, or the middle of a cell at most `far`
 * away; null if there is none. A goal right beside a shelf leads the model across the shelf's corner, where it hangs: 28 of 60 such drives,
 * and none of 180 to places with 20 cm of room (docs/v9/data/goals_beside_things.json).
 */
export function roomNear(m: GridMap, occ: ArrayLike<number>, x: number, y: number, radius = 0.3, far = 2): [number, number] | null {
  if (clearAt(m, occ, x, y, radius)) return [x, y];
  const [c0, r0] = toCell(m, x, y), k = Math.ceil(far / m.resolution);
  let best: [number, number] | null = null, least = far;
  for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) {
    const p = cellCentre(m, c0 + dc, r0 + dr), d = Math.hypot(p[0] - x, p[1] - y);
    if (d < least && clearAt(m, occ, p[0], p[1], radius)) { best = p; least = d; }
  }
  return best;
}

/**
 * What is said when roomNear() moved a goal `moved` metres. Up to about half a metre it is right beside the place chosen;
 * further, it may be behind a wall or in the next lane (roomNear looks 2 m round in a straight line), so the distance is said (v8.0.1 D5).
 */
export function movedWords(moved: number): string {
  if (moved <= 0.15) return 'Goal set. Press Go.';
  if (moved <= 0.5) return 'COCO has no room just there, so the goal is right beside it. Press Go.';
  return `COCO has no room there. The nearest place that has is ${moved.toFixed(1)} metres away. Press Go.`;
}

/** The cells the robot's centre can reach from (x, y) with `radius` clearance (breadth first, 4-connected). */
export function reachable(m: GridMap, occ: ArrayLike<number>, x: number, y: number, radius: number): Uint8Array {
  const ok = new Uint8Array(m.width * m.height);
  const k = Math.ceil(radius / m.resolution);
  // inflate once: a cell is open when no occupied/unknown cell lies within k cells
  const blocked = new Uint8Array(m.width * m.height);
  for (let r = 0; r < m.height; r++) for (let c = 0; c < m.width; c++) {
    if (occ[r * m.width + c] === FREE) continue;
    for (let dr = -k; dr <= k; dr++) for (let dc = -k; dc <= k; dc++) {
      if (dc * dc + dr * dr > k * k) continue;
      const cc = c + dc, rr = r + dr;
      if (cc >= 0 && rr >= 0 && cc < m.width && rr < m.height) blocked[rr * m.width + cc] = 1;
    }
  }
  const [c0, r0] = toCell(m, x, y);
  if (c0 < 0 || r0 < 0 || c0 >= m.width || r0 >= m.height) return ok;
  const q = [r0 * m.width + c0];
  ok[q[0]] = 1;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], c = i % m.width, r = (i - c) / m.width;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const cc = c + dc, rr = r + dr;
      if (cc < 0 || rr < 0 || cc >= m.width || rr >= m.height) continue;
      const j = rr * m.width + cc;
      if (ok[j] || blocked[j]) continue;
      ok[j] = 1; q.push(j);
    }
  }
  return ok;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const hyp = (a: [number, number], b: [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** COCO is moving: what starts a race's clock, and Park's */
const moves = (x: Sample) => Math.abs(x.v) > 1e-3 || Math.abs(x.w) > 1e-3;
/** COCO's centre is inside the bay's rectangle (its length along the heading to face), whichever way it faces */
export function inBay(b: { x: number; y: number; heading: number; length: number; width: number }, pose: readonly number[]): boolean {
  const dx = pose[0] - b.x, dy = pose[1] - b.y;
  return Math.abs(dx * Math.cos(b.heading) + dy * Math.sin(b.heading)) <= b.length / 2 && Math.abs(-dx * Math.sin(b.heading) + dy * Math.cos(b.heading)) <= b.width / 2;
}

// ---------------------------------------------------------------------------------------------------
// placing targets

export interface ActivitySetup {
  id: ActivityId;
  /** park: the bay's centre and the heading to face; `away`: how far the start is from it (m) */
  bay?: { x: number; y: number; heading: number; length: number; width: number; away: number };
  /** waypoints: in order */
  points?: [number, number][];
  /** map: the cells to see (index r * width + c), and the room's radius about the start */
  room?: { cells: number; radius: number };
  roomMask?: Uint8Array;
  /** find: where the marker stands */
  marker?: [number, number];
  /** lost: where COCO is put down; race: where it starts */
  from?: [number, number, number];
  /** race: the level (coco_lab/levels, generated/play/levels.json): the ring, and the planner's own drive, a pose every tenth of a second */
  race?: RaceLevel;
  /** why it could not be set up in this world (then the activity is not offered) */
  unavailable?: string;
}

export interface RaceLevel { id: string; title: string; goal: [number, number]; finish_m: number; ghost_track: [number, number, number][]; reference: { ghost: { time_s: number; path_m: number; contacts: number } } }

/** The robot's clearance used for placing targets: its radius plus a margin a person can steer within. */
const PLACE_CLEARANCE = 0.45;

/** Reachable, clear points on rings about the start, nearest ring first, then by angle: deterministic. */
function candidates(m: GridMap, occ: ArrayLike<number>, start: [number, number, number], rings: number[], reach: Uint8Array): [number, number][] {
  const out: [number, number][] = [];
  for (const d of rings) for (let k = 0; k < 24; k++) {
    const a = start[2] + (k * Math.PI) / 12;
    const x = start[0] + d * Math.cos(a), y = start[1] + d * Math.sin(a);
    const [c, r] = toCell(m, x, y);
    if (c < 0 || r < 0 || c >= m.width || r >= m.height || !reach[r * m.width + c]) continue;
    if (clearAt(m, occ, x, y, PLACE_CLEARANCE)) out.push([x, y]);
  }
  return out;
}

/** Whether the straight line between two points crosses only open floor. */
export function sees(m: GridMap, occ: ArrayLike<number>, a: readonly number[], b: readonly number[]): boolean {
  for (const [c, r] of line(...toCell(m, a[0], a[1]), ...toCell(m, b[0], b[1]))) if (at(m, occ, c, r) !== FREE) return false;
  return true;
}
/** Places to go to, half a metre apart, with `clear` metres of room around them, that `ok` accepts; and the `round`-th of them, taken from all over the floor. Always the same for the same world. */
function place(m: GridMap, reach: Uint8Array, occ: ArrayLike<number>, round: number, clear: number, ok: (p: [number, number]) => boolean): [number, number] | null {
  const step = Math.max(1, Math.round(0.5 / m.resolution)), all: [number, number][] = [];
  for (let r = step; r < m.height; r += step) for (let c = step; c < m.width; c += step) {
    const p = cellCentre(m, c, r);
    if (reach[r * m.width + c] && clearAt(m, occ, p[0], p[1], clear) && ok(p)) all.push(p);
  }
  return all.length ? all[(((round + 1) * 2654435761) >>> 0) % all.length] : null;
}

/** `round`: 0, 1, 2 … gives another place each time, for the challenges that hide something. `race`: the race's level. */
export function setupActivity(id: ActivityId, m: GridMap, occ: ArrayLike<number>, start: [number, number, number], round = 0, race?: RaceLevel): ActivitySetup {
  if (id === 'safety') return { id };
  if (id === 'race') return race ? { id, race, from: start } : { id, unavailable: 'this race is not in this world' };
  const reach = reachable(m, occ, start[0], start[1], 0.25);
  if (id === 'park') {
    const c = candidates(m, occ, start, [2.0, 2.5, 1.5, 3.0], reach);
    if (!c.length) return { id, unavailable: 'no clear bay near the start in this world' };
    // the bay faces across the line from the start: the driver has to turn, not just roll forward
    const [x, y] = c[0];
    const heading = wrap(Math.atan2(y - start[1], x - start[0]) + Math.PI / 2);
    return { id, bay: { x, y, heading, length: 0.7, width: 0.55, away: +hyp([x, y], [start[0], start[1]]).toFixed(1) } };
  }
  if (id === 'waypoints') {
    const c = candidates(m, occ, start, [1.5, 2.0, 2.5, 3.0, 3.5], reach);
    // farthest-point order from the start: spread out, each ring >= 1 m from the others
    const pts: [number, number][] = [];
    let from: [number, number] = [start[0], start[1]];
    while (pts.length < 5) {
      let best: [number, number] | null = null, bestD = -1;
      for (const p of c) {
        if (pts.some((q) => hyp(p, q) < 1.0) || hyp(p, [start[0], start[1]]) < 1.0) continue;
        const d = hyp(p, from);
        // the next ring: between 1 and 2.5 m from the last, the nearest to 1.8 m (a steady pace)
        if (d < 1.0 || d > 2.5) continue;
        const score = -Math.abs(d - 1.8);
        if (best === null || score > bestD) { best = p; bestD = score; }
      }
      if (!best) break;
      pts.push(best); from = best;
    }
    if (pts.length < 3) return { id, unavailable: 'not enough open floor near the start for a waypoint route' };
    return { id, points: pts };
  }
  if (id === 'lost') {
    // from where it is put down it must not see where it was: otherwise nobody would have to look
    // and there is room behind it for whoever looks over its shoulder
    const at = place(m, reach, occ, round, 1.1, (p) => hyp(p, [start[0], start[1]]) > 4 && !sees(m, occ, start, p));
    return at ? { id, from: [at[0], at[1], wrap((round * 2.4) + 1)] } : { id, unavailable: 'this floor is too small to get lost on' };
  }
  const marker = id === 'find' ? place(m, reach, occ, round, PLACE_CLEARANCE, (p) => { const d = hyp(p, [start[0], start[1]]); return d > 5 && d < 16 && !sees(m, occ, start, p); }) : null;
  if (id === 'find' && !marker) return { id, unavailable: 'there is no place to hide a marker on this floor' };
  // map: all the floor COCO's centre can reach (the same clearance as the targets). COCO's LiDAR and its
  // real SLAM both reach 12 m (slam_params.yaml max_laser_range), so one open hall is mapped from where
  // the robot stands; shelves and racks hide the rest, and that is what exploring is for.
  const mask = new Uint8Array(m.width * m.height);
  let cells = 0;
  for (let i = 0; i < reach.length; i++) if (reach[i]) { mask[i] = 1; cells++; }
  if (cells < 50) return { id, unavailable: 'too little open floor to map here' };
  return { id, room: { cells, radius: Infinity }, roomMask: mask, ...(marker && { marker }) };
}

// ---------------------------------------------------------------------------------------------------
// the collision monitor's zones (COCO's own configuration)

/**
 * gazebo_models/config/nav2_params.yaml, collision_monitor: PolygonStop (circle r 0.25, stop),
 * PolygonSlow (square +-0.4, slowdown_ratio 0.3), PolygonLimit (square +-0.55, linear 0.4 m/s, angular
 * 0.5 rad/s); min_points 4 each; observation source: the scan. Polygons are in base_footprint.
 * There is a fourth, FootprintApproach (time_before_collision 2 s): no zone but a limit that grows with
 * the speed, 1.2 m ahead at 0.5 m/s. So a zone is told as what it does by itself, never as COCO's speed.
 */
export const COLLISION_ZONES = {
  source: 'gazebo_models/config/nav2_params.yaml (collision_monitor)',
  min_points: 4,
  stop: { radius: 0.25 },
  slow: { half: 0.4, ratio: 0.3 },
  limit: { half: 0.55, linear: 0.4, angular: 0.5 },
} as const;
export type Zone = 'clear' | 'limit' | 'slow' | 'stop';

/** Scan endpoints in the robot frame (base_footprint): mount + range along each beam. */
export function scanPoints(ranges: ArrayLike<number>, lidar: Lidar): [number, number][] {
  const n = ranges.length, step = (lidar.angle_max - lidar.angle_min) / Math.max(1, lidar.samples - 1);
  const mx = lidar.mount[0] ?? 0, my = lidar.mount[1] ?? 0;
  const out: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const r = ranges[k];
    if (!(Number.isFinite(r) && r > 0 && r < lidar.range_max)) continue;
    const a = lidar.angle_min + k * step;
    out.push([mx + r * Math.cos(a), my + r * Math.sin(a)]);
  }
  return out;
}

/** Which zone the collision monitor would act on: the most severe one holding >= min_points points. */
export function zoneOf(points: [number, number][]): { zone: Zone; counts: Record<Exclude<Zone, 'clear'>, number> } {
  const Z = COLLISION_ZONES;
  let stop = 0, slow = 0, limit = 0;
  for (const [x, y] of points) {
    if (Math.hypot(x, y) <= Z.stop.radius) stop++;
    if (Math.abs(x) <= Z.slow.half && Math.abs(y) <= Z.slow.half) slow++;
    if (Math.abs(x) <= Z.limit.half && Math.abs(y) <= Z.limit.half) limit++;
  }
  const zone: Zone = stop >= Z.min_points ? 'stop' : slow >= Z.min_points ? 'slow' : limit >= Z.min_points ? 'limit' : 'clear';
  return { zone, counts: { stop, slow, limit } };
}

/** What the real collision monitor would let through for a commanded (v, w) in that zone. */
export function zoneEffect(zone: Zone, v: number, w: number): { v: number; w: number } {
  const Z = COLLISION_ZONES;
  if (zone === 'stop') return { v: 0, w: 0 };
  if (zone === 'slow') return { v: v * Z.slow.ratio, w: w * Z.slow.ratio };
  if (zone === 'limit') return { v: Math.sign(v) * Math.min(Math.abs(v), Z.limit.linear), w: Math.sign(w) * Math.min(Math.abs(w), Z.limit.angular) };
  return { v, w };
}

// ---------------------------------------------------------------------------------------------------
// running an activity

export interface ActivityState {
  id: ActivityId;
  setup: ActivitySetup;
  t0: number | null;
  done: boolean;
  /** 0..1 */
  progress: number;
  /** one line for the HUD */
  status: string;
  /** the result once done: real metrics only */
  result?: Record<string, number | string>;
  driven_m: number;
  last?: Sample;
  /** where COCO was at the first tick: driven_m counts from here */
  origin?: [number, number];
  // park
  heldSince?: number | null;
  /** park: COCO stood in the bay when the challenge began ("Do it again" right after parking), or nearer to it than the start is, and is not yet as far away as that */
  beganInBay?: boolean;
  // waypoints
  next?: number;
  // map, find
  seen?: Uint8Array;
  seenCount?: number;
  /** find: the laser has seen the marker's place */
  found?: boolean;
  /** lost: where the driver said COCO was */
  guess?: [number, number];
  // safety
  zone?: Zone;
  zonesSeen?: Zone[];
  vmax?: number;
  contacts?: number;
}

export const PARK_TOL_M = 0.15;
export const PARK_TOL_RAD = (15 * Math.PI) / 180;
export const PARK_HOLD_S = 1.0;
export const WAYPOINT_RADIUS_M = 0.3;
export const MAP_TARGET = 0.6;

export function startActivity(setup: ActivitySetup, m?: GridMap): ActivityState {
  const s: ActivityState = { id: setup.id, setup, t0: null, done: false, progress: 0, status: ACTIVITY_INFO[setup.id].goal, driven_m: 0 };
  if (setup.id === 'waypoints') s.next = 0;
  if (setup.id === 'park') s.heldSince = null;
  if ((setup.id === 'map' || setup.id === 'find') && m) { s.seen = new Uint8Array(m.width * m.height); s.seenCount = 0; }
  if (setup.id === 'safety') { s.zone = 'clear'; s.zonesSeen = []; s.vmax = 0; }
  if (setup.id === 'safety' || setup.id === 'race') s.contacts = 0;
  if (setup.id === 'find') s.found = false;
  return s;
}

/** Bresenham over cells from (c0, r0) to (c1, r1), excluding the end cell (the hit). */
function* line(c0: number, r0: number, c1: number, r1: number): Generator<[number, number]> {
  const dc = Math.abs(c1 - c0), dr = -Math.abs(r1 - r0), sc = c0 < c1 ? 1 : -1, sr = r0 < r1 ? 1 : -1;
  let err = dc + dr, c = c0, r = r0;
  for (let guard = 0; guard < 4000; guard++) {
    if (c === c1 && r === r1) return;
    yield [c, r];
    const e2 = 2 * err;
    if (e2 >= dr) { err += dr; c += sc; }
    if (e2 <= dc) { err += dc; r += sr; }
  }
}

/** What the laser saw this tick, added to what has been seen. */
function look(s: ActivityState, x: Sample, ranges: ArrayLike<number>, lidar: Lidar, m: GridMap): { seen: Uint8Array; count: number } {
  const seen = new Uint8Array(s.seen!);  // copy: states stay immutable
  let count = s.seenCount ?? 0;
  const [px, py, th] = x.pose;
  const ox = px + (lidar.mount[0] ?? 0) * Math.cos(th) - (lidar.mount[1] ?? 0) * Math.sin(th);
  const oy = py + (lidar.mount[0] ?? 0) * Math.sin(th) + (lidar.mount[1] ?? 0) * Math.cos(th);
  const [c0, r0] = toCell(m, ox, oy);
  const step = (lidar.angle_max - lidar.angle_min) / Math.max(1, lidar.samples - 1);
  const mask = s.setup.roomMask!;
  for (let k = 0; k < ranges.length; k += 2) {
    const raw = ranges[k];
    const hit = Number.isFinite(raw) && raw < lidar.range_max;
    const r = hit ? raw : lidar.range_max;
    const a = th + lidar.angle_min + k * step;
    const [c1, r1] = toCell(m, ox + r * Math.cos(a), oy + r * Math.sin(a));
    for (const [c, rr] of line(c0, r0, c1, r1)) {
      if (c < 0 || rr < 0 || c >= m.width || rr >= m.height) break;
      const i = rr * m.width + c;
      if (mask[i] && !seen[i]) { seen[i] = 1; count++; }
    }
  }
  return { seen, count };
}

/** lost: the driver points to where COCO is. How far off that is, and how long it took, is the result. */
export function pointTo(s: ActivityState, xy: [number, number]): ActivityState {
  if (s.id !== 'lost' || s.done || !s.last) return s;
  const off = hyp(xy, [s.last.pose[0], s.last.pose[1]]);
  return { ...s, guess: xy, done: true, progress: 1, status: 'Pointed', result: { off_m: +off.toFixed(2), time_s: +(s.last.t - (s.t0 ?? s.last.t)).toFixed(1), driven_m: +s.driven_m.toFixed(2) } };
}

/** race: where the planner's COCO is now. It starts when the driver does, and waits at the ring. */
export function ghostAt(s: ActivityState): [number, number, number] | null {
  const track = s.setup.race?.ghost_track;
  if (!track?.length) return null;
  const k = s.t0 === null || !s.last ? 0 : Math.max(0, Math.round((s.last.t - s.t0) * 10));
  return track[Math.min(k, track.length - 1)];
}

export function stepActivity(s: ActivityState, x: Sample, ranges: ArrayLike<number> | null, lidar: Lidar | null, m?: GridMap): ActivityState {
  if (s.done) return s;
  if (s.setup.from && !s.last && hyp([x.pose[0], x.pose[1]], [s.setup.from[0], s.setup.from[1]]) > 0.35) return s;   // COCO has not been put there yet
  const n: ActivityState = { ...s };
  // a race's clock counts the step that first moved COCO, as coco_lab/race.py does: it starts at the tick before (v8.0.1 C1);
  // so does Park's, which also waits for COCO to move (v8.0.1 ninth look R2)
  if (n.t0 === null) n.t0 = s.id === 'race' || s.id === 'park' ? (s.last?.t ?? x.t - 0.1) : x.t;
  if (!n.origin) n.origin = [x.pose[0], x.pose[1]];
  if (n.last) n.driven_m += hyp([x.pose[0], x.pose[1]], [n.last.pose[0], n.last.pose[1]]);
  n.last = x;
  const elapsed = x.t - n.t0;
  const finish = (result: Record<string, number | string>, status: string) => { n.done = true; n.progress = 1; n.result = { ...result, time_s: +elapsed.toFixed(1), driven_m: +n.driven_m.toFixed(2) }; n.status = status; };

  if (s.id === 'park' && s.setup.bay) {
    const b = s.setup.bay;
    const d = hyp([x.pose[0], x.pose[1]], [b.x, b.y]);
    const e = Math.abs(wrap(x.pose[2] - b.heading));
    // The bay is placed from the world's start, not from where COCO is: "Do it again" right after parking began with COCO
    // already there and was scored "Parked in 1 s", and kept as the best. Now the clock starts when COCO moves; and when it
    // began in the bay, or nearer to it than the start is, once it is as far away as that, so that only a drive like the first one
    // counts (v8.0.1, R2; 30 December: begun half a metre outside, 2.2 s became the best). `away` is rounded, hence the 10 cm.
    if (!s.last) n.beganInBay = d < b.away - 0.1;
    const waiting = n.beganInBay ? d < b.away : s.t0 === null && !moves(x);
    if (waiting) { n.t0 = null; n.driven_m = 0; } else n.beganInBay = false;
    const still = Math.abs(x.v) < 0.02 && Math.abs(x.w) < 0.05;
    const inside = d <= PARK_TOL_M && e <= PARK_TOL_RAD;
    n.heldSince = inside && still && !waiting ? (s.heldSince ?? x.t) : null;
    const held = n.heldSince !== null ? x.t - n.heldSince : 0;
    n.progress = Math.max(0, Math.min(1, inside ? 0.8 + 0.2 * Math.min(1, held / PARK_HOLD_S) : 0.8 * Math.max(0, 1 - d / 3)));
    n.status = inside ? (still ? 'In the bay. Stay still.' : 'In the bay, now stop.') : `${(d * 100).toFixed(0)} cm from the bay, heading ${(e * 180 / Math.PI).toFixed(0)}° off`;
    if (n.beganInBay) n.status = inBay(b, x.pose) ? `COCO is in the bay already. Drive ${b.away} metres away, then park again: the clock starts there.`
      : `COCO is too close to the bay. Drive ${b.away} metres away, then park: the clock starts there.`;
    if (held >= PARK_HOLD_S) finish({ position_error_cm: +(d * 100).toFixed(1), heading_error_deg: +(e * 180 / Math.PI).toFixed(1) }, 'Parked');
    return n;
  }
  if (s.id === 'waypoints' && s.setup.points) {
    const pts = s.setup.points;
    let k = s.next ?? 0;
    if (k < pts.length && hyp([x.pose[0], x.pose[1]], pts[k]) <= WAYPOINT_RADIUS_M) k++;
    n.next = k;
    n.progress = k / pts.length;
    n.status = k < pts.length ? `Ring ${k + 1} of ${pts.length}, ${hyp([x.pose[0], x.pose[1]], pts[k]).toFixed(1)} m away` : 'All rings';
    if (k >= pts.length) {
      // straight lines through the middles of the rings, from where COCO started, as driven_m counts (v8.0.1 C4). No lower
      // bound: a ring counts from WAYPOINT_RADIUS_M away, so one can drive a little less, and the sentence says so
      let straight = 0, from: [number, number] = n.origin!;
      for (const p of pts) { straight += hyp(from, p); from = p; }
      finish({ rings: pts.length, straight_line_m: +straight.toFixed(2) }, 'Route complete');
    }
    return n;
  }
  if ((s.id === 'map' || s.id === 'find') && s.setup.roomMask && s.seen && m && ranges && lidar) {
    const { seen, count } = look(s, x, ranges, lidar, m), total = s.setup.room!.cells, pct = Math.floor((100 * count) / total);   // (not up to the target before it is met: v8.0.1 C5)
    n.seen = seen; n.seenCount = count;
    if (s.id === 'find') {
      const [mx, my] = s.setup.marker!, [c, r] = toCell(m, mx, my), d = hyp([x.pose[0], x.pose[1]], [mx, my]);
      n.found = s.found || seen[r * m.width + c] === 1;
      n.progress = n.found ? Math.max(s.progress, 0.6, 1 - d / 10) : Math.min(0.55, count / total);
      n.status = n.found ? `There it is, ${d.toFixed(1)} m away. Drive to it.` : `Not seen yet. COCO knows ${pct} % of the floor.`;
      if (n.found && d <= WAYPOINT_RADIUS_M) finish({ floor_seen_pct: pct }, 'Found');
      return n;
    }
    n.progress = Math.min(1, count / (MAP_TARGET * total));
    n.status = `${pct} % of the floor seen, you need ${Math.round(MAP_TARGET * 100)} %`;
    if (count >= MAP_TARGET * total) finish({ floor_seen_pct: pct }, 'Mapped');
    return n;
  }
  if (s.id === 'lost') { n.status = s.driven_m < 0.5 ? 'Look around, or drive a little' : 'Do you know where it is? Point to it on the map.'; return n; }
  if (s.id === 'race' && s.setup.race) {
    const { goal, finish_m, reference: { ghost } } = s.setup.race, d = hyp([x.pose[0], x.pose[1]], goal);
    if (s.t0 === null && !moves(x)) { n.t0 = null; n.driven_m = 0; n.status = 'The clock starts when you move'; return n; }
    n.contacts = (s.contacts ?? 0) + (x.blocked && !s.last?.blocked ? 1 : 0);
    n.progress = Math.max(0, Math.min(1, 1 - d / hyp([s.setup.from![0], s.setup.from![1]], goal)));
    n.status = `${elapsed.toFixed(1)} s, ${d.toFixed(1)} m to the ring`;
    if (d <= finish_m) finish({ ghost_time_s: +ghost.time_s.toFixed(1), ghost_m: +ghost.path_m.toFixed(1), contacts: n.contacts }, 'At the ring');
    return n;
  }
  if (s.id === 'safety' && ranges && lidar) {
    const { zone } = zoneOf(scanPoints(ranges, lidar));
    n.zone = zone;
    n.vmax = Math.max(s.vmax ?? 0, Math.abs(x.v));
    n.contacts = (s.contacts ?? 0) + (x.blocked && !(s.last?.blocked) ? 1 : 0);
    const seen = new Set(s.zonesSeen ?? []);
    if (zone !== 'clear') seen.add(zone);
    n.zonesSeen = (['limit', 'slow', 'stop'] as Zone[]).filter((z) => seen.has(z));
    n.progress = n.zonesSeen.length / 3;
    const eff = zoneEffect(zone, x.v, x.w);
    n.status = zone === 'clear' ? 'Nothing is in a zone'
      : zone === 'stop' ? 'STOP zone: in ROS 2 the monitor would stop COCO here'
      : zone === 'slow' ? `SLOW zone: by itself it would slow COCO from ${Math.abs(x.v).toFixed(2)} to ${Math.abs(eff.v).toFixed(2)} m/s`
      : `LIMIT zone: by itself it would allow at most ${COLLISION_ZONES.limit.linear} m/s, COCO goes ${Math.abs(x.v).toFixed(2)}`;
    if (n.zonesSeen.length === 3) finish({ zones: 3, top_speed_mps: +(n.vmax).toFixed(2), contacts: n.contacts }, 'All three zones seen');
    return n;
  }
  return n;
}
