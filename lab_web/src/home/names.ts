// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: where the names of COCO's parts stand: beside the robot, never on it, on another name or over the edge, and as
 * near to their part as that allows. It is worked out from what is on screen (CocoStage.seen), once COCO has stopped
 * moving, so it holds at every angle and size. A part hidden behind the others gets no name.
 */

/** Which part is seen in each square of a coarse grid over the picture: 0 none, 1.. the asked parts, 255 another part, 254 its dark shadow. */
export interface Seen { cols: number; rows: number; /** the picture, CSS pixels */ w: number; h: number; id: Uint8Array }
export interface Placed { /** the name's top left corner */ x: number; y: number; /** its line, from the part to the name */ from: [number, number]; to: [number, number] }

const EDGE = 8, GAP = 5, AIR = 9, TURNS = 40, STEP = 6;
type Box = [number, number, number, number];
const apart = (a: Box, b: Box, by: number) => a[2] + by <= b[0] || b[2] + by <= a[0] || a[3] + by <= b[1] || b[3] + by <= a[1];
const side = (a: readonly number[], b: readonly number[], p: readonly number[]) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const crosses = (a: Placed, b: Placed) => side(a.from, a.to, b.from) * side(a.from, a.to, b.to) < 0 && side(b.from, b.to, a.from) * side(b.from, b.to, a.to) < 0;

/** The middle of what is seen of a part: the seen square nearest to its centre. Null when (almost) none of it is seen. */
export function middleOf(s: Seen, id: number): [number, number] | null {
  let n = 0, sx = 0, sy = 0;
  for (let i = 0; i < s.id.length; i++) if (s.id[i] === id) { n++; sx += i % s.cols; sy += Math.floor(i / s.cols); }
  if (n < 5) return null;
  let best = 0, d = Infinity;
  for (let i = 0; i < s.id.length; i++) if (s.id[i] === id) { const q = (i % s.cols - sx / n) ** 2 + (Math.floor(i / s.cols) - sy / n) ** 2; if (q < d) { d = q; best = i; } }
  return [(best % s.cols + 0.5) * s.w / s.cols, (Math.floor(best / s.cols) + 0.5) * s.h / s.rows];
}

/** sizes: each name's width and height, CSS pixels; name i belongs to part i + 1. margin: how far the picture goes past the page's text at either side; names keep out of there if they can. */
export function placeNames(s: Seen, sizes: readonly (readonly [number, number])[], margin = 0): (Placed | null)[] {
  const { cols, rows, w, h } = s, cw = w / cols, ch = h / rows;
  const sum = new Uint32Array((cols + 1) * (rows + 1));
  for (let r = 0; r < rows; r++) for (let c = 0, run = 0; c < cols; c++) { run += s.id[r * cols + c] ? 1 : 0; sum[(r + 1) * (cols + 1) + c + 1] = sum[r * (cols + 1) + c + 1] + run; }
  const clear = ([x0, y0, x1, y1]: Box) => {
    const c0 = Math.max(0, Math.floor((x0 - GAP) / cw)), c1 = Math.min(cols, Math.ceil((x1 + GAP) / cw)), r0 = Math.max(0, Math.floor((y0 - GAP) / ch)), r1 = Math.min(rows, Math.ceil((y1 + GAP) / ch));
    return sum[r1 * (cols + 1) + c1] - sum[r0 * (cols + 1) + c1] - sum[r1 * (cols + 1) + c0] + sum[r0 * (cols + 1) + c0] === 0;
  };
  const options = sizes.map(([nw, nh], i) => {
    const at = middleOf(s, i + 1), out: { p: Placed; box: Box; cost: number }[] = [];
    if (!at) return out;
    for (let k = 0; k < TURNS; k++) {
      const a = k / TURNS * 2 * Math.PI, dx = Math.cos(a), dy = Math.sin(a), beside = Math.abs(dx) > 0.4;
      let over = 0;
      for (let r = STEP; r < Math.max(w, h) * 0.6; r += STEP) {
        const x = at[0] + dx * r, y = at[1] + dy * r;
        if (x < 0 || y < 0 || x >= w || y >= h) break;
        const id = s.id[Math.floor(y / ch) * cols + Math.floor(x / cw)];
        if (id) over += id === i + 1 ? 0.6 : 2.5;   // a line that runs over other parts is hard to follow
        const left = beside ? (dx > 0 ? x + 5 : x - 5 - nw) : x - nw / 2, top = beside ? y - nh / 2 : dy > 0 ? y + 1 : y - 1 - nh;
        const box: Box = [left, top, left + nw, top + nh];
        if (left < EDGE || top < EDGE || box[2] > w - EDGE || box[3] > h - EDGE || !clear(box)) continue;
        out.push({ p: { x: left, y: top, from: at, to: [x, y] }, box, cost: r + over * STEP + (left < margin || box[2] > w - margin ? 80 : 0) });
        break;   // further out in this direction is only worse
      }
    }
    return out.sort((p, q) => p.cost - q.cost);
  });
  // each takes its best place in turn, then again now that it knows where the others are
  const pick: ((typeof options)[number][number] | null)[] = sizes.map(() => null);
  for (let round = 0; round < 4; round++) for (let i = 0; i < pick.length; i++) {
    let best: (typeof pick)[number] = null, low = Infinity;
    for (const o of options[i]) {
      if (o.cost >= low) break;
      let cost = o.cost;
      for (let j = 0; j < pick.length; j++) {
        const q = j === i ? null : pick[j];
        if (!q) continue;
        if (!apart(o.box, q.box, AIR)) cost += 10_000;
        if (crosses(o.p, q.p)) cost += 160;
      }
      if (cost < low) { low = cost; best = o; }
    }
    pick[i] = low < 10_000 ? best : null;
  }
  return pick.map((o) => o?.p ?? null);
}
