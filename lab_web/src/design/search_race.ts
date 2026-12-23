// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: two recorded searches over COCO's costmap (tools/v9/build_search_race.mjs), and the canvas that replays them.
 * It draws what was recorded: which square was checked on which turn. It never searches.
 * The two paths cost exactly the same (160.0416) but they are not the same path: 50 of their 154 squares are shared.
 */
import { boundedGunzip } from '../bundle/gzip';

export interface Search { checked: number; path_cost: number; path: [number, number][]; bundle: string; order: Uint16Array; /** cell index by turn, from turn 1 */ seq: Uint32Array }
export interface Race { width: number; height: number; resolution: number; start: [number, number]; goal: [number, number]; occupancy: Uint8Array; cost: Uint8Array; astar: Search; dijkstra: Search }

/** Undo the builder's packing: low bytes, then high bytes, of the differences along each row. */
export function unpackOrder(bytes: Uint8Array, width: number): Uint16Array {
  const n = bytes.length / 2, out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[i] = (bytes[i] | (bytes[n + i] << 8)) + (i % width ? out[i - 1] : 0);
  return out;
}

export function decodeRace(meta: Omit<Race, 'occupancy' | 'cost'>, raw: Uint8Array): Race {
  const n = meta.width * meta.height;
  if (raw.length !== 6 * n) throw new Error('search race: unexpected size');
  const search = (m: Search, at: number): Search => {
    const order = unpackOrder(raw.subarray(at, at + 2 * n), meta.width), seq = new Uint32Array(m.checked + 1);
    for (let i = 0; i < n; i++) if (order[i]) seq[order[i]] = i;
    return { ...m, order, seq };
  };
  return { ...meta, occupancy: raw.subarray(0, n), cost: raw.subarray(n, 2 * n), astar: search(meta.astar, 2 * n), dijkstra: search(meta.dijkstra, 4 * n) };
}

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

/** What each square means (a live surface: src/design/design.css). */
export const RACE_COLOURS = { free: [28, 35, 41], near: [44, 54, 61], blocked: [116, 129, 138], checked: [63, 111, 209], now: [242, 194, 48], path: '#E6731A', ink: '#EEF2F4' } as const;
/** Where the two words end, in this recording's squares [row, column]: on open floor that A* never checks, at every size the maps are drawn. */
export const WORDS = { start: [189, 106], goal: [48, 181] } as const;
/** the squares checked in the last little while are yellow: the search is here now */
const NOW = 260;

export class SearchPainter {
  private readonly pixels: ImageData;
  private readonly flat: HTMLCanvasElement;
  private readonly flat2d: CanvasRenderingContext2D;
  private at = 0;
  constructor(readonly canvas: HTMLCanvasElement, readonly race: Race, readonly search: Search) {
    this.flat = document.createElement('canvas');
    this.flat.width = race.width; this.flat.height = race.height;
    this.flat2d = this.flat.getContext('2d')!;
    this.pixels = this.flat2d.createImageData(race.width, race.height);
    for (let i = 0; i < race.occupancy.length; i++) this.paint(i, null);
  }
  /** row 0 is the map's north edge (coco_lab.grid), as a picture's first row is its top */
  private paint(cell: number, colour: readonly [number, number, number] | null) {
    const { occupancy, cost } = this.race;
    const k = 4 * cell, d = this.pixels.data;
    const { free, near, blocked } = RACE_COLOURS;
    const f = Math.min(1, cost[cell] / 160);
    const base = occupancy[cell] ? blocked : [free[0] + (near[0] - free[0]) * f, free[1] + (near[1] - free[1]) * f, free[2] + (near[2] - free[2]) * f];
    const to = colour ?? base, a = colour === RACE_COLOURS.checked ? 0.62 : 1;
    for (let j = 0; j < 3; j++) d[k + j] = base[j] + (to[j] - base[j]) * (colour ? a : 1);
    d[k + 3] = 255;
  }
  /** Show the search after `turn` squares. */
  show(turn: number) {
    const { seq, checked, path } = this.search, done = turn >= checked, t = Math.min(checked, Math.max(0, Math.round(turn)));
    const { checked: blue, now, free } = RACE_COLOURS;
    for (let i = this.at; i > t; i--) this.paint(seq[i], null);
    for (let i = Math.max(1, Math.min(this.at, t) - NOW); i <= t; i++) this.paint(seq[i], !done && i > t - NOW ? now : blue);
    this.at = t;
    this.flat2d.putImageData(this.pixels, 0, 0);
    const c = this.canvas, ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(c.clientWidth * ratio), h = Math.round(c.clientHeight * ratio);
    if (!w || !h) return;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    // the whole height of the map; a narrow canvas shows only the west side, where both searches are
    const g = c.getContext('2d')!, s = h / this.race.height;
    g.imageSmoothingEnabled = s < 2;
    g.drawImage(this.flat, 0, 0, this.race.width * s, h);
    const xy = ([r, q]: readonly [number, number]): [number, number] => [(q + 0.5) * s, (r + 0.5) * s];
    if (done) {
      g.strokeStyle = RACE_COLOURS.path; g.lineWidth = 4 * ratio; g.lineJoin = g.lineCap = 'round';
      g.beginPath(); path.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...xy(p))); g.stroke();
    }
    // a dot for the start and a ring for the goal, each with its word
    g.strokeStyle = RACE_COLOURS.ink; g.lineWidth = 2 * ratio;
    for (const [at, inside] of [[this.race.start, RACE_COLOURS.ink], [this.race.goal, `rgb(${free})`]] as const) { g.beginPath(); g.arc(...xy(at), 6 * ratio, 0, 7); g.fillStyle = inside; g.fill(); g.stroke(); }
    g.fillStyle = RACE_COLOURS.ink; g.font = `500 ${14 * ratio}px Barlow, Arial, sans-serif`; g.textAlign = 'right';
    g.fillText('start', WORDS.start[1] * s, xy(WORDS.start)[1] + 5 * ratio); g.fillText('goal', WORDS.goal[1] * s, WORDS.goal[0] * s - 4 * ratio);
  }
}
