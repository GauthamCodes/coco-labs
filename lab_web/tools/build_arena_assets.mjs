// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * The Arena's runtime assets, written into public/generated/ before every
 * build (M1.5; `npm run build` runs this first):
 *
 *   arena/coco_lab.zip      coco_lab's sources (stdlib only), unpacked into
 *                           Pyodide's file system: no wheel, no micropip
 *   arena/coco_arena_v1.json  the World Spec's canonical bytes (worlds/)
 *   arena/coco_arena_v2.json  World Spec v2, the terrain (M4.3; ADR 0007)
 *   arena/manifest.json     sha256 of each, the Pyodide version, sizes
 *   pyodide/                Pyodide itself, SELF-HOSTED from the pinned npm
 *                           package (same origin: no CDN connection), with
 *                           python_stdlib.zip trimmed to what the Arena uses
 *                           (tools/arena_stdlib.txt; see docs/v2/COLDSTART.md)
 *
 * Deterministic: files in sorted order, fixed zip timestamps, so two builds
 * give identical bytes (CI builds twice and compares).
 *
 *   node tools/build_arena_assets.mjs [--full-stdlib]
 */

import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, '..');
const repo = join(web, '..');
const out = join(web, 'public', 'generated');
const FULL_STDLIB = process.argv.includes('--full-stdlib');
const PYODIDE = join(web, 'node_modules', 'pyodide');
const PYODIDE_FILES = ['pyodide.mjs', 'pyodide.asm.mjs', 'pyodide.asm.wasm', 'pyodide-lock.json'];

const sha256 = (b) => createHash('sha256').update(b).digest('hex');

// -- a minimal, deterministic zip writer (deflate, fixed 1980-01-01 times) --
const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function zip(entries) {
  const parts = [];
  const central = [];
  let offset = 0;
  const DOS_TIME = 0;
  const DOS_DATE = (0 << 9) | (1 << 5) | 1; // 1980-01-01
  for (const [name, data] of entries) {
    const nameBuf = Buffer.from(name, 'utf-8');
    const comp = deflateRawSync(data, { level: 9 });
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt16LE(DOS_TIME, 10); local.writeUInt16LE(DOS_DATE, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26); local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(8, 10); c.writeUInt16LE(DOS_TIME, 12); c.writeUInt16LE(DOS_DATE, 14);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBuf.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}

function walk(dir) {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? (n === '__pycache__' ? [] : walk(p)) : [p];
  });
}

/** The stdlib, trimmed to the modules tools/arena_stdlib.txt lists. */
export function trimmedStdlib(fullZip, keepList) {
  // read the full zip's central directory, keep the listed entries' bytes
  const buf = fullZip;
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const keep = keepList.map((k) => k.trim()).filter((k) => k && !k.startsWith('#'));
  const wanted = (name) => keep.some((k) => k === '/' || (k.endsWith('/') ? name.startsWith(k) : name === k));
  const entries = [];
  for (let i = 0; i < n; i += 1) {
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30);
    const clen = buf.readUInt16LE(p + 32);
    const lho = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf-8');
    p += 46 + nlen + xlen + clen;
    if (name.endsWith('/') || !wanted(name)) continue;
    const lnlen = buf.readUInt16LE(lho + 26);
    const lxlen = buf.readUInt16LE(lho + 28);
    const data = buf.subarray(lho + 30 + lnlen + lxlen, lho + 30 + lnlen + lxlen + csize);
    entries.push([name, method === 8 ? inflateRawSync(data) : Buffer.from(data)]);
  }
  entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return { zip: zip(entries), files: entries.length, entries };
}

/**
 * COCO's top-down silhouette, from the Gazebo chassis mesh (M1.6).
 *
 * gazebo_models/meshes/base.stl is in millimetres (xacro mesh_scale 0.001)
 * with Y up: its X spans the chassis length (240 mm) and Z its width
 * (274 mm). The chassis collision box (coco_robo2.xacro, chassis_collision)
 * is centred at mesh (-120, *, -80) mm, and coco_config's CHASSIS_FRONT_X
 * = 0.120 puts that centre on base_link. So the outline in base_link metres
 * is the convex hull of the mesh's (x, z) points, shifted by (+120, +80) mm.
 * The hull is symmetric front/back and left/right, so no sign is assumed.
 */
export function robotOutline(stl) {
  const n = stl.readUInt32LE(80);
  const pts = new Map();
  for (let i = 0; i < n; i += 1) {
    for (let k = 0; k < 3; k += 1) {
      const o = 84 + 50 * i + 12 + 12 * k;
      const x = Math.round(stl.readFloatLE(o) * 10) / 10;
      const z = Math.round(stl.readFloatLE(o + 8) * 10) / 10;
      pts.set(`${x},${z}`, [x, z]);
    }
  }
  const p = [...pts.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const h = [];
    for (const q of list) {
      while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop();
      h.push(q);
    }
    return h.slice(0, -1);
  };
  const hull = [...half(p), ...half([...p].reverse())];
  return hull.map(([x, z]) => [Math.round((x + 120) * 10) / 10000, Math.round((z + 80) * 10) / 10000]);
}

/**
 * Assign every coco_lab module to a pack and check the imports respect the
 * split: core imports only core; a pack imports core, itself, or a pack it
 * `requires`. Relative imports (`from .x import`, `from . import x`) and
 * absolute `coco_lab.x` ones are read from the source; a violation stops
 * the build (a lazily loaded module must never be needed before its pack).
 */
export function splitPacks(files, defs) {
  const packOf = new Map();
  const listed = new Map();
  for (const [name, d] of Object.entries(defs)) {
    for (const m of d.modules) {
      const key = `coco_lab/${m}`;
      if (listed.has(key)) throw new Error(`arena_packs.json: ${m} is in both ${listed.get(key)} and ${name}`);
      listed.set(key, name);
    }
  }
  const names = new Set(files.map(([n]) => n));
  for (const key of listed.keys()) if (!names.has(key)) throw new Error(`arena_packs.json lists ${key}, which does not exist`);
  for (const [n] of files) packOf.set(n, listed.get(n) ?? 'core');
  const modPack = (mod) => packOf.get(`coco_lab/${mod}.py`) ?? packOf.get(`coco_lab/${mod}/__init__.py`);
  const errors = [];
  for (const [n, buf] of files) {
    const me = packOf.get(n);
    const allowed = new Set(['core', me, ...(me === 'core' ? [] : defs[me].requires)]);
    const text = buf.toString('utf-8');
    const deps = new Set();
    for (const m of text.matchAll(/^\s*from \.([A-Za-z_][\w]*)[\w.]* import /gm)) deps.add(m[1]);
    for (const m of text.matchAll(/^\s*from \. import ([\w, ]+)/gm)) for (const x of m[1].split(',')) deps.add(x.trim());
    for (const m of text.matchAll(/^\s*(?:from|import) coco_lab\.([A-Za-z_]\w*)/gm)) deps.add(m[1]);
    for (const d of deps) {
      const p = modPack(d);
      if (p === undefined) continue; // a name imported from a package __init__, not a module
      if (!allowed.has(p)) errors.push(`${n} (${me}) imports ${d} (${p})`);
    }
  }
  if (errors.length) throw new Error(`arena packs: imports cross packs:\n  ${errors.join('\n  ')}`);
  return packOf;
}

function main() {
  // arena
  const arenaDir = join(out, 'arena');
  rmSync(arenaDir, { recursive: true, force: true });
  mkdirSync(arenaDir, { recursive: true });
  const src = join(repo, 'coco_lab', 'coco_lab');
  // R1: a pack may also carry the benchmark suites (benchmarks/*.json, in the experiments pack)
  // R2: templates/ holds algorithm files (user code the Studio loads as text), never modules
  // R4: course/ holds the course's exercises (JSON) and its starter/solution files (user code, data)
  const all = walk(src).filter((f) => !f.includes('/templates/') && (f.endsWith('.py') || f.endsWith('link_limits.json') || /\/(levels|benchmarks|course)\/[^/]+\.json$/.test(f) || /\/(ros2_package|level_package)\/[^/]+\.tmpl$/.test(f)))
    .map((f) => [`coco_lab/${relative(src, f)}`, readFileSync(f)]);
  // M2.2: split into packs (tools/arena_packs.json); core = everything not in a lens pack
  const { packs: packDefs } = JSON.parse(readFileSync(join(here, 'arena_packs.json'), 'utf-8'));
  const packOf = splitPacks(all, packDefs);
  const entries = all.filter(([name]) => packOf.get(name) === 'core');
  const cocoZip = zip(entries);
  writeFileSync(join(arenaDir, 'coco_lab.zip'), cocoZip);
  const packs = {};
  for (const name of Object.keys(packDefs)) {
    const files = all.filter(([n]) => packOf.get(n) === name);
    const z = zip(files);
    const file = `coco_lab_${name}.zip`;
    writeFileSync(join(arenaDir, file), z);
    packs[name] = { file, bytes: z.length, sha256: sha256(z), requires: packDefs[name].requires,
      // the modules the worker imports after unpacking: Python only (G1.11: a pack may carry data, the level's rounds)
      modules: files.filter(([n]) => n.endsWith('.py') && !n.includes('/course/files/')).map(([n]) => n.replace(/^coco_lab\//, '').replace(/\.py$/, '').replace(/\//g, '.')) };
  }
  const spec = readFileSync(join(repo, 'worlds', 'coco_arena_v1.json'));
  writeFileSync(join(arenaDir, 'coco_arena_v1.json'), spec);
  // M4.3: World Spec v2 (the terrain), chosen by ?world=v2; v1 stays every default
  const specV2 = readFileSync(join(repo, 'worlds', 'coco_arena_v2.json'));
  writeFileSync(join(arenaDir, 'coco_arena_v2.json'), specV2);
  // G1: the COCO Depot (World Spec v3), the game's level: canonical bytes from tools/g1/depot_json.py
  const specDepot = readFileSync(join(repo, 'worlds', 'coco_depot_v1.json'));
  writeFileSync(join(arenaDir, 'coco_depot_v1.json'), specDepot);
  // owner request 2026-10-24: Fetch by colour's level, the Depot plus four rods (tools/g1/depot_json.py --variant colours)
  const specColours = readFileSync(join(repo, 'worlds', 'coco_depot_colours_v1.json'));
  writeFileSync(join(arenaDir, 'coco_depot_colours_v1.json'), specColours);
  // R3.1: COCO-Bench v1's cluttered Depot (worlds/tools/make_coco_depot_clutter_v1.py)
  const specClutter = readFileSync(join(repo, 'worlds', 'coco_depot_clutter_v1.json'));
  writeFileSync(join(arenaDir, 'coco_depot_clutter_v1.json'), specClutter);
  const outline = robotOutline(readFileSync(join(repo, 'gazebo_models', 'meshes', 'base.stl')));
  writeFileSync(join(arenaDir, 'robot_outline.json'), JSON.stringify({
    source: 'gazebo_models/meshes/base.stl (convex hull of x-z, mm -> base_link m; build_arena_assets.mjs)',
    frame: 'base_link, x forward, metres', polygon: outline,
  }) + '\n');

  // R1: what the Workbench serves -- the benchmark suites, their committed reference results
  // (docs/v2/r1/bench/: summary, spec, manifest and results of each) and the datasets index
  const r1Dir = join(out, 'r1');
  rmSync(r1Dir, { recursive: true, force: true });
  mkdirSync(join(r1Dir, 'benchmarks'), { recursive: true });
  const suiteDir = join(src, 'benchmarks');
  if (existsSync(suiteDir)) {
    for (const f of readdirSync(suiteDir).filter((n) => n.endsWith('.json')).sort()) copyFileSync(join(suiteDir, f), join(r1Dir, 'benchmarks', f));
  }
  const benchDir = join(repo, 'docs', 'v2', 'r1', 'bench');
  if (existsSync(benchDir)) {
    for (const f of walk(benchDir).filter((p) => /(summary|spec|manifest)\.json$|results\.csv$|README\.md$/.test(p))) {
      const to = join(r1Dir, 'bench', relative(benchDir, f));
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(f, to);
    }
  }
  const datasets = join(repo, 'docs', 'v2', 'r1', 'datasets', 'index.json');
  if (existsSync(datasets)) copyFileSync(datasets, join(r1Dir, 'datasets.json'));
  // V9: every set's real routes (docs/v9/data/sets/routes.json, tools/v9/make_set_routes.py) with the walls of its floor
  const routesFile = join(repo, 'docs', 'v9', 'data', 'sets', 'routes.json');
  if (existsSync(routesFile)) {
    const { sets } = JSON.parse(readFileSync(routesFile, 'utf-8')), floors = {}, cm = (v) => Math.round(v * 100);
    for (const world of new Set(Object.values(sets).map((s) => s.world))) {
      const w = JSON.parse(readFileSync(join(arenaDir, `${world}.json`), 'utf-8')), [dx, dy] = w.world_to_map, b = w.bounds;
      floors[world] = { size: [cm(b.x_max - b.x_min), cm(b.y_max - b.y_min)], origin: [cm(b.x_min + dx), cm(b.y_min + dy)],
        boxes: w.boxes.map((x) => [cm(x.center[0] - x.size[0] / 2 + dx), cm(x.center[1] - x.size[1] / 2 + dy), cm(x.size[0]), cm(x.size[1])]) };
    }
    writeFileSync(join(r1Dir, 'sets.json'), JSON.stringify({ floors, sets }) + '\n');
  }

  // V9: every run behind Research's questions (docs/v9/data/answers/, tools/v9/make_answers.py), one file per question
  const answersFrom = join(repo, 'docs', 'v9', 'data', 'answers'), answersTo = join(out, 'answers');
  rmSync(answersTo, { recursive: true, force: true });
  if (existsSync(answersFrom)) {
    for (const id of readdirSync(answersFrom).sort().filter((name) => existsSync(join(answersFrom, name, 'summary.json')))) {
      const from = (name) => readFileSync(join(answersFrom, id, name), 'utf-8');
      const summary = JSON.parse(from('summary.json')), spec = JSON.parse(from('spec.json')), made = JSON.parse(from('manifest.json'));
      mkdirSync(join(answersTo, id), { recursive: true });
      writeFileSync(join(answersTo, id, 'answer.json'), JSON.stringify({
        plan: { spec, id: made.experiment, world_sha256: spec.world_sha256, scenarios: [], scenario_info: summary.scenario_info, sweep_points: [{}], n_runs: made.n_runs },
        summary, records: from('runs.jsonl').trim().split('\n').map((line) => { const { series: _, ...r } = JSON.parse(line); return r; }),
      }) + '\n');
      copyFileSync(join(answersFrom, id, 'results.csv'), join(answersTo, id, 'results.csv'));
    }
  }

  // R2.6: the leaderboard (leaderboard/index.json, ranked by tools/r2/leaderboard.py index) and
  // each submission's file, which the Studio opens (shown, never run without consent)
  const r2Dir = join(out, 'r2');
  // R3 Part A: generated from leaderboard/results/ by build_catalog.py (which runs first) as
  // generated/leaderboard_index.json; MOVED here, so it ships once (a second run of this script
  // without the catalog keeps the board it made before)
  const board = join(out, 'leaderboard_index.json');
  const prevBoard = join(r2Dir, 'leaderboard.json');
  const boardBytes = existsSync(board) ? readFileSync(board) : existsSync(prevBoard) ? readFileSync(prevBoard) : null;
  rmSync(r2Dir, { recursive: true, force: true });
  mkdirSync(join(r2Dir, 'submissions'), { recursive: true });
  if (boardBytes) writeFileSync(join(r2Dir, 'leaderboard.json'), boardBytes);
  rmSync(board, { force: true });
  // R2.7: MODEL vs STACK for the files that ran as ROS 2 nodes (docs/v2/r2/data/r27/stack.json)
  // R3.5: Model vs ROS 2 (docs/v2/r3/data/r35/gap.json, tools/r3/gap.py) and the paired runs it offers
  const r3Dir = join(out, 'r3');
  rmSync(r3Dir, { recursive: true, force: true });
  const gapFile = join(repo, 'docs', 'v2', 'r3', 'data', 'r35', 'gap.json');
  if (existsSync(gapFile)) {
    mkdirSync(r3Dir, { recursive: true });
    copyFileSync(gapFile, join(r3Dir, 'gap.json'));
    for (const d of JSON.parse(readFileSync(gapFile, 'utf-8')).downloads ?? []) {
      if (!/^r3\/paired\/[\w.-]+$/.test(d.path)) throw new Error(`gap.json: download path ${d.path} is not r3/paired/<file>`);
      mkdirSync(join(out, 'r3', 'paired'), { recursive: true });
      copyFileSync(join(repo, 'docs', 'v2', 'r3', 'data', 'r35', 'paired', d.path.slice('r3/paired/'.length)), join(out, d.path));
    }
    // v8.0.1: the same rows counted on the routes that ROS 2's flat map has (docs/v8.0.1/checks/ros2_ends.py); the pages count from this one
    copyFileSync(join(repo, 'docs', 'v8.0.1', 'data', 'ros2_same_ends.json'), join(r3Dir, 'same_ends.json'));
  }
  // v8.0.1: without the routes that begin or end on the Depot's raised floor, which ROS 2's flat map does not have (docs/v8.0.1/checks/ros2_panel.py)
  const stackFile = join(repo, 'docs', 'v8.0.1', 'data', 'ros2_panel.json');
  if (existsSync(stackFile)) copyFileSync(stackFile, join(r2Dir, 'stack.json'));
  const subs = join(repo, 'leaderboard', 'submissions');
  if (existsSync(subs)) {
    for (const f of walk(subs).filter((p) => p.endsWith('/algorithm.py')).sort()) {
      const [suite, name] = relative(subs, f).split('/');
      mkdirSync(join(r2Dir, 'submissions', suite), { recursive: true });
      copyFileSync(f, join(r2Dir, 'submissions', suite, `${name}.py`));
    }
  }

  // pyodide, self-hosted
  const pyDir = join(out, 'pyodide');
  rmSync(pyDir, { recursive: true, force: true });
  mkdirSync(pyDir, { recursive: true });
  const pyodideVersion = JSON.parse(readFileSync(join(PYODIDE, 'package.json'), 'utf-8')).version;
  const files = {};
  for (const f of PYODIDE_FILES) {
    copyFileSync(join(PYODIDE, f), join(pyDir, f));
    files[f] = { bytes: statSync(join(pyDir, f)).size, sha256: sha256(readFileSync(join(pyDir, f))) };
  }
  const fullStd = readFileSync(join(PYODIDE, 'python_stdlib.zip'));
  let std;
  let stdFiles;
  if (FULL_STDLIB) {
    std = fullStd;
    stdFiles = 'all';
  } else {
    const t = trimmedStdlib(fullStd, readFileSync(join(here, 'arena_stdlib.txt'), 'utf-8').split('\n'));
    std = t.zip;
    stdFiles = t.files;
  }
  writeFileSync(join(pyDir, 'python_stdlib.zip'), std);
  files['python_stdlib.zip'] = { bytes: std.length, sha256: sha256(std), entries: stdFiles,
    full_bytes: fullStd.length };

  const manifest = {
    pyodide: pyodideVersion,
    coco_lab_zip: { bytes: cocoZip.length, sha256: sha256(cocoZip), files: entries.length },
    packs,
    spec: { file: 'coco_arena_v1.json', bytes: spec.length, sha256: sha256(spec) },
    specs: {
      v1: { file: 'coco_arena_v1.json', bytes: spec.length, sha256: sha256(spec) },
      v2: { file: 'coco_arena_v2.json', bytes: specV2.length, sha256: sha256(specV2) },
      depot: { file: 'coco_depot_v1.json', bytes: specDepot.length, sha256: sha256(specDepot) },
      depot_colours: { file: 'coco_depot_colours_v1.json', bytes: specColours.length, sha256: sha256(specColours) },
      depot_clutter: { file: 'coco_depot_clutter_v1.json', bytes: specClutter.length, sha256: sha256(specClutter) },
    },
    pyodide_files: files,
    stdlib: FULL_STDLIB ? 'full' : 'trimmed (tools/arena_stdlib.txt)',
  };
  writeFileSync(join(arenaDir, 'manifest.json'), JSON.stringify(manifest, null, 1) + '\n');
  console.log(`arena assets: coco_lab.zip ${cocoZip.length} B (${entries.length} files), stdlib ${std.length} B ` +
    `(${stdFiles} entries, full ${fullStd.length} B), pyodide ${pyodideVersion}`);
}

// (its parts are used by other tools and by the tests, which must not build anything)
if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) main();
