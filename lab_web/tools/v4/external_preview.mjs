// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, out, followSignal] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
if (new URL(site).protocol === 'https:') {
  await context.grantPermissions(['local-network-access'], { origin: new URL(site).origin });
}
const page = await context.newPage();
const errors = [];
const sent = [];
const report = { site, errors, frames: [] };
page.on('pageerror', e => errors.push(String(e)));
page.on('websocket', ws => ws.on('framesent', ({ payload }) => sent.push(payload)));
try {
  const el = (id) => page.getByTestId(id);
  await page.goto(`${site}?view=live&robot=external`);
  await el('ext-url').fill(process.env.BRIDGE ?? 'ws://127.0.0.1:18765');
  await el('ext-connect').click();
  await page.locator('[data-testid=own-robot][data-connected]').waitFor({ timeout: 20000 });
  assert.equal(await el('evidence-badge').getAttribute('data-evidence'), 'EXTERNAL');
  for (const topic of ['/scan', '/odom', '/tf', '/tf_static', '/map', '/plan'])
    await page.locator(`[data-testid=ext-topics] [data-topic="${topic}"][data-state="Receiving"]`).waitFor();
  const frameText = await el('ext-frames').textContent();
  for (const frame of ['test_map', 'test_odom', 'test_base', 'test_laser']) assert.match(frameText, new RegExp(frame));
  report.frames = frameText;
  await el('ext-map').waitFor();
  assert.equal(sent.some(p => Buffer.isBuffer(p) || typeof p === 'string' && JSON.parse(p).op === 'advertise'), false);
  await el('ext-start').click();
  if (followSignal) {
    await writeFile(followSignal, 'follow the fixture route\n');
    // The study fixture publishes three seconds per segment, then one final pose.
    await page.waitForTimeout(6500);
  } else {
    await el('ext-topic').fill('/coco_fixture_cmd');
    assert.equal(await el('ext-enable').isDisabled(), true);
    await el('ext-confirm').check();
    await el('ext-enable').click();
    await el('ext-forward').scrollIntoViewIfNeeded();
    const box = await el('ext-forward').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    await el('ext-disable').click();
    const cmds = sent.filter(p => Buffer.isBuffer(p));
    assert.ok(cmds.length >= 3);
    assert.ok(cmds.some(p => p.readDoubleLE(9) === 0.15));
    assert.equal(cmds.at(-1).readDoubleLE(9), 0);
  }
  await el('ext-finish').click();
  report.live = await el('ext-live').innerText();
  if (followSignal) {
    assert.match(report.live, /It ended 0\.00 m from the goal/);
    assert.equal(sent.some(p => Buffer.isBuffer(p) || typeof p === 'string' && JSON.parse(p).op === 'advertise'), false);
    report.readOnlyThroughout = true;
  }
  await page.locator('[data-testid=ext-modelled][data-status]').waitFor({ timeout: 60000 });
  report.model = await el('ext-modelled').innerText();
  assert.deepEqual(errors, []);
  report.pass = true;
  await page.screenshot({ path: join(out, 'external-robot.jpg'), fullPage: true });
} finally {
  await writeFile(join(out, 'preview.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
