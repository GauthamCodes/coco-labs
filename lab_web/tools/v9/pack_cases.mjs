// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: four recordings of COCO's real software in Gazebo in which it lost its place, for chapter 13 of Learn. Once a
 * second: where COCO was, where it believed it was, and what its laser saw; and the moment the two places part. The
 * recordings are Case Files, the moments are those of the old puzzle "Case File detective" (generated/play/levels.json),
 * and src/arena/moments.ts finds them again here.
 *
 *   node tools/v9/pack_cases.mjs      (in lab_web/)  -> src/lesson/data/cases.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { createServer } from 'vite';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '../..');
/** What is kept: every 5th beam, and up to 25 seconds after the moment. Before it COCO stands still. */
const BEAMS = 5, AFTER = 250;
/** Where the laser sits on COCO (lidar_joint in gazebo_models/urdf/coco_robo2.xacro). */
const MOUNT = [-0.09, 0.10];
const { levels } = JSON.parse(readFileSync(join(WEB, 'public/generated/play/levels.json'), 'utf-8')).challenges['case-file-detective'];

/** As pack() in make_chapters.py: 16-bit columns of differences from row to row; 32767: nothing was measured. */
function pack(rows, unit) {
  const columns = rows[0].length, n = rows.length * columns, bytes = new Uint8Array(2 * n);
  for (let c = 0; c < columns; c++) for (let r = 0, before = 0; r < rows.length; r++) {
    const v = Number.isFinite(rows[r][c]) ? Math.round(rows[r][c] / unit) : 32767, step = (v - before) & 0xffff, i = c * rows.length + r;
    bytes[i] = step & 255; bytes[n + i] = step >> 8; before = v;
  }
  return { rows: rows.length, columns, unit, data: gzipSync(bytes, { level: 9 }).toString('base64') };
}

const server = await createServer({ root: WEB, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const load = (path) => server.ssrLoadModule(path);
  const { parseConverted } = await load('/src/arena/replay.ts'), { findMoments } = await load('/src/arena/moments.ts');
  const { readScans, SCAN_CHANNEL } = await load('/src/arena/replay_case.ts'), { readRun } = await load('/src/schemas/mcap.ts');
  const { create } = await import('@bufbuild/protobuf'), { WorldGridSchema } = await load('/src/schemas/gen/coco/world/v1/world_pb.ts');
  // the viewer is handed a map; none of what is kept here comes from it
  const grid = create(WorldGridSchema, { mapId: 'none', width: 1, height: 1, resolution: 1, occupancy: new Uint8Array(1), blocked: new Uint8Array(1) });
  const cases = [];
  for (const { id, casefile, moment, ticks } of levels) {
    const bytes = new Uint8Array(readFileSync(join(WEB, 'casefiles', `${casefile}.mcap`)));
    const rec = await parseConverted(bytes, grid), { divergence } = findMoments(rec);
    if (divergence.tick !== moment.tick || rec.ticks.length !== ticks) throw new Error(`${casefile}: another moment than the puzzle's`);
    const { lidar, scans } = readScans((await readRun(bytes)).messages.filter((m) => m.channel === SCAN_CHANNEL));
    const beliefs = [...rec.families].sort((a, b) => a[0] - b[0]).flatMap(([tick, fs]) => fs.filter((f) => f.channel === 'coco.estimate.pose.v1' && String(f.scalars?.estimator) === divergence.source).map((f) => ({ tick, at: [f.columns.x[0], f.columns.y[0], f.columns.theta[0]].map(Number) })));
    const every = casefile.startsWith('lab5') ? 5 : 10, poses = [], seen = [], at = [];
    let b = -1, s = -1;
    rec.ticks.forEach((t, k) => {
      while (b + 1 < beliefs.length && beliefs[b + 1].tick <= t.tick) b++;
      while (s + 1 < scans.length && scans[s + 1].t <= rec.caseT0 + k * 0.1 + 1e-6) s++;
      if ((k % every && t.tick !== divergence.tick) || t.tick > divergence.tick + AFTER || s < 0) return;
      at.push([t.tick]);
      poses.push([...t.truth.slice(0, 3), ...(b < 0 ? t.truth.slice(0, 3) : beliefs[b].at)]);
      seen.push(Array.from({ length: Math.ceil(lidar.samples / BEAMS) }, (_, i) => scans[s].ranges[i * BEAMS]).map((v) => (v < lidar.range_max - 0.05 ? v : NaN)));
    });
    cases.push({ id, casefile, moment: divergence.tick, off: Number(divergence.error_m.toFixed(1)), at: pack(at, 1), poses: pack(poses, 0.01), scans: pack(seen, 0.05) });
    console.log(id, casefile, at.length, 'moments kept, from', at[0][0], 'to', at.at(-1)[0], '- parts at', divergence.tick, divergence.error_m.toFixed(2), 'm');
    cases.lidar = { from: Number(lidar.angle_min.toFixed(4)), step: Number(((BEAMS * (lidar.angle_max - lidar.angle_min)) / (lidar.samples - 1)).toFixed(6)), mount: MOUNT };
  }
  const out = JSON.stringify({ lidar: cases.lidar, cases }) + '\n';
  writeFileSync(join(WEB, 'src/lesson/data/cases.json'), out);
  console.log(`cases.json: ${Math.round(out.length / 1000)} kB`);
} finally { await server.close(); }
