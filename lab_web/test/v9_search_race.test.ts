// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the two searches replayed on Home and in the lesson are the two recorded ones, square for square. The small file
 * (tools/v9/build_search_race.mjs) is read with the page's own reader and compared with the committed bundles, which
 * are read with the site's bundle decoder: two readers that share no code with the builder.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { boundedGunzip } from '../src/bundle/gzip';
import type { DecodedBundle } from '../src/bundle/model';
import { DARK, PATH_OVER } from '../src/design/brush';
import { decodeRace, SearchPainter, type Race } from '../src/design/search_race';
import { LAB_WEB, loadDir } from './helpers';

const file = (name: string) => new Uint8Array(readFileSync(join(LAB_WEB, 'public/generated/v9', name)));
const EXPAND = 1, PATH = 3;
/** What the recording says, read from its events: the turn each square was checked on, and the path. */
function recorded(b: DecodedBundle) {
  const { kind, row, col } = b.trace.events, order = new Uint16Array(b.map.width * b.map.height), path: [number, number][] = [];
  let turn = 0;
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] === EXPAND) order[row[i] * b.map.width + col[i]] = ++turn;
    else if (kind[i] === PATH) path.push([row[i], col[i]]);
  }
  return { order, path, checked: turn };
}

let race: Race;
const bundles: Record<'astar' | 'dijkstra', DecodedBundle> = {} as never;
beforeAll(async () => {
  const meta = JSON.parse(new TextDecoder().decode(file('search_race.json')));
  race = decodeRace(meta, await boundedGunzip(file('search_race.bin.gz'), 6 * meta.width * meta.height));
  for (const id of ['astar', 'dijkstra'] as const) bundles[id] = await loadDir(join(LAB_WEB, 'public/generated/bundles', 'lab1c_' + id));
});

describe('V9 the two recorded searches', () => {
  it.each([['astar', 7100], ['dijkstra', 33374]] as const)('%s: every square, its turn and the path are the recording’s; %i squares checked', (id, count) => {
    const search = race[id], b = bundles[id], truth = recorded(b);
    expect([search.bundle, b.contentHash]).toEqual(['lab1c_' + id, (search as typeof search & { bundle_hash: string }).bundle_hash]);
    expect([search.checked, truth.checked, b.trace.summary.expansions]).toEqual([count, count, count]);
    expect(Buffer.compare(Buffer.from(search.order.buffer), Buffer.from(truth.order.buffer))).toBe(0);
    expect(search.path).toEqual(truth.path);
    expect([search.path[0], search.path.at(-1)]).toEqual([race.start, race.goal]);
    // the replay walks the squares by turn: turn n is the square whose turn is n, and every turn has one
    expect(search.seq).toHaveLength(count + 1);
    for (let turn = 1; turn <= count; turn++) if (truth.order[search.seq[turn]] !== turn) throw new Error(`turn ${turn} replays the wrong square`);
  });

  it('both searched the same floor, from the same start to the same goal, and their paths cost exactly the same', () => {
    const { astar, dijkstra } = bundles;
    expect(astar.map.contentHash).toBe(dijkstra.map.contentHash);
    expect([astar.run.start, astar.run.goal]).toEqual([dijkstra.run.start, dijkstra.run.goal]);
    expect([race.start, race.goal]).toEqual([astar.run.start, astar.run.goal]);
    expect(Buffer.compare(Buffer.from(race.occupancy), Buffer.from(astar.map.occupancy))).toBe(0);
    expect([...race.cost]).toEqual([...astar.map.cost!]);
    expect(race.astar.path_cost).toBe(race.dijkstra.path_cost);
    expect([race.astar.path_cost, race.dijkstra.path_cost]).toEqual([astar.trace.summary.path_cost, dijkstra.trace.summary.path_cost]);
  });
});

describe('V9 the picture of a search', () => {
  /** Enough of a canvas to catch what is drawn on it: the floor's pixels, and the points of the path. */
  function canvas(width: number, height: number) {
    const drawn = { pixels: new Uint8ClampedArray(), points: [] as [number, number][] };
    const context = new Proxy({}, { set: () => true, get: (_, name) => (...a: never[]) => {
      if (name === 'createImageData') return { data: new Uint8ClampedArray(4 * a[0] * a[1]) };
      if (name === 'putImageData') drawn.pixels = (a[0] as ImageData).data;
      if (name === 'moveTo' || name === 'lineTo') drawn.points.push([a[0], a[1]]);
    } });
    return { drawn, element: { clientWidth: width, clientHeight: height, getContext: () => context } as unknown as HTMLCanvasElement };
  }
  afterEach(() => { vi.unstubAllGlobals(); });
  /** The floor and the path as drawn after each of these turns. `floor[i]` is the colour of square i, counted from the top left. */
  function draw(turns: number[]) {
    const { width: w, height: h } = race, floor = canvas(w, h), screen = canvas(w, h);
    vi.stubGlobal('document', { createElement: () => floor.element });
    vi.stubGlobal('window', { devicePixelRatio: 1 });
    const painter = new SearchPainter(screen.element, race, race.astar);
    return turns.map((turn) => {
      painter.show(turn);
      const d = floor.drawn.pixels;
      return { floor: Array.from(race.occupancy, (_, i) => `${d[4 * i]},${d[4 * i + 1]},${d[4 * i + 2]}`), path: [...screen.drawn.points] };
    });
  }
  /** How many squares of the picture are not what the recording says. */
  const wrong = (drawn: (i: number) => boolean, recorded: (i: number) => boolean) => race.occupancy.reduce((n, _, i) => n + Number(drawn(i) !== recorded(i)), 0);

  it('after turn n exactly the squares checked by then are coloured, and the path is drawn only at the end', () => {
    const [before, half, end] = draw([0, 3000, race.astar.checked]), { order } = race.astar;
    // a map's first row is its north edge (coco_lab/grid.py), so squares are counted from the top left of the picture
    expect(wrong((i) => before.floor[i] === DARK.blocked.join(), (i) => race.occupancy[i] !== 0)).toBe(0);
    expect(wrong((i) => half.floor[i] !== before.floor[i], (i) => order[i] > 0 && order[i] <= 3000)).toBe(0);
    expect(wrong((i) => end.floor[i] !== before.floor[i], (i) => order[i] > 0)).toBe(0);
    expect([before.path.length, half.path.length, end.path.length]).toEqual([0, 0, race.astar.path.length]);
  });

  it('the key under the maps shows the colours the maps are drawn in', () => {
    const [half] = draw([3000, race.astar.checked]), css = readFileSync(join(LAB_WEB, 'src/design/replay.css'), 'utf-8'), design = readFileSync(join(LAB_WEB, 'src/design/design.css'), 'utf-8');
    const of = (k: string) => css.match(new RegExp(`\\[data-k='${k}'\\] \\{[^}]*background: ([^;]+);`))![1], key = (k: string) => { const v = of(k), hex = v.startsWith('#') ? v : design.match(new RegExp(`${v.slice(4, -1)}: (#\\w{6});`))![1]; return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)).join(','); };
    expect(half.floor).toContain(key('now'));
    expect(half.floor).toContain(key('near'));
    expect(half.floor).toContain(key('blocked'));
    expect([key('wall'), of('path')]).toEqual([DARK.wall.join(','), PATH_OVER.at(-1)![1]]);
    expect(design).toContain(`--go: ${DARK.path};`);
  });

  it('north is at the top: the plan ROS 2 published for this search ends north of its start, so the drawn path climbs', () => {
    const { x, y } = bundles.astar.recording!.streams.plan!, { origin, resolution } = bundles.astar.map.geo!;
    const row = (m: number) => race.height - 1 - Math.floor((m - origin[1]) / resolution), col = (m: number) => Math.floor((m - origin[0]) / resolution);
    expect(race.astar.path).toEqual(Array.from(x, (_, i) => [row(y[i]), col(x[i])]));
    expect(y.at(-1)!).toBeGreaterThan(y[0]);
    const path = draw([race.astar.checked])[0].path;
    expect(path.at(-1)![1], 'the picture is mirrored: north is at the bottom').toBeLessThan(path[0][1]);
    expect(Math.sign(path.at(-1)![0] - path[0][0])).toBe(Math.sign(x.at(-1)! - x[0]));
  });
});
