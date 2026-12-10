// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/compare_first_goals.mjs V5_FIRST_GOAL_DIR OUTPUT [V5_SITE]
// V5_SITE defaults to the live site; a staging preview is compared under its own URL.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [data, output, v5Site = 'https://gauthamcodes.github.io/coco-labs/'] = process.argv.slice(2);
const folder = fileURLToPath(new URL('../../../docs/v4/data/release-audit-final/first-goal/', import.meta.url));
const version4 = 'bd4b5d6c32654cbd2c3dac8d4219094f62e3bc46a8a298361e86df06f7b5704e';
const liveSite = 'https://gauthamcodes.github.io/coco-labs/';
const rows = [];
const builds = new Set();
for (const profile of ['desktop', 'landscape', 'portrait']) {
  for (const intent of ['play', 'learn', 'research', 'develop']) {
    const file = `v4-${profile}-${intent}.json`;
    const before = JSON.parse(readFileSync(join(folder, file), 'utf8'));
    assert.ok(before.pass && before.build === version4 && before.site === liveSite);
    const row = { profile, intent, v4Seconds: before.seconds, v4Clicks: before.clicks_or_selections, pass: false };
    try {
      const after = JSON.parse(readFileSync(join(data, file), 'utf8'));
      assert.equal(after.site, v5Site);
      // V5.5: a timing must name the renderer it ran on (tools/v5/audit_browser.mjs)
      assert.ok(after.renderer, 'this V5 record names no renderer');
      assert.equal(after.size, profile);
      assert.equal(after.intent, intent);
      assert.equal(after.goal, before.goal);
      if (intent === 'research') assert.equal(after.digest, before.digest);
      assert.ok(after.pass && Number.isFinite(after.seconds));
      assert.match(after.build, /^[a-f0-9]{64}$/);
      assert.notEqual(after.build, version4);
      builds.add(after.build);
      row.v5Seconds = after.seconds;
      row.v5Clicks = after.clicks_or_selections;
      row.renderer = after.renderer;
      row.changePct = +((after.seconds / before.seconds - 1) * 100).toFixed(2);
      row.pass = after.seconds <= 1.1 * before.seconds;
    } catch (error) {
      row.error = error.code === 'ENOENT' ? 'No V5 measurement' : String(error);
    }
    rows.push(row);
  }
}
const build = builds.size === 1 ? [...builds][0] : null;
const pass = build !== null && rows.every(row => row.pass);
writeFileSync(output, JSON.stringify({ site: v5Site, v4Site: liveSite, build, pass, rows }, null, 2) + '\n');
if (!pass) process.exitCode = 1;
