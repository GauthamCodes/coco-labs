// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9.1: a small exact copy of two recorded searches, for Home and the lesson "A* against Dijkstra".
 *
 * Source: the committed bundles lab1c_astar and lab1c_dijkstra (public/generated/bundles, from tools/build_catalog.py):
 * coco_lab searching COCO's real Nav2 costmap, both from the same start to the same goal. The bundles hold every event
 * with its numbers (about 1 MB each); this keeps, for every square, the turn on which each search checked it.
 * Nothing is computed here: test/v9_search_race.test.ts checks every square and path against the bundles.
 *
 *   node tools/v9/build_search_race.mjs      -> public/generated/v9/search_race.{json,bin.gz}
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync, gzipSync } from 'node:zlib';

const web = join(dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { u8: Uint8Array, i32: Int32Array, f64: Float64Array };
/** Trace event kinds (coco_lab.trace): 0 push, 1 expand, 2 relax, 3 path */
const EXPAND = 1, PATH = 3;

export function readBundle(id) {
  const dir = join(web, 'public/generated/bundles', id);
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const raw = gunzipSync(readFileSync(join(dir, 'arrays.bin.gz')));
  const array = (name) => {
    const a = manifest.arrays.find((x) => x.name === name);
    return new TYPES[a.dtype](raw.buffer.slice(raw.byteOffset + a.offset, raw.byteOffset + a.offset + a.byte_length));
  };
  return { manifest, array };
}

/** Low and high bytes of the row-wise differences, which is what makes the file small. */
function pack(order, width) {
  const n = order.length, out = new Uint8Array(2 * n);
  for (let i = 0; i < n; i++) {
    const d = (order[i] - (i % width ? order[i - 1] : 0)) & 0xffff;
    out[i] = d & 0xff; out[n + i] = d >> 8;
  }
  return out;
}

export function searchOf(id, width, height) {
  const { manifest, array } = readBundle(id);
  const kind = array('trace.kind'), row = array('trace.row'), col = array('trace.col');
  const order = new Uint16Array(width * height), path = [];
  let checked = 0;
  for (let i = 0; i < kind.length; i++) {
    if (kind[i] === EXPAND) order[row[i] * width + col[i]] = ++checked;
    else if (kind[i] === PATH) path.push([row[i], col[i]]);
  }
  const s = manifest.trace.summary;
  if (checked !== s.expansions || path.length !== s.path_steps + 1) throw new Error(`${id}: the trace does not match its own summary`);
  return { order, meta: { bundle: id, bundle_hash: manifest.content_hash, algorithm: manifest.run.algorithm, checked, path_cost: s.path_cost, path } };
}

export function build() {
  const { manifest, array } = readBundle('lab1c_astar');
  const other = readBundle('lab1c_dijkstra').manifest;
  const { width, height, geo, content_hash } = manifest.map;
  if (other.map.content_hash !== content_hash || `${other.run.goal}` !== `${manifest.run.goal}` || `${other.trace.header.start}` !== `${manifest.trace.header.start}`)
    throw new Error('the two searches do not share a map, start and goal');
  const occupancy = array('map.occupancy'), cost = array('map.cost');
  const astar = searchOf('lab1c_astar', width, height), dijkstra = searchOf('lab1c_dijkstra', width, height);
  const bin = Buffer.concat([occupancy, Uint8Array.from(cost), pack(astar.order, width), pack(dijkstra.order, width)]);
  const meta = {
    schema: 'coco_lab.search_race', version: 1, evidence: 'STACK costmap (nav2_msgs/Costmap from the recorded run); coco_lab searches',
    width, height, resolution: geo.resolution, map_hash: content_hash,
    start: manifest.trace.header.start.slice(0, 2), goal: manifest.run.goal, astar: astar.meta, dijkstra: dijkstra.meta,
  };
  return { meta, bin };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = join(web, 'public/generated/v9');
  mkdirSync(out, { recursive: true });
  const { meta, bin } = build();
  writeFileSync(join(out, 'search_race.json'), JSON.stringify(meta) + '\n');
  const gz = gzipSync(bin, { level: 9 });
  writeFileSync(join(out, 'search_race.bin.gz'), gz);
  console.log(`search race: ${meta.width} x ${meta.height}, A* ${meta.astar.checked}, Dijkstra ${meta.dijkstra.checked} squares; ${gz.length} bytes`);
}
