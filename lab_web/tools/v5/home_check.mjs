// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/home_check.mjs SITE OUTPUT      (G1_GPU=nvidia or intel draws on this laptop: tools/g1/gpu.mjs)
/**
 * Home on a desktop and on the emulated phone, both ways round, by someone who asked for less motion. One way to each
 * place, and it opens; nothing wider than the screen; every control in reach of the keyboard, in order, with a visible
 * focus; recordings that wait to be asked; popups that close with Escape and give the focus back; settings and tours
 * that are still there after a reload; the glossary; and the first answer in the lesson.
 */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { answerLesson } from '../v9/answer_lesson.mjs';

const [site, output] = process.argv.slice(2);
const browser = await chromium.launch(launchOptions());
const report = { site, results: [] };

/** Press Tab from the top of the page to its end, and compare with the controls a visitor can see. */
async function keyboard(page) {
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  const reached = [];
  for (let i = 0; i < 80; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body) return null;
      const b = e.getBoundingClientRect(), s = getComputedStyle(e);
      const text = (e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 60);
      return { text, seen: e.checkVisibility({ visibilityProperty: true }) && b.width > 1 && b.bottom > 0 && b.top < innerHeight, ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 };
    });
    if (!at) break;
    reached.push(at);
  }
  const visible = await page.evaluate(() => [...document.querySelectorAll('a[href], button, input, [tabindex="0"]')]
    .filter((e) => !e.disabled && e.tabIndex >= 0 && e.checkVisibility({ visibilityProperty: true }) && !e.closest('[hidden]'))
    .map((e) => (e.getAttribute('aria-label') ?? e.textContent).trim().slice(0, 60)));
  assert.deepEqual(reached.map((r) => r.text), visible, 'Tab reaches every control in the order it is on the page');
  assert.deepEqual(reached.filter((r) => !r.seen || !r.ring).map((r) => r.text), [], 'every control Tab reaches is on the screen with a visible outline');
  return reached.length;
}

/** Press `open`, see `shown`, press Escape: it has closed and the focus is back on `open`. */
async function escapeCloses(page, open, shown) {
  await open.click();
  await shown.waitFor();
  await page.keyboard.press('Escape');
  await shown.waitFor({ state: 'hidden' });
  assert.equal(await open.evaluate((button) => document.activeElement === button), true, 'the focus is back on the button');
}

try {
  for (const [device, profile] of Object.entries({ desktop: { viewport: { width: 1280, height: 800 } },
    landscape: nothingPhone1(true), portrait: nothingPhone1() })) {
    const context = await browser.newContext({ ...profile, reducedMotion: 'reduce', serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [], done = [];
    page.on('pageerror', error => errors.push(error.message));
    const test = (id) => page.getByTestId(id);
    const home = async () => { await page.goto(site); await page.locator('[data-testid=title][data-ready=true]').waitFor(); };
    try {
      await home();
      for (const way of ['drive', 'ros2', 'learn', 'build', 'research']) assert.equal(await test('home-' + way).count(), 1, way);
      assert.equal(await test('evidence-badge').count(), 1);
      assert.equal(await test('evidence-badge').innerText(), 'Browser model');
      // not innerWidth: on a phone it grows with a page that is too wide
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'wider than the screen');
      done.push('one way to each place, one label');

      // the recordings below load as they come near: walk down to them once
      await test('search-race').scrollIntoViewIfNeeded();
      await page.locator('[data-testid=search-race][data-ready=true]').waitFor();
      await test('home-apart').scrollIntoViewIfNeeded();
      await page.locator('[data-testid=home-apart][data-ready=true]').waitFor();
      done.push(`${await keyboard(page)} controls by keyboard`);

      const clips = await page.locator('.home-clip').all();
      assert.equal(clips.length, 2);
      const recordings = [];
      for (const clip of clips) {
        await clip.scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);   // long enough for a recording that starts by itself to have started
        const video = clip.locator('video');
        assert.equal(await video.evaluate(v => v.paused && v.currentTime === 0), true, 'a recording started by itself');
        await clip.getByRole('button', { name: /^Play/ }).click();
        await page.waitForFunction(v => v.currentTime > .1, await video.elementHandle());
        const { seconds, shape } = await video.evaluate(v => ({ seconds: v.duration, shape: v.videoWidth / v.videoHeight - v.width / v.height }));
        assert.ok(seconds > 1 && Math.abs(shape) < .02, `the recording is ${seconds} s long and fills its frame (${shape})`);
        await clip.getByRole('button', { name: /^Pause/ }).click();
        assert.equal(await video.evaluate(v => v.paused), true);
        recordings.push(+seconds.toFixed(1));
      }
      // the two searches show their end at once instead of moving, and can still be played
      const counts = () => test('search-race').locator('b').allInnerTexts();
      assert.deepEqual(await counts(), ['7,100', '33,374']);
      await test('search-race').getByRole('button', { name: 'Play again' }).click();
      await page.waitForFunction(() => document.querySelectorAll('[data-testid=search-race] b')[1].textContent !== '33,374');
      await test('search-race').getByRole('button', { name: 'Pause' }).click();
      done.push('recordings wait to be asked');

      await page.evaluate(() => window.scrollTo(0, 0));
      await escapeCloses(page, test('evidence-badge'), test('evidence-says'));
      if (await test('menu').isVisible()) {
        await escapeCloses(page, test('menu'), page.getByRole('navigation', { name: 'Menu' }));
        await test('menu').click();
      }
      await page.getByRole('navigation').getByRole('link', { name: 'Learn', exact: true }).and(page.locator(':visible')).click();
      await test('carry-on').waitFor();
      await page.goto(site + '?view=directory');
      const help = page.getByRole('button', { name: /^Help with/ });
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
      done.push('tours are remembered');

      await home();
      const settings = page.getByRole('contentinfo').getByRole('button', { name: 'Settings' });
      const sound = test('settings-drawer').getByRole('checkbox', { name: 'Motor sound' });
      await settings.click();
      assert.equal(await sound.isChecked(), false);
      await sound.check();
      await page.keyboard.press('Escape');
      await page.reload();
      await settings.click();
      assert.equal(await sound.isChecked(), true);
      await page.keyboard.press('Escape');
      done.push('settings are remembered');

      await page.getByRole('contentinfo').getByRole('link', { name: 'Help' }).click();
      await page.getByRole('heading', { name: 'Help and glossary' }).waitFor();
      await page.getByRole('searchbox', { name: 'Search terms' }).fill('Theta*');
      await page.getByRole('term').filter({ hasText: 'Theta*' }).waitFor();
      await page.getByRole('searchbox').fill('no-matching-term');
      await page.getByText('No terms match. Try a shorter search.').waitFor();
      await page.getByRole('link', { name: 'COCO Lab', exact: true }).click();
      await page.locator('[data-testid=title][data-ready=true]').waitFor();
      done.push('glossary');

      for (const [way, there] of [['drive', test('v6-world-depot')], ['ros2', test('v7-ros2-guide')], ['build', test('urdf-studio')], ['research', test('workbench')]]) {
        await test('home-' + way).click();
        await there.waitFor();
        await page.goBack();
        await page.locator('[data-testid=title][data-ready=true]').waitFor();
        done.push('Home opens ' + way);
      }
      await test('home-learn').click();
      assert.match(await answerLesson(page, /Neither/i), /You were right/);
      done.push('Home opens the lesson, and its first answer');
      assert.deepEqual(errors, []);
      report.results.push({ device, pass: true, done, recordings });
    } catch (error) {
      report.results.push({ device, pass: false, done, errors: [...errors, String(error)] });
      console.error(device, 'after:', done.at(-1) ?? 'opening Home', '\n', error);
    } finally {
      await context.close();
      writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    }
  }
} finally {
  await browser.close();
}
if (report.results.some(result => !result.pass)) process.exitCode = 1;
else console.log(report.results.map(({ device, done }) => `${device}: ${done.join('; ')}`).join('\n'));
