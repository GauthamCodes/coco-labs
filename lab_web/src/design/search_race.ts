// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: two recorded searches over COCO's costmap (tools/v9/build_search_race.mjs), the canvas that replays them, and the
 * one way every floor plan on Home and in the lesson is drawn, dark for a replay and light on the page.
 * It draws what was recorded: which square was checked on which turn. It never searches.
 * The two paths cost exactly the same (160.0416) but they are not the same path: 50 of their 154 squares are shared.
 */
import { boundedGunzip } from '../bundle/gzip';

export interface Search { checked: number; path_cost: number; path: [number, number][]; bundle: string; order: Uint16Array; /** cell index by turn, from turn 1 */ seq: Uint32Array }
/** A floor as its planner sees it, one number per square, the north row first: 0 open, 1 open but near a wall, which costs extra, 2 too tight for COCO, 3 a wall. */
export interface Floor { width: number; height: number; kinds: Uint8Array }
export interface Race extends Floor { resolution: number; start: [number, number]; goal: [number, number]; occupancy: Uint8Array; cost: Uint8Array; astar: Search; dijkstra: Search }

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

type RGB = readonly [number, number, number];
/** What each square means, on a live surface and on the page (the values are design.css's, or lie between two of them). */
export const RACE_COLOURS = { free: [28, 35, 41], near: [52, 63, 72], blocked: [76, 89, 98], wall: [169, 180, 187], checked: [63, 111, 209], now: [242, 194, 48], path: '#E6731A', ink: '#EEF2F4', quiet: '#A9B4BB' } as const;
export const PAPER = { free: [233, 237, 239], near: [217, 223, 227], blocked: [195, 203, 208], wall: [74, 85, 93], path: RACE_COLOURS.path, ink: '#14191D', quiet: '#4A555D' } as const;
type Colours = typeof RACE_COLOURS | typeof PAPER;

/** The part of a floor a map shows, in squares: its left and top edge, and how many rows. The canvas's shape decides how far it goes to the right. */
export interface Crop { top: number; left: number; rows: number }
/** The recorded floor, up to its outer walls. A narrow map (304 squares) shows its west side, as far as an open aisle: both searches stay there. */
export const WHOLE: Crop = { top: 8, left: 8, rows: 364 };
/** Where the words go, in the recorded floor's squares [row, column]: "start" and "goal" end on open floor that A* never checks, at every size the maps are drawn; "ramp" is in the middle of each of the four bays. */
export const WORDS = { start: [189, 106], goal: [48, 181], ramps: [[70, 242], [150, 242], [230, 242], [310, 242]] } as const;
/** COCO from above, in metres from its middle (x, y, length, width): its body and its wheels. */
const COCO = [[-0.12, -0.105, 0.24, 0.21], ...[-1, 1].flatMap((x) => [-1, 1].map((y) => [0.09 * x - 0.0585, 0.1525 * y - 0.0225, 0.117, 0.045]))] as const;

type Square = readonly [number, number];
/** Draws on a map: places are squares [row, column], sizes are the page's own pixels. */
export class Pen {
  constructor(readonly g: CanvasRenderingContext2D, readonly px: number, private readonly scale: number, private readonly crop: Crop, private readonly colours: Colours) {}
  /** how wide a square is, in the page's own pixels */
  get step() { return this.scale / this.px; }
  xy([r, c]: Square): [number, number] { return [(c + 0.5 - this.crop.left) * this.scale, (r + 0.5 - this.crop.top) * this.scale]; }
  /** One line through the middles of squares, stroked once for each [width, colour]. */
  line(squares: readonly Square[], strokes: readonly (readonly [number, string])[], dash: number[] = []) {
    const { g, px } = this;
    g.beginPath(); squares.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...this.xy(p)));
    g.setLineDash(dash.map((d) => d * px)); g.lineJoin = 'round'; g.lineCap = dash.length ? 'butt' : 'round';
    for (const [width, colour] of strokes) { g.lineWidth = width * px; g.strokeStyle = colour; g.stroke(); }
    g.setLineDash([]);
  }
  /** COCO at the start, facing east as in the run. It is drawn larger than it is, to be seen. */
  coco(at: Square, size = 17) {
    const { g, px } = this, [x, y] = this.xy(at), k = (size * px) / 0.35;
    g.fillStyle = this.colours.ink;
    for (const [x0, y0, l, w] of COCO) g.fillRect(x + x0 * k, y + y0 * k, l * k, w * k);
  }
  /** One square, much larger than it is. */
  square(at: Square) {
    const { g, px } = this, [x, y] = this.xy(at), a = 9 * px;
    g.fillStyle = this.colours.ink; g.fillRect(x - a / 2, y - a / 2, a, a);
  }
  /** The goal. */
  ring(at: Square) {
    const { g, px } = this;
    g.beginPath(); g.arc(...this.xy(at), 5.5 * px, 0, 7);
    g.fillStyle = `rgb(${this.colours.free})`; g.fill(); g.lineWidth = 2.5 * px; g.strokeStyle = this.colours.ink; g.stroke();
  }
  /** A word whose end, middle or start (`align`) is at a square, or some pixels beside it. */
  word(text: string, at: Square, align: CanvasTextAlign = 'center', { colour = this.colours.ink as string, by: [right, down] = [0, 0] } = {}) {
    const { g, px } = this, [x, y] = this.xy(at);
    g.font = `500 ${14 * px}px Barlow, Arial, sans-serif`; g.textAlign = align; g.fillStyle = colour;
    g.fillText(text, x + right * px, y + (down + 5) * px);
  }
}

/** A floor plan on a canvas: its squares, some of them coloured, with the walls on top. */
export class FloorPainter {
  private readonly pixels: ImageData;
  private readonly squares: HTMLCanvasElement;
  private readonly squares2d: CanvasRenderingContext2D;
  private readonly walls: HTMLCanvasElement;
  constructor(readonly canvas: HTMLCanvasElement, readonly floor: Floor, readonly colours: Colours = RACE_COLOURS) {
    const { width, height, kinds } = floor;
    const layer = () => Object.assign(document.createElement('canvas'), { width, height });
    this.walls = layer();
    const over = this.walls.getContext('2d')!, walls = over.createImageData(width, height);
    this.squares = layer(); this.squares2d = this.squares.getContext('2d')!;
    this.pixels = this.squares2d.createImageData(width, height);
    kinds.forEach((kind, i) => { if (kind === 3) walls.data.set([...colours.wall, 255], 4 * i); this.paint(i, null); });
    over.putImageData(walls, 0, 0);
  }
  /** Colour a square; null gives it back its floor. A floor's first row is its north edge (coco_lab.grid), as a picture's is its top. */
  paint(cell: number, colour: RGB | null) {
    const { free, near, blocked } = this.colours, d = this.pixels.data, k = 4 * cell;
    const base = [free, near, blocked, blocked][this.floor.kinds[cell]], a = colour === RACE_COLOURS.checked ? 0.62 : 1;
    for (let j = 0; j < 3; j++) d[k + j] = colour ? base[j] + (colour[j] - base[j]) * a : base[j];
    d[k + 3] = 255;
  }
  /** Put the floor on the canvas at the size it has now, and hand over a pen for what goes on it (none while it has no size). */
  draw(crop: Crop): Pen | null {
    this.squares2d.putImageData(this.pixels, 0, 0);
    const c = this.canvas, px = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * px), h = Math.round(c.clientHeight * px);
    if (!w || !h) return null;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d')!, scale = h / crop.rows;
    g.imageSmoothingEnabled = scale < 2;
    for (const layer of [this.squares, this.walls]) g.drawImage(layer, crop.left, crop.top, w / scale, crop.rows, 0, 0, w, h);
    // the same thin frame on every map: where the floor goes on, it closes the picture
    g.lineWidth = px; g.strokeStyle = `rgb(${this.colours.wall})`; g.strokeRect(px / 2, px / 2, w - px, h - px);
    return new Pen(g, px, scale, crop, this.colours);
  }
}

/** The squares checked in the last little while are yellow: the search is here now. */
const NOW = 260;
/** Blue on both sides of the path: every square under it was checked, and near the goal A* checked little else. */
export const BLUE = 'rgb(50, 82, 145)', PATH = [[5.5, BLUE], [2.5, RACE_COLOURS.path]] as const;

export class SearchPainter extends FloorPainter {
  private at = 0;
  constructor(canvas: HTMLCanvasElement, readonly race: Race, readonly search: Search) { super(canvas, race); }
  /** Show the search after `turn` squares. */
  show(turn: number) {
    const { seq, checked, path } = this.search, done = turn >= checked, t = Math.min(checked, Math.max(0, Math.round(turn)));
    for (let i = this.at; i > t; i--) this.paint(seq[i], null);
    for (let i = Math.max(1, Math.min(this.at, t) - NOW); i <= t; i++) this.paint(seq[i], !done && i > t - NOW ? RACE_COLOURS.now : RACE_COLOURS.checked);
    this.at = t;
    const pen = this.draw(WHOLE);
    if (!pen) return;
    if (done) pen.line(path, PATH);
    pen.coco(this.race.start); pen.ring(this.race.goal);
    // on a small map the words still keep their distance from what they name
    const away = (squares: number, least: number) => Math.min(0, squares * pen.step - least), { start, goal } = this.race;
    pen.word('start', WORDS.start, 'right', { by: [away(start[1] - WORDS.start[1], 14), 0] });
    pen.word('goal', WORDS.goal, 'right', { by: [0, away(goal[0] - WORDS.goal[0], 18)] });
    for (const at of WORDS.ramps) pen.word('ramp', at, 'center', { colour: RACE_COLOURS.quiet });
  }
}
