// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/record_demo.mjs SITE OUTPUT_DIRECTORY
import assert from 'node:assert/strict';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchAudit } from './audit_browser.mjs';

const [site, out] = process.argv.slice(2);
assert.equal(site, 'https://gauthamcodes.github.io/coco-labs/');
await mkdir(out, { recursive: true });
const viewport = { width: 1280, height: 720 };
// V5.5: G1_GPU is required; the capture names and checks the renderer (audit_browser.mjs).
const { browser, audit } = await launchAudit(chromium);
const context = await browser.newContext({ viewport, recordVideo: { dir: out, size: viewport } });
await context.addInitScript(() => { try { window.localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* optional */ } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const start = performance.now();
const buildTag = page.locator('meta[name=coco-build]');
const report = { site, viewport, browser: browser.version(), audit, build: null, chapters: {}, errors };
const deadline = 180000;

async function chapter(name, action) {
  assert.equal(await buildTag.getAttribute('content'), report.build);
  const begin = (performance.now() - start) / 1000;
  await action();
  const end = (performance.now() - start) / 1000;
  report.chapters[name] = { begin, end };
}
try {
  await page.goto(site);
  await page.getByTestId('intent-play').waitFor();
  report.build = await buildTag.getAttribute('content');
  assert.ok(report.build);
  await chapter('home', () => page.waitForTimeout(6500));
  await page.getByTestId('intent-play').click();
  await page.locator('[data-testid=g1-play]:enabled').click({ timeout: deadline });
  await page.waitForFunction(() => window.__cocoGame?.tick?.truth, null, { timeout: deadline });
  await chapter('play', async () => {
    const before = await page.evaluate(() => window.__cocoGame.tick.truth);
    await page.keyboard.down('KeyW');
    try { await page.waitForTimeout(3400); } finally { await page.keyboard.up('KeyW'); }
    const after = await page.evaluate(() => window.__cocoGame.tick.truth);
    assert.ok(Math.hypot(after[0] - before[0], after[1] - before[1]) > 0.1);
    await page.getByTestId('g2-view-sim').click();
    await page.getByTestId('g2-sim-caption').getByText('MODEL', { exact: true }).waitFor();
    await page.waitForTimeout(3800);
  });
  await page.goto(site);
  await page.getByTestId('intent-concepts').click();
  await page.getByRole('link', { name: /How do two wheels/ }).click();
  await page.locator('[data-model-ready=true]').waitFor({ timeout: deadline });
  await chapter('motion', async () => {
    await page.waitForTimeout(1400);
    await page.getByRole('slider', { name: 'Right wheel speed' }).press('Home');
    await page.getByTestId('concept-caption').getByText(/turns right/).waitFor();
    await page.waitForTimeout(5000);
  });
  await page.goto(site);
  await page.getByTestId('intent-learn').click();
  const predict = page.getByRole('radio', { name: /Neither/i });
  await predict.waitFor();
  await chapter('learn', async () => {
    await page.waitForTimeout(1400);
    await predict.click();
    assert.match(await page.getByTestId('verdict').innerText(), /Yes/);
    await page.waitForTimeout(4500);
  });
  await page.goto(site);
  await page.getByTestId('intent-research').click();
  await page.getByLabel('Choose a question').selectOption('narrow-search');
  await chapter('question', () => page.waitForTimeout(5000));
  await page.getByRole('button', { name: 'Run this experiment', exact: true }).click();
  const answer = page.getByTestId('research-answer');
  await answer.waitFor({ timeout: deadline });
  await answer.evaluate(element => element.scrollIntoView({ block: 'start' }));
  await chapter('answer', () => page.waitForTimeout(8300));
  assert.deepEqual(errors, []);
} catch (error) {
  errors.push(String(error));
  process.exitCode = 1;
} finally {
  const recorded = page.video();
  await context.close();
  if (recorded) await rename(await recorded.path(), join(out, 'demo_raw.webm'));
  await writeFile(join(out, 'capture.json'), JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
