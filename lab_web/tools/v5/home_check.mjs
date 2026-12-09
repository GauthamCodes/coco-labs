// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/home_check.mjs SITE OUTPUT
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const report = { site, results: [] };
try {
  for (const [device, profile] of Object.entries({ desktop: { viewport: { width: 1280, height: 800 } },
    landscape: nothingPhone1(true), portrait: nothingPhone1() })) {
    const context = await browser.newContext({ ...profile, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.goto(site);
      const routes = ['play', 'concepts', 'learn', 'research', 'connect'];
      for (const route of routes) {
        const card = page.getByTestId('intent-' + route);
        await card.waitFor();
        assert.equal(await card.count(), 1);
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const hero = page.locator('.home-demo video');
      await hero.waitFor();
      assert.equal(await hero.evaluate(video => video.paused), true);
      await page.getByRole('button', { name: 'Watch 10 seconds' }).click();
      await page.waitForFunction(() => document.querySelector('.home-demo video').currentTime > .1);
      const clip = await hero.evaluate(video => ({ duration: video.duration, width: video.videoWidth }));
      assert.ok(clip.duration >= 9.8 && clip.duration <= 10.2);
      assert.ok(clip.width > 0);
      await page.getByRole('button', { name: 'Pause clip' }).click();
      const term = page.getByRole('button', { name: 'ROS 2, show definition' });
      await term.click();
      await page.getByText(/Robot Operating System 2/).waitFor();
      await term.press('Escape');
      assert.equal(await term.getAttribute('aria-expanded'), 'false');
      const help = page.getByRole('button', { name: 'Help with COCO Lab' });
      await help.click();
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('button', { name: 'I want to learn' }).click();
      await dialog.getByRole('button', { name: 'Next', exact: true }).click();
      await dialog.getByText('Step 2 of 3').waitFor();
      await dialog.getByRole('button', { name: 'Skip tour' }).click();
      await dialog.getByRole('button', { name: 'I want to learn · replay tour' }).waitFor();
      await page.keyboard.press('Escape');
      assert.equal(await help.evaluate(button => document.activeElement === button), true);
      await page.reload();
      await help.click();
      await dialog.getByRole('button', { name: 'I want to learn · replay tour' }).waitFor();
      await dialog.getByRole('link', { name: /Frequently asked questions/ }).click();
      await page.getByRole('heading', { name: 'Help and glossary' }).waitFor();
      await page.getByRole('searchbox', { name: 'Search terms' }).fill('Theta*');
      await page.getByRole('term').filter({ hasText: 'Theta*' }).waitFor();
      await page.getByRole('searchbox').fill('no-matching-term');
      await page.getByText('No terms match. Try a shorter search.').waitFor();
      await page.getByRole('link', { name: 'COCO Lab', exact: true }).click();
      await page.getByTestId('intent-learn').click();
      await page.getByRole('radio', { name: /Neither/i }).click();
      assert.match(await page.getByTestId('verdict').innerText(), /Yes/);
      await page.getByRole('button', { name: 'Help with Learn' }).click();
      await page.getByRole('dialog').getByText(/Pick an answer to the first question/).waitFor();
      assert.deepEqual(errors, []);
      report.results.push({ device, pass: true, clip });
    } catch (error) {
      report.results.push({ device, pass: false, errors: [...errors, String(error)] });
      console.error(device, error);
    } finally {
      await context.close();
      writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    }
  }
} finally {
  await browser.close();
}
if (report.results.some(result => !result.pass)) process.exitCode = 1;
