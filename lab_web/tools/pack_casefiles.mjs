// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

/**
 * Pack the converted Case Files for the site (M3.3; ADR 0005):
 *
 *   node tools/pack_casefiles.mjs RAW_DIR [--into]     (from lab_web; RAW_DIR = build_casefiles.py's output)
 *
 * --into: RAW_DIR holds some of them (build_casefiles.py --only). They take the place of the same recordings in
 * lab_web/casefiles/, each with the adapter and the commit that made it; all others stay as they are, byte for byte.
 *
 * Repacks each uncompressed run file with zstd chunks and an index, its scans
 * after everything else (src/schemas/mcap.ts orderCase; ADR 0005, amendment
 * D6: the same messages, byte for byte), writes it to
 * lab_web/casefiles/<id>.mcap, checks its content digest equals the
 * adapter's file's, and writes lab_web/casefiles/index.json: id, group, title, bytes,
 * sha256, run id and the source citation of each. Refuses a Case File over
 * the per-file budget or a set over the total budget (ADR 0005).
 */

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { constants as zlibConstants, zstdCompressSync } from 'node:zlib';
import { createServer } from 'vite';

export const PER_FILE_BUDGET = 20_000_000;
export const TOTAL_BUDGET = 150_000_000;

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(WEB, 'casefiles');
const RAW = process.argv[2], INTO = process.argv.includes('--into');
if (!RAW) throw new Error('usage: node tools/pack_casefiles.mjs RAW_DIR [--into]');

const server = await createServer({ root: WEB, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { orderCase, readRun, readRawStream, contentDigest } = await server.ssrLoadModule('/src/schemas/mcap.ts');
const sha = (b) => createHash('sha256').update(b).digest('hex');
const build = JSON.parse(readFileSync(join(RAW, 'build.json'), 'utf-8'));
mkdirSync(OUT, { recursive: true });
const keep = new Set(build.cases.map((c) => `${c.id}.mcap`));
const before = INTO ? JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf-8')) : null;
if (!before) for (const f of readdirSync(OUT)) if (f.endsWith('.mcap') && !keep.has(f)) unlinkSync(join(OUT, f));

const entries = [];
let total = 0;
for (const c of build.cases) {
  const raw = new Uint8Array(readFileSync(join(RAW, `${c.id}.mcap`)));
  // D6 (ADR 0005, amendment D6): the scans after everything else, so the first frame loads first
  const rawRun = readRawStream(raw);
  // zstd level 19 (M4.7): 8 % fewer bytes than the default 3 on the largest Case File, the same
  // messages, decompressed as fast; it kept that file's 3D first frame within 2 s on emulated 4G
  const packed = await orderCase(rawRun, (d) => new Uint8Array(zstdCompressSync(d, { params: { [zlibConstants.ZSTD_c_compressionLevel]: 19 } })),
    1 << 18, 'lab_web/tools/pack_casefiles.mjs');
  // the same messages, byte for byte: every channel's, in its order, with its schema
  if (JSON.stringify(contentDigest(readRawStream(packed), sha)) !== JSON.stringify(contentDigest(rawRun, sha))) {
    throw new Error(`${c.id}: the packed file does not hold exactly the adapter's messages`);
  }
  const after = (await readRun(packed)).messages;
  if (packed.byteLength > PER_FILE_BUDGET) throw new Error(`${c.id}: ${packed.byteLength} B is over the ${PER_FILE_BUDGET} B budget (ADR 0005)`);
  total += packed.byteLength;
  writeFileSync(join(OUT, `${c.id}.mcap`), packed);
  entries.push({
    id: c.id, group: c.group, title: c.title, case: c.case, bytes: packed.byteLength,
    sha256: createHash('sha256').update(packed).digest('hex'), run_id: c.run_id, messages: after.length,
    bags: c.bags, checksum: c.checksum, window: c.window, log_window_ns: c.log_window_ns,
    ...(before && { adapter: build.adapter, built_at_commit: build.git_sha }),
  });
  console.log(`${c.id}: ${raw.byteLength} -> ${packed.byteLength} B`);
}
const all = before ? before.casefiles.map((was) => entries.find((e) => e.id === was.id) ?? was) : entries;
if (before && all.filter((e) => entries.includes(e)).length !== entries.length) throw new Error('--into replaces recordings, it adds none');
if (before) total = all.reduce((sum, e) => sum + e.bytes, 0);
if (total > TOTAL_BUDGET) throw new Error(`the Case Files total ${total} B, over the ${TOTAL_BUDGET} B budget (ADR 0005)`);
writeFileSync(join(OUT, 'index.json'), JSON.stringify({
  schema: 'lab_web.casefiles', version: '1.1', layout: 'ordered', adapter: (before ?? build).adapter, detail: build.detail,
  built_at_commit: before?.built_at_commit ?? build.git_sha, total_bytes: total, budget: { per_file: PER_FILE_BUDGET, total: TOTAL_BUDGET },
  casefiles: all,
}, null, 1) + '\n');
console.log(JSON.stringify({ casefiles: entries.length, total_bytes: total }));
await server.close();
