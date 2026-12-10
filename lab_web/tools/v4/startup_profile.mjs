// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/startup_profile.mjs SITE OUT_JSON [samples]

import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { launchAudit } from '../v5/audit_browser.mjs';

const [site, out, samples = '3'] = process.argv.slice(2);
assert.ok(site && out && Number(samples) > 0);
// V5.5: G1_GPU is required; the output names and checks the renderer (v5/audit_browser.mjs).
const { browser, audit } = await launchAudit(chromium);
const records = [];
const profiles = { desktop: { viewport: { width: 1280, height: 900 } }, portrait: nothingPhone1(false) };
const queue = [['desktop', 'play'], ['portrait', 'play'], ['desktop', 'learn']];
try {
  for (let sample = 1; sample <= Number(samples); sample++) {
    for (const [profile, intent] of queue) {
      const context = await browser.newContext(profiles[profile]);
      const page = await context.newPage();
      const requests = [];
      const errors = [];
      const started = Date.now();
      const clock = performance.now();
      const elapsed = () => +(performance.now() - clock).toFixed(3);
      const row = { sample, profile, intent, requests, errors };
      context.on('requestfinished', request => {
        const path = new URL(request.url()).pathname;
        if (!/pyodide|\.zip$|course\.json|CourseApp|browser.*worker|\/assets\//.test(path)) return;
        const { startTime, responseStart, responseEnd } = request.timing();
        requests.push({ path, start_ms: Math.round(startTime - started), responseStart, responseEnd });
      });
      page.on('pageerror', error => errors.push(error.message));
      try {
        await page.goto(site, { waitUntil: 'domcontentloaded' });
        row.build = await page.locator('meta[name=coco-build]').getAttribute('content');
        const choice = page.getByTestId('intent-' + intent);
        await choice.waitFor();
        row.choice_ms = elapsed();
        await choice.click();
        row.selected_ms = elapsed();
        if (intent === 'play') {
          await page.locator('[data-testid=g1-play]:not([disabled])').waitFor({ timeout: 180000 });
          row.ready_ms = elapsed();
          await page.getByTestId(profile === 'portrait' ? 'g1-rotate-portrait' : 'g1-play').click();
          await page.getByTestId('objective').waitFor();
          row.goal_ms = elapsed();
          row.model_marks = await page.evaluate(() => window.__cocoPerf?.marks ?? null);
        } else {
          const question = page.getByRole('radio', { name: /Neither/i });
          await question.waitFor();
          row.ready_ms = elapsed();
          await question.click();
          assert.match(await page.getByTestId('verdict').innerText(), /Yes/);
          row.goal_ms = elapsed();
        }
        row.pass = errors.length === 0;
      } catch (error) {
        errors.push(String(error));
        row.pass = false;
      } finally {
        await context.close();
        records.push(row);
        console.log(profile, intent, sample, row.goal_ms ?? errors.join(' '));
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(out, JSON.stringify({ site, audit, records }, null, 2) + '\n');
}
assert.ok(records.every(row => row.pass));
