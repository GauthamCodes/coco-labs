// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/ease_preview.mjs SITE OUT_DIR STUB_WEBSOCKET DOCKER_SERVER_VERSION [--thorough]
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, socket, dockerVersion, mode] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const evidence = { site, emulated: true, steps: {}, errors: [] };
const save = () => writeFileSync(join(out, 'preview.json'), JSON.stringify(evidence, null, 2) + '\n');
try {
  const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const phone = await browser.newContext(nothingPhone1(true));
  const portrait = await browser.newContext(nothingPhone1(false));
  const page = await desktop.newPage(), mobile = await phone.newPage(), tall = await portrait.newPage();
  for (const p of [page, mobile, tall]) p.on('pageerror', e => evidence.errors.push(e.message));

  await mobile.goto(site + '?view=workbench');
  await mobile.getByRole('button', { name: 'Thorough · 100 runs' }).click();
  await mobile.getByRole('button', { name: 'Run 100 runs' }).waitFor();
  await mobile.getByRole('button', { name: 'Quick · 20 runs' }).click();
  const eta = await mobile.getByText(/seconds on the reference laptop/).innerText();
  await mobile.getByRole('button', { name: 'Run 20 runs' }).click();
  evidence.steps.workbench = { eta, answer: await mobile.getByTestId('experiment-answer').innerText({ timeout: 180000 }) };
  save();

  if (mode === '--thorough') {
    await mobile.getByRole('button', { name: 'Thorough · 100 runs' }).click();
    const thoroughStarted = performance.now();
    await mobile.getByRole('button', { name: 'Run 100 runs' }).click();
    const answer = await mobile.getByTestId('experiment-answer').filter({ hasText: '100 runs finished' }).innerText({ timeout: 300000 });
    evidence.steps.thorough = { answer, seconds: (performance.now() - thoroughStarted) / 1000 };
    save();
  }

  const start = performance.now();
  await mobile.goto(site + '?view=workbench&tab=studio&intent=develop');
  await mobile.getByRole('button', { name: 'Load the A* starter' }).click();
  await mobile.locator('[data-testid="studio-run"]:enabled').waitFor({ timeout: 90000 });
  await mobile.getByTestId('studio-run').click();
  await mobile.getByTestId('studio-status-0').filter({ hasText: /found/ }).waitFor({ timeout: 180000 });
  evidence.steps.studio = { seconds: (performance.now() - start) / 1000, status: await mobile.getByTestId('studio-status-0').innerText() };
  await mobile.screenshot({ path: join(out, 'studio-landscape.jpg'), quality: 80 });
  save();

  await mobile.goto(site + '?view=workbench&tab=editor');
  evidence.steps.templates = [];
  for (const name of ['Corridor', 'Warehouse aisle', 'Maze']) {
    await mobile.getByRole('button', { name, exact: true }).click();
    await mobile.getByTestId('r5-check').filter({ hasText: /every goal is reachable/ }).waitFor({ timeout: 120000 });
    const title = await mobile.getByTestId('r5-title').inputValue();
    assert.equal(title, name);
    evidence.steps.templates.push({ name, checked: true });
  }
  await mobile.getByTestId('r5-tool-box').click();
  const canvas = mobile.getByTestId('r5-canvas');
  await canvas.scrollIntoViewIfNeeded();
  const box = await canvas.boundingBox();
  assert.ok(box);
  const x = box.x + box.width * .25, y = box.y + 50;
  await mobile.mouse.move(x, y);
  await mobile.mouse.down();
  await mobile.mouse.move(x + 30, y + 16, { steps: 8 });
  await mobile.mouse.up();
  await mobile.getByRole('button', { name: 'box_3', exact: true }).waitFor();
  await mobile.getByTestId('r5-undo').click();
  assert.equal(await mobile.getByRole('button', { name: 'box_3', exact: true }).count(), 0);
  evidence.steps.drag = { placedAndUndid: true };
  await mobile.screenshot({ path: join(out, 'editor-landscape.jpg'), quality: 80 });
  save();

  await page.goto(site + '?view=live');
  await page.getByLabel('Docker version from your terminal').fill(dockerVersion);
  await page.getByText('Version entered.').waitFor();
  await page.getByTestId('live-url').fill(socket);
  await page.getByRole('button', { name: 'Connect', exact: true }).click();
  const checklist = page.getByTestId('live-checklist');
  await checklist.getByText('The COCO health check passed.').waitFor({timeout: 30000});
  await checklist.getByText(/received the COCO gateway/).waitFor({timeout: 30000});
  evidence.steps.live = { fixture: 'local coco.v1 test server', state: await checklist.innerText() };
  save();

  await tall.goto(site + '?view=compare');
  await tall.getByRole('button', { name: '3D view', exact: true }).click();
  await tall.getByRole('button', { name: 'Top down', exact: true }).waitFor();
  const labels = await tall.locator('.compare-labels').boundingBox();
  const map = await tall.locator('.compare-stage canvas').boundingBox();
  assert.ok(labels && map && labels.y + labels.height <= map.y + 1);
  evidence.steps.compare = { labelsAboveMap: true };
  await tall.screenshot({ path: join(out, 'compare-portrait.jpg'), quality: 80 });
  await tall.goto(site + '?view=play');
  await tall.getByRole('link', { name: 'Free Drive', exact: true }).click();
  await tall.getByTestId('g1-loading').waitFor();
  evidence.steps.chooser = { freeDriveTitleOpensGame: true };
  assert.deepEqual(evidence.errors, []);
  evidence.pass = true;
} catch (error) {
  evidence.failure = String(error);
  for (const ctx of browser.contexts()) {
    for (const p of ctx.pages()) {
      const slug = new URL(p.url()).searchParams.get('view') ?? 'home';
      await p.screenshot({ path: join(out, slug + '-failure.jpg'), quality: 72 }).catch(() => {});
    }
  }
  throw error;
} finally {
  save();
  await browser.close();
}
