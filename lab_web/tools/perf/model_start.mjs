// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * How long the model takes to start, in Pyodide-in-Node, as the drive's worker starts it (src/arena/arena.worker.ts): Pyodide from the built site's
 * own files, coco_lab.zip unpacked, the glue imported, the game's pack, then `game_init` for a free drive in the Depot. Then `game_init` once more,
 * as **Start again** does in the same worker. Each run is a fresh Node process; the middle of the runs is reported, and the state hash of both builds,
 * which must agree with each other and between builds.
 *
 *   node tools/perf/model_start.mjs SITE_DIR [--runs 7] [--out FILE.json]
 *
 * SITE_DIR is a built site (dist/) or public/ after `npm run arena-assets`. No browser and no network: this measures the model's own work, not the
 * download, and a phone does the same work more slowly.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { conditions } from './conditions.mjs';
const CONDITIONS_AT_START = conditions();

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const SITE = resolve(args[0] ?? 'dist'), RUNS = Number(opt('--runs', 7)), OUT = opt('--out', null);
const web = fileURLToPath(new URL('../..', import.meta.url));

if (process.env.MODEL_START_CHILD) {
  const { loadPyodide } = await import(join(web, 'node_modules', 'pyodide', 'pyodide.mjs'));
  const at = [performance.now()], step = () => { at.push(performance.now()); return at.at(-1) - at.at(-2); };
  const out = {};
  const py = await loadPyodide({ indexURL: join(SITE, 'generated', 'pyodide') + '/' });
  out.pyodide_ms = step();
  const bytes = (f) => new Uint8Array(readFileSync(join(SITE, 'generated', 'arena', f)));
  py.unpackArchive(bytes('coco_lab.zip'), 'zip', { extractDir: '/home/pyodide' });
  py.FS.writeFile('/home/pyodide/arena_glue.py', readFileSync(join(web, 'src', 'arena', 'arena_glue.py'), 'utf8'));
  py.runPython("import sys\nsys.path.insert(0, '/home/pyodide')");
  const glue = py.pyimport('arena_glue');
  out.import_ms = step();
  const manifest = JSON.parse(readFileSync(join(SITE, 'generated', 'arena', 'manifest.json'), 'utf8')), pack = manifest.packs.game;
  py.unpackArchive(bytes(pack.file), 'zip', { extractDir: '/home/pyodide' });
  py.runPython(`import importlib\nfor m in ${JSON.stringify(pack.modules)}: importlib.import_module('coco_lab.' + m)`);
  out.pack_ms = step();
  const spec = readFileSync(join(SITE, 'generated', 'arena', 'coco_depot_v1.json'), 'utf8');
  const start = () => { const r = glue.game_init(spec, 'free', null, 1, null, 2048, null, 3, null); r.destroy(); };
  start();
  out.game_init_ms = step();
  out.hash = py.runPython('import arena_glue\narena_glue._arena.state_hash()');
  step();
  start();
  out.again_ms = step();
  out.again_hash = py.runPython('import arena_glue\narena_glue._arena.state_hash()');
  process.stdout.write(JSON.stringify(out) + '\n');
  process.exit(0);
}

const middle = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const runs = [];
for (let i = 0; i < RUNS; i += 1) {
  const line = execFileSync(process.execPath, [fileURLToPath(import.meta.url), SITE], { env: { ...process.env, MODEL_START_CHILD: '1' }, maxBuffer: 1 << 26 })
    .toString().trim().split('\n').at(-1);
  runs.push(JSON.parse(line));
  console.log(i + 1, line);
}
const keys = ['pyodide_ms', 'import_ms', 'pack_ms', 'game_init_ms', 'again_ms'];
const result = {
  what: 'the drive worker\'s start in Pyodide-in-Node (tools/perf/model_start.mjs): middle of the runs, milliseconds',
  site: SITE, runs: RUNS, node: process.version,
  coco_lab_zip_sha256: JSON.parse(readFileSync(join(SITE, 'generated', 'arena', 'manifest.json'), 'utf8')).coco_lab_zip.sha256,
  hashes: [...new Set(runs.flatMap((r) => [r.hash, r.again_hash]))],
  middle: Object.fromEntries(keys.map((k) => [k, Math.round(middle(runs.map((r) => r[k])))])),
  all: runs.map((r) => Object.fromEntries(keys.map((k) => [k, Math.round(r[k])]))),
};
result.middle.to_drive_ms = result.middle.pyodide_ms + result.middle.import_ms + result.middle.pack_ms + result.middle.game_init_ms;
console.log(JSON.stringify(result.middle), 'hashes', result.hashes.join(' '));
if (result.hashes.length !== 1) { console.error('the state hashes differ'); process.exitCode = 1; }
if (OUT) writeFileSync(OUT, JSON.stringify({ ...result, conditions: { start: CONDITIONS_AT_START, end: conditions() } }, null, 1) + '\n');
