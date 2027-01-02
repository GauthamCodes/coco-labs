// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: one plan of the comparison. It draws what coco_lab sent (squares of a search, places of a drive, what a square
 * costs) in the colours of every other plan, and works nothing out.
 */
import type { LoopFrame, World } from '../arena/protocol';
import { CLOSED, FRONTIER, NONE, PATH, type PlanStore } from '../arena/render/planStore';
import { Brush, DARK, PATH_OVER, faint, sized, type RGB } from '../design/brush';
import { heatRgb } from '../design/turbo';

export type CostLayer = 'static' | 'inflation' | 'obstacle' | 'combined';
export type Costs = Record<CostLayer, Uint8Array>;
/** Nav2's costs for a square with something in it, and for one where COCO's middle cannot be. */
const LETHAL = 254, INSCRIBED = 253;
const KNOWN: RGB = [90, 165, 255], NEXT: RGB = [226, 238, 250];
const between = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as unknown as RGB;

/**
 * The floor under every plan: open floor, floor that costs more (the lighter, the more), floor too close to a wall, walls. What the map does not
 * know (2), the inside of a ramp, is as closed to a planner as the floor beside a wall. Four bytes a square.
 */
export function floorPixels(world: World, occupancy: Uint8Array, cost?: Uint8Array): Uint8ClampedArray {
  const out = new Uint8ClampedArray(4 * world.width * world.height);
  for (let i = 0; i < occupancy.length; i++) {
    const c = cost?.[i] ?? 0, [r, g, b] = occupancy[i] === 2 ? DARK.blocked : occupancy[i] || c === LETHAL ? DARK.wall : c >= INSCRIBED ? DARK.blocked : c ? between(DARK.near, DARK.blocked, c / INSCRIBED) : DARK.free;
    out[4 * i] = r; out[4 * i + 1] = g; out[4 * i + 2] = b; out[4 * i + 3] = 255;
  }
  return out;
}

/** A part of the floor, in metres: its left and lower edge, its width and height. */
export interface View { x: number; y: number; w: number; h: number }
export const wholeFloor = ({ width, height, resolution: r, origin: [x, y] }: World): View => ({ x, y, w: width * r, h: height * r });
/** The part a drive is about: every place it touches with room around, in the floor's own shape, and never less than nine metres of it. */
export function closeUp(world: World, places: readonly (readonly [number, number])[]): View {
  const all = wholeFloor(world), xs = places.map((p) => p[0]), ys = places.map((p) => p[1]), ROOM = 1.6, shape = all.w / all.h;
  const w = Math.min(all.w, Math.max(9, Math.max(...xs) - Math.min(...xs) + 2 * ROOM, shape * (Math.max(...ys) - Math.min(...ys) + 2 * ROOM))), h = w / shape;
  const put = (least: number, most: number, size: number, from: number, room: number) => Math.min(from + room - size, Math.max(from, (least + most - size) / 2));
  return { x: put(Math.min(...xs), Math.max(...xs), w, all.x, all.w), y: put(Math.min(...ys), Math.max(...ys), h, all.y, all.h), w, h };
}

export interface Shown {
  view: View;
  floor: Uint8ClampedArray;
  start: readonly [number, number, number]; goal: readonly [number, number];
  /** a search: its squares, coloured by what it cost to get to each (`most`: the red end of the scale, the same for all), and those of the others when only the difference is asked for */
  search?: { store: PlanStore; most: number; others: readonly PlanStore[] | null };
  /** a drive: where it has been up to now, and what it holds now; `lost`: it is about where COCO believes it is */
  drive?: { trail: readonly LoopFrame[]; lost: boolean };
}

export class PlanPane {
  private readonly picture = document.createElement('canvas');
  private readonly g: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private view: View;
  constructor(readonly canvas: HTMLCanvasElement, readonly world: World) {
    this.picture.width = world.width; this.picture.height = world.height;
    this.view = wholeFloor(world);
    this.g = this.picture.getContext('2d')!;
    this.image = this.g.createImageData(world.width, world.height);
  }
  private squares({ store, most, others }: NonNullable<Shown['search']>) {
    const d = this.image.data, put = (i: number, c: RGB, a: number) => { const k = 4 * i; for (let j = 0; j < 3; j++) d[k + j] += (c[j] - d[k + j]) * a; };
    for (let i = 0; i < store.state.length; i++) {
      const s = store.state[i];
      if (s === NONE) continue;
      if (s === FRONTIER) put(i, NEXT, 1);
      else if (!others) { const cost = store.cost(i, most); if (Number.isNaN(cost)) put(i, DARK.checked, .4); else put(i, heatRgb(cost), .84); }
      else if (others.some((o) => o.state[i] >= CLOSED)) put(i, DARK.checked, .4);
      else put(i, KNOWN, .85);
    }
  }
  draw({ floor, view, start, goal, search, drive }: Shown) {
    const { world } = this, { width, height, resolution: res, origin: [ox, oy] } = world, size = sized(this.canvas);
    this.view = view;
    if (!size) return;
    this.image.data.set(floor);
    if (search) this.squares(search);
    this.g.putImageData(this.image, 0, 0);
    const g = this.canvas.getContext('2d')!, metre = size.w / view.w, coco = Math.max(17, (.35 * metre) / size.px);
    g.imageSmoothingEnabled = metre * res < 2;
    g.drawImage(this.picture, (view.x - ox) / res, height - (view.y + view.h - oy) / res, view.w / res, view.h / res, 0, 0, size.w, size.h);
    const pen = new Brush<readonly [number, number]>(g, size.px, DARK, ([x, y]) => [(x - view.x) * metre, (view.y + view.h - y) * metre]);
    const middle = (i: number): [number, number] => [ox + ((i % width) + .5) * res, oy + (height - Math.floor(i / width) - .5) * res];
    if (search) {
      if (search.store.state.includes(PATH)) pen.line(search.store.pathCells.map(middle), PATH_OVER);
      pen.coco([start[0], start[1]], coco, { heading: start[2] });
    }
    if (drive) {
      const now = drive.trail.at(-1), at = (f: LoopFrame, k: 'pose' | 'truth') => [f[k][0], f[k][1]] as const;
      // where it was carried it did not drive: that stretch is dashed
      const parts: (readonly [number, number])[][] = [[]];
      drive.trail.forEach((f, i) => { const p = at(f, 'truth'), before = i ? at(drive.trail[i - 1], 'truth') : p; if (Math.hypot(p[0] - before[0], p[1] - before[1]) > .3) { pen.line([before, p], [[1.5, DARK.quiet]], [4, 5]); parts.push([]); } parts.at(-1)!.push(p); });
      for (const part of parts) pen.line(part, [[3, drive.lost ? DARK.quiet : DARK.path]]);
      if (drive.lost) pen.line(drive.trail.map((f) => at(f, 'pose')), [[2, DARK.known]]);
      now?.particles?.[0].forEach((x, i) => pen.dot([x, now.particles![1][i]], 1.6, faint(DARK.known, .8)));
      if (now?.chosen) pen.line(now.chosen[0].map((x, i) => [x, now.chosen![1][i]] as const), [[3, DARK.ink]]);
      if (now) { pen.coco(at(now, 'truth'), coco, { heading: now.truth[2] }); if (drive.lost) pen.coco(at(now, 'pose'), coco + 5, { heading: now.pose[2], colour: DARK.known, outline: true }); }
    }
    pen.ring(goal, drive?.lost ? DARK.quiet : DARK.ink);
    pen.frame();
  }
  /** The place under a point of the page, in metres, and its square. */
  under(x: number, y: number): { xy: [number, number]; cell: number } | null {
    const b = this.canvas.getBoundingClientRect(), { width, height, resolution: res, origin: [ox, oy] } = this.world, v = this.view;
    const col = Math.floor((v.x + ((x - b.left) / b.width) * v.w - ox) / res), row = height - 1 - Math.floor((v.y + v.h - ((y - b.top) / b.height) * v.h - oy) / res);
    return row < 0 || col < 0 || row >= height || col >= width ? null : { xy: [ox + (col + .5) * res, oy + (height - row - .5) * res], cell: row * width + col };
  }
}
