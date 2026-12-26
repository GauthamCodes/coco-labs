// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a search, painted over the floor of the cut-open Depot. Under it lies one picture of the hall (tools/v10/hall_picture.mjs); the squares are those COCO's own
 * planner checked, in the order it checked them (tools/v10/search_floor.py), in the colour of their distance from the start (turbo.ts). For every point of the
 * picture it is worked out once which square of the floor is there, and whether something stands before it; then each picture only has to paint what is new.
 * No search runs here.
 */
import { BLUE, RED, turbo } from './turbo';

const BASE = import.meta.env.BASE_URL;
export type Method = 'astar' | 'dijkstra';
interface Way { checked: number; cost_m: number; path: [number, number][] }
export interface Floor { squares: [number, number]; size_m: number; first_square_m: [number, number]; start_m: [number, number]; goal_m: [number, number]; steps: number; far_m: number[]; astar: Way; dijkstra: Way }
interface Hall { size: [number, number]; to_floor: number[]; from_floor: number[] }
export interface Search { floor: Floor; hall: Hall; order: Record<Method, Uint8Array>; picture: ImageBitmap; free: ImageBitmap }

const holes = new WeakMap<ImageBitmap, HTMLCanvasElement>();
let kept: Promise<Search> | null = null;
/** The record and the hall, once. */
export function loadSearch(): Promise<Search> {
  kept ??= (async () => {
    const get = async (f: string) => { const r = await fetch(`${BASE}scene/${f}`); if (!r.ok) throw new Error(`${r.status} for ${f}`); return r; };
    const image = async (...names: string[]) => { for (const [i, n] of names.entries()) try { return await createImageBitmap(await (await get(n)).blob()); } catch (e) { if (i === names.length - 1) throw e; } throw new Error('no picture'); };
    const [floor, hall, data, picture, free] = await Promise.all([get('search.json').then((r) => r.json() as Promise<Floor>), get('hall.json').then((r) => r.json() as Promise<Hall>),
      get('search.bin.gz').then((r) => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), image('hall.avif', 'hall.webp'), image('hall-floor.webp')]);
    const all = new Uint8Array(data), n = floor.squares[0] * floor.squares[1];
    return { floor, hall, picture, free, order: { astar: all.subarray(0, n), dijkstra: all.subarray(n, 2 * n) } };
  })();
  kept.catch(() => { kept = null; });
  return kept;
}

/** Through a projective map, given row by row. */
export const through = (m: readonly number[], u: number, v: number): [number, number] => { const w = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; };
/** How a picture of `size` fills a box of w by h, as `object-fit: cover` does: its scale, and where its corner lies. */
export function cover([W, H]: readonly [number, number], w: number, h: number) { const k = Math.max(w / W, h / H); return { k, x: (w - W * k) / 2, y: (h - H * k) / 2 }; }

/** For how many steps a square stays lighter after it has been checked. */
const FRESH = 9;
export class HallPainter {
  private readonly g: CanvasRenderingContext2D;
  private image: ImageData | null = null;
  /** the points of the picture that show floor, in the order their squares were checked, and where each step's begin */
  private points = new Uint32Array(0);
  private readonly begins = new Uint32Array(258);
  /** what is under the squares, how much of each point is floor, and how far its square is from the start, as the step at which Dijkstra checked it */
  private under = new Uint8ClampedArray(0);
  private free = new Uint8ClampedArray(0);
  private tone = new Uint8Array(0);
  private done = 0;
  /** the colour of each step: even in metres, as the scale beside it says */
  private readonly colours: [number, number, number][];
  readonly checked: number;

  constructor(readonly canvas: HTMLCanvasElement, readonly search: Search, readonly method: Method) {
    this.g = canvas.getContext('2d', { willReadFrequently: true })!;
    this.checked = search.floor[method].checked;
    const far = search.floor.far_m, most = far[far.length - 1];
    this.colours = Array.from({ length: 256 }, (_, k) => turbo(BLUE + (RED - BLUE) * (k ? far[k - 1] / most : 1)).map((v) => 255 * v) as [number, number, number]);
  }

  /**
   * Give it as many points as it has room for, and find the square under each. In small pieces: whoever asks for it goes on with it until it is done, and
   * lets pictures be drawn in between, because a phone needs a quarter of a second for all of it. Until then nothing is shown. True: there was room.
   */
  *fitting(): Generator<undefined, boolean> {
    const c = this.canvas, { floor, hall, order, picture, free } = this.search, px = Math.min(window.devicePixelRatio || 1, 2), w = Math.round(c.clientWidth * px), h = Math.round(c.clientHeight * px);
    this.image = null;
    if (!w || !h) return false;
    c.width = w; c.height = h;
    const at = cover(hall.size, w, h), lay = (i: ImageBitmap) => { this.g.drawImage(i, at.x, at.y, hall.size[0] * at.k, hall.size[1] * at.k); return this.g.getImageData(0, 0, w, h); };
    yield* masking(free);
    const mask = lay(free).data; yield;
    const all = lay(picture), n = w * h, mine = order[this.method], far = order.dijkstra; yield;
    this.under = all.data.slice(); this.free = new Uint8ClampedArray(n); this.tone = new Uint8Array(n);
    const step = new Uint8Array(n), count = this.begins.fill(0), [W, H] = floor.squares, [x0, y0] = floor.first_square_m, s = floor.size_m, m = hall.to_floor;
    for (let j = 0, i = 0; j < h; j++) { if (j % 16 === 15) yield; for (let q = 0; q < w; q++, i++) {
      const f = mask[4 * i];
      if (f < 24) continue;
      const u = (q + 0.5 - at.x) / (hall.size[0] * at.k), v = (j + 0.5 - at.y) / (hall.size[1] * at.k), z = m[6] * u + m[7] * v + m[8];
      const col = Math.round(((m[0] * u + m[1] * v + m[2]) / z - x0) / s), row = Math.round((y0 - (m[3] * u + m[4] * v + m[5]) / z) / s);
      if (col < 0 || row < 0 || col >= W || row >= H) continue;
      const k = mine[row * W + col];
      if (!k) continue;
      step[i] = k; this.free[i] = f; this.tone[i] = far[row * W + col] || 255; count[k + 1]++;
    } }
    for (let k = 1; k < 258; k++) count[k] += count[k - 1];
    const next = count.slice(); this.points = new Uint32Array(count[257]);
    for (let i = 0; i < n; i++) { if (i % 40000 === 39999) yield; if (step[i]) this.points[next[step[i]]++] = i; }
    this.done = 0; this.image = all;
    this.g.putImageData(all, 0, 0);
    return true;
  }

  /** Show the search as it was after `n` squares. */
  show(n: number) {
    const all = this.image;
    if (!all) return;
    const steps = this.search.floor.steps, now = Math.min(steps, Math.ceil((steps * n) / this.checked)), over = n >= this.checked;
    if (now < this.done) { all.data.set(this.under); this.done = 0; }
    const from = Math.max(1, this.done - FRESH), d = all.data, { under: b, free, tone } = this;
    for (let k = from; k <= now; k++) {
      const fresh = over ? 0 : Math.max(0, 1 - (now - k) / FRESH) * 0.75;
      for (let p = this.begins[k], end = this.begins[k + 1]; p < end; p++) {
        const i = this.points[p], q = 4 * i, c = this.colours[tone[i]], a = (free[i] / 255) * 0.94;
        // (the light of the lamps, the paint of the lanes and the shadows stay to be seen under the colour)
        const lit = 0.7 + Math.min(0.42, (b[q] * 0.3 + b[q + 1] * 0.59 + b[q + 2] * 0.11) / 190);
        for (let e = 0; e < 3; e++) { const v = Math.min(255, c[e] * lit); d[q + e] = b[q + e] * (1 - a) + (v + (255 - v) * fresh) * a; }
      }
    }
    this.done = now;
    this.g.putImageData(all, 0, 0);
  }

  /** A place on the floor (m), in the canvas's own pixels as the page counts them. */
  place([x, y]: readonly [number, number]): [number, number] {
    const { hall } = this.search, w = this.canvas.clientWidth, h = this.canvas.clientHeight, at = cover(hall.size, w, h), [u, v] = through(hall.from_floor, x, y);
    return [at.x + u * hall.size[0] * at.k, at.y + v * hall.size[1] * at.k];
  }

  /** The path it found, `part` of it (0 to 1), on a canvas over this one; what stands before the floor hides it. */
  path(over: HTMLCanvasElement, part: number) {
    const { width: w, height: h } = this.canvas, g = over.getContext('2d')!, px = w / Math.max(1, this.canvas.clientWidth), pts = this.search.floor[this.method].path.map((p) => this.place(p).map((v) => v * px));
    if (over.width !== w || over.height !== h) { over.width = w; over.height = h; } else g.clearRect(0, 0, w, h);
    if (part <= 0) return;
    const long = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0), wide = Math.max(2.4, this.canvas.clientWidth / 210) * px;
    g.save(); g.lineJoin = g.lineCap = 'round'; g.setLineDash([long * part, long * 2]);
    g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    // a dark edge, a glow, and the line (a blurred shadow would look the same and take a phone ten times as long)
    for (const [colour, k] of [['rgb(5 8 12 / .4)', 3.4], ['rgb(255 255 255 / .16)', 2.8], ['rgb(255 255 255 / .3)', 1.8], ['#FFFFFF', 1]] as const) { g.strokeStyle = colour; g.lineWidth = wide * k; g.stroke(); }
    g.restore();
    const { hall, free } = this.search, at = cover(hall.size, w, h);
    g.globalCompositeOperation = 'destination-in'; g.drawImage(holes.get(free)!, at.x, at.y, hall.size[0] * at.k, hall.size[1] * at.k); g.globalCompositeOperation = 'source-over';
  }
}

/** Where the floor is, as what may be seen through: white becomes solid, black clear. Once, and in small pieces too (`fitting`). */
function* masking(free: ImageBitmap): Generator<undefined, void> {
  if (holes.has(free)) return;
  const c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true })!; c.width = free.width; c.height = free.height;
  g.drawImage(free, 0, 0); const d = g.getImageData(0, 0, c.width, c.height);
  yield;
  for (let i = 0; i < d.data.length; i += 4) { if (i % 160000 === 0) yield; d.data[i + 3] = d.data[i]; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; }
  g.putImageData(d, 0, 0);
  holes.set(free, c);
}
