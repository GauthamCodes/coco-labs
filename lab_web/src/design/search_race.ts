// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: two recorded searches over COCO's costmap (tools/v9/build_search_race.mjs), the canvas that replays them, and the
 * one way every floor plan of squares is drawn. A square's colour is what it cost to get there (turbo.ts).
 * It draws what was recorded: which square was checked on which turn. It never searches.
 * The two paths cost exactly the same (160.0416) but they are not the same path: 50 of their 154 squares are shared.
 */
import { boundedGunzip } from '../bundle/gzip';
import { Brush, DARK, PATH_OVER, sized, type Colours, type RGB } from './brush';
import { heatRgb } from './turbo';

export interface Search { checked: number; path_cost: number; path: [number, number][]; bundle: string; order: Uint16Array; /** cell index by turn, from turn 1 */ seq: Uint32Array }
/** A floor as its planner sees it, one number per square, the north row first: 0 open, 1 open but near a wall, which costs extra, 2 too tight for COCO, 3 a wall. */
export interface Floor { width: number; height: number; kinds: Uint8Array }
export interface Race extends Floor { resolution: number; start: [number, number]; goal: [number, number]; /** what the costliest square cost of each equal part of Dijkstra's search, in steps */ costs: number[]; occupancy: Uint8Array; cost: Uint8Array; astar: Search; dijkstra: Search }

/** Nav2's cost for a square with an obstacle in it. */
const LETHAL = 254;

/** Undo the builder's packing: low bytes, then high bytes, of the differences along each row. */
export function unpackOrder(bytes: Uint8Array, width: number): Uint16Array {
  const n = bytes.length / 2, out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[i] = (bytes[i] | (bytes[n + i] << 8)) + (i % width ? out[i - 1] : 0);
  return out;
}

export function decodeRace(meta: Omit<Race, 'occupancy' | 'cost' | 'kinds'>, raw: Uint8Array): Race {
  const n = meta.width * meta.height;
  if (raw.length !== 6 * n) throw new Error('search race: unexpected size');
  const search = (m: Search, at: number): Search => {
    const order = unpackOrder(raw.subarray(at, at + 2 * n), meta.width), seq = new Uint32Array(m.checked + 1);
    for (let i = 0; i < n; i++) if (order[i]) seq[order[i]] = i;
    return { ...m, order, seq };
  };
  const occupancy = raw.subarray(0, n), cost = raw.subarray(n, 2 * n);
  const kinds = cost.map((c, i) => (c === LETHAL ? 3 : occupancy[i] ? 2 : c ? 1 : 0));
  return { ...meta, occupancy, cost, kinds, astar: search(meta.astar, 2 * n), dijkstra: search(meta.dijkstra, 4 * n) };
}

/** How the race ends: squares checked by each, and what both paths cost. (test/v9_lesson.test.ts holds this to the recording.) */
export const END = { astar: 7100, dijkstra: 33374, cost: '160.04' } as const;

let race: Promise<Race> | null = null;
export function loadRace(): Promise<Race> {
  const base = `${import.meta.env.BASE_URL}generated/v9/search_race`;
  race ??= Promise.all([fetch(base + '.json'), fetch(base + '.bin.gz')]).then(async ([j, b]) => {
    if (!j.ok || !b.ok) throw new Error('The recording did not load.');
    const meta = await j.json();
    return decodeRace(meta, await boundedGunzip(new Uint8Array(await b.arrayBuffer()), 6 * meta.width * meta.height));
  }).catch((e) => { race = null; throw e; });
  return race;
}

/** The part of a floor a map shows, in squares: its left and top edge, and how many rows. The canvas's shape decides how far it goes to the right. */
export interface Crop { top: number; left: number; rows: number }
/** The recorded floor, up to its outer walls. A narrow map (304 squares) shows its west side, as far as an open aisle: both searches stay there. */
export const WHOLE: Crop = { top: 8, left: 8, rows: 364 };
/** Where the words go, in the recorded floor's squares [row, column]: "start" and "goal" end on open floor that A* never checks, at every size the maps are drawn; "ramp" is in the middle of each of the four bays. */
export const WORDS = { start: [189, 106], goal: [48, 181], ramps: [[70, 242], [150, 242], [230, 242], [310, 242]] } as const;
type Square = readonly [row: number, column: number];
/** Draws on a floor of squares. */
export class Pen extends Brush<Square> {
  constructor(g: CanvasRenderingContext2D, px: number, private readonly scale: number, crop: Crop, colours: Colours) {
    super(g, px, colours, ([r, c]) => [(c + 0.5 - crop.left) * scale, (r + 0.5 - crop.top) * scale]);
  }
  /** how wide a square is, in the page's own pixels */
  get step() { return this.scale / this.px; }
}

/** A floor plan on a canvas: its squares, some of them coloured, with the walls on top. */
export class FloorPainter {
  private readonly pixels: ImageData;
  private readonly squares: HTMLCanvasElement;
  private readonly squares2d: CanvasRenderingContext2D;
  private readonly walls: HTMLCanvasElement;
  constructor(readonly canvas: HTMLCanvasElement, readonly floor: Floor, readonly colours: Colours = DARK) {
    const { width, height, kinds } = floor;
    const layer = () => Object.assign(document.createElement('canvas'), { width, height });
    this.walls = layer();
    const over = this.walls.getContext('2d', { willReadFrequently: true })!, walls = over.createImageData(width, height);
    this.squares = layer(); this.squares2d = this.squares.getContext('2d')!;
    this.pixels = this.squares2d.createImageData(width, height);
    kinds.forEach((kind, i) => { if (kind === 3) walls.data.set([...colours.wall, 255], 4 * i); this.paint(i, null); });
    over.putImageData(walls, 0, 0);
  }
  /** Colour a square; null gives it back its floor. A floor's first row is its north edge (coco_lab.grid), as a picture's is its top. What lies under the colour stays to be seen: `a` is how much of it is the colour's. */
  paint(cell: number, colour: RGB | null, a = 0.84) {
    const { free, near, blocked } = this.colours, d = this.pixels.data, k = 4 * cell;
    const base = [free, near, blocked, blocked][this.floor.kinds[cell]];
    for (let j = 0; j < 3; j++) d[k + j] = colour ? base[j] + (colour[j] - base[j]) * a : base[j];
    d[k + 3] = 255;
  }
  /** Put the floor on the canvas at the size it has now, and hand over a pen for what goes on it (none while it has no size). */
  draw(crop: Crop): Pen | null {
    this.squares2d.putImageData(this.pixels, 0, 0);
    const c = this.canvas, size = sized(c);
    if (!size) return null;
    const { px, w, h } = size;
    const g = c.getContext('2d')!, scale = h / crop.rows;
    g.imageSmoothingEnabled = scale < 2;
    for (const layer of [this.squares, this.walls]) g.drawImage(layer, crop.left, crop.top, w / scale, crop.rows, 0, 0, w, h);
    const pen = new Pen(g, px, scale, crop, this.colours);
    pen.frame();
    return pen;
  }
}

/** The squares checked in the last little while are nearly white: the search is here now. */
const NOW = 260;
export const FRESH: RGB = [226, 238, 250];
/** The colour of each square, by what it cost to get there from the start: Dijkstra checked every square that costs no more than the path. */
export function byCost(race: Race): (cell: number) => RGB {
  const most = race.costs[race.costs.length - 1], { order, checked } = race.dijkstra, parts = race.costs.length;
  const colours = race.costs.map((c) => heatRgb(c / most));
  return (cell) => colours[order[cell] ? Math.ceil((order[cell] * parts) / checked) - 1 : parts - 1];
}
/** The numbers below that scale. */
export const COSTS = [0, 40, 80, 120, 160] as const;

export class SearchPainter extends FloorPainter {
  private at = 0;
  private readonly colour: (cell: number) => RGB;
  constructor(canvas: HTMLCanvasElement, readonly race: Race, readonly search: Search) { super(canvas, race); this.colour = byCost(race); }
  /** Show the search after `turn` squares. */
  show(turn: number) {
    const { seq, checked, path } = this.search, done = turn >= checked, t = Math.min(checked, Math.max(0, Math.round(turn)));
    for (let i = this.at; i > t; i--) this.paint(seq[i], null);
    for (let i = Math.max(1, Math.min(this.at, t) - NOW); i <= t; i++) { if (!done && i > t - NOW) this.paint(seq[i], FRESH, 1); else this.paint(seq[i], this.colour(seq[i])); }
    this.at = t;
    const pen = this.draw(WHOLE);
    if (!pen) return;
    if (done) pen.line(path, PATH_OVER);
    pen.coco(this.race.start); pen.ring(this.race.goal);
    // on a small map the words still keep their distance from what they name
    const away = (squares: number, least: number) => Math.min(0, squares * pen.step - least), { start, goal } = this.race;
    pen.word('start', WORDS.start, 'right', { by: [away(start[1] - WORDS.start[1], 14), 0] });
    pen.word('goal', WORDS.goal, 'right', { by: [0, away(goal[0] - WORDS.goal[0], 18)] });
    for (const at of WORDS.ramps) pen.word('ramp', at, 'center', { colour: DARK.ink });
  }
}
