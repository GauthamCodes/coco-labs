// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/first_goal_rounds.mjs OUTPUT ROUND_DIR [ROUND_DIR ...]
//
// V5.5: one live sample per goal cannot settle V4's 10% rule. The Pages CDN delivered the same
// 3.5 MB Pyodide file in 0.4 s to 9 s minutes apart (docs/v5/data/v55-rtx-2/cdn-wasm.txt).
// This tool reads several rounds of intent_paths.mjs records, checks they ran on one build and a
// named GPU renderer, and reports the median, range and WASM download share of each goal. The
// 10% rule is applied to the median.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [output, ...rounds] = process.argv.slice(2);
assert.ok(output && rounds.length >= 1, 'usage: first_goal_rounds.mjs OUTPUT ROUND_DIR [ROUND_DIR ...]');
const v4Folder = fileURLToPath(new URL('../../../docs/v4/data/release-audit-final/first-goal/', import.meta.url));
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const round3 = value => +value.toFixed(3);
const builds = new Set();
const renderers = new Set();
const rows = [];
for (const profile of ['desktop', 'landscape', 'portrait']) {
  for (const intent of ['play', 'learn', 'research', 'develop']) {
    const file = `v4-${profile}-${intent}.json`;
    const v4 = JSON.parse(readFileSync(join(v4Folder, file), 'utf8'));
    const samples = [];
    const problems = [];
    for (const dir of rounds) {
      const path = join(dir, file);
      if (!existsSync(path)) { problems.push(`${dir}: no record`); continue; }
      const record = JSON.parse(readFileSync(path, 'utf8'));
      if (!record.pass || !Number.isFinite(record.seconds)) { problems.push(`${dir}: did not pass`); continue; }
      if (!record.renderer || /SwiftShader/i.test(record.renderer)) { problems.push(`${dir}: renderer ${record.renderer ?? 'not recorded'}`); continue; }
      if (intent === 'research') assert.equal(record.digest, v4.digest, `${path}: research digest differs from V4`);
      builds.add(record.build);
      renderers.add(record.renderer);
      samples.push({ seconds: record.seconds, wasm: record.wasm_download_seconds ?? null });
    }
    const seconds = samples.map(sample => sample.seconds);
    const row = { profile, intent, v4Seconds: v4.seconds, samples: seconds, problems };
    if (seconds.length) {
      row.median = round3(median(seconds));
      row.min = Math.min(...seconds);
      row.max = Math.max(...seconds);
      row.changePct = round3((row.median / v4.seconds - 1) * 100);
      row.pass = row.median <= 1.1 * v4.seconds;
      const withWasm = samples.filter(sample => sample.wasm !== null);
      if (withWasm.length) {
        row.wasmMedian = round3(median(withWasm.map(sample => sample.wasm)));
        row.medianWithoutWasm = round3(median(withWasm.map(sample => sample.seconds - sample.wasm)));
      }
    } else row.pass = false;
    rows.push(row);
  }
}
const report = {
  rule: 'median of the rounds <= 1.1 x the V4 canonical live sample',
  rounds, builds: [...builds], renderers: [...renderers],
  pass: builds.size === 1 && rows.every(row => row.pass && !row.problems.length),
  rows,
};
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
for (const row of rows) console.log(row.profile, row.intent, row.v4Seconds, row.median ?? '-', row.changePct ?? '-', row.pass ? 'pass' : 'FAIL', row.problems.join('; '));
if (!report.pass) process.exitCode = 1;
