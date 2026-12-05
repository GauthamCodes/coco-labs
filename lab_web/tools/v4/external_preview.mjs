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
  await page.goto(`${site}?view=live&robot=external`);
  await page.getByLabel('Foxglove Bridge address').fill('ws://127.0.0.1:18765');
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'read-only' }).waitFor({ timeout: 20000 });
  for (const topic of ['/scan', '/odom', '/tf', '/tf_static', '/map', '/plan'])
    await page.getByText(`${topic} — Receiving`, { exact: true }).waitFor();
  const frameText = await page.getByText(/Frames received over TF/).innerText();
  for (const frame of ['test_map', 'test_odom', 'test_base', 'test_laser']) assert.match(frameText, new RegExp(frame));
  report.frames = frameText;
  await page.getByLabel(/LIVE occupancy map/).waitFor();
  assert.equal(sent.some(p => Buffer.isBuffer(p) || typeof p === 'string' && JSON.parse(p).op === 'advertise'), false);
  await page.getByRole('button', { name: 'Start comparison' }).click();
  if (followSignal) {
    await writeFile(followSignal, 'follow the fixture route\n');
    // The study fixture publishes three seconds per segment, then one final pose.
    await page.waitForTimeout(6500);
  } else {
    await page.getByText('Drive this robot', { exact: true }).click();
    await page.getByLabel('Velocity topic (Twist)').fill('/coco_fixture_cmd');
    const enable = page.getByRole('button', { name: 'Enable driving' });
    assert.equal(await enable.isDisabled(), true);
    await page.getByRole('checkbox', { name: /I can see the robot/ }).check();
    await enable.click();
    const forward = page.getByRole('button', { name: 'Forward', exact: true });
    await forward.scrollIntoViewIfNeeded();
    const box = await forward.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(650);
    await page.mouse.up();
    await page.getByRole('button', { name: 'Disable driving' }).click();
    const cmds = sent.filter(p => Buffer.isBuffer(p));
    assert.ok(cmds.length >= 3);
    assert.ok(cmds.some(p => p.readDoubleLE(9) === 0.15));
    assert.equal(cmds.at(-1).readDoubleLE(9), 0);
  }
  await page.getByRole('button', { name: 'Finish recording' }).click();
  report.live = await page.getByText(/^LIVE · \d/).innerText();
  if (followSignal) {
    assert.match(report.live, /ended 0\.00 m from the original goal/);
    assert.equal(sent.some(p => Buffer.isBuffer(p) || typeof p === 'string' && JSON.parse(p).op === 'advertise'), false);
    report.readOnlyThroughout = true;
  }
  const model = page.getByText(/^MODEL · .*simulated seconds/);
  await model.waitFor({ timeout: 60000 });
  report.model = await model.innerText();
  assert.deepEqual(errors, []);
  report.pass = true;
  await page.screenshot({ path: join(out, 'external-robot.jpg'), fullPage: true });
} finally {
  await writeFile(join(out, 'preview.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
