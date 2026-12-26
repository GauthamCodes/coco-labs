// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/home_check.mjs SITE OUTPUT      (G1_GPU=nvidia or intel draws on this laptop: tools/g1/gpu.mjs)
/**
 * Home on a desktop and on the emulated phone, both ways round, by someone who asked for less motion. Four things to press (V10),
 * one way to each place, and it opens; nothing wider than the screen; every control in reach of the keyboard, in order, with a
 * visible focus; the two searches, which show their end at once; menus and dialogs that close with Escape and give the focus back;
 * settings that are still there after a reload; Help, its list of words and its way to everything else; and the first answer in the lesson.
 * And once, on a line that breaks off the styles of the driving page while Home prepares it: the page that one drives on has them all the same.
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
      for (const way of ['drive', 'learn', 'build', 'run-ros2']) assert.equal(await test('home-' + way).count(), 1, way);
      assert.equal(await page.locator('main :is(a, button, input, [tabindex="0"])').count(), 4, 'four things to press on Home');
      assert.equal(await test('evidence-badge').count(), 0, 'nobody drives on Home');
      // not innerWidth: on a phone it grows with a page that is too wide
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'wider than the screen');
      done.push('four things to press, each way on once');

      // the pictures and the searches below load as they come near: walk down to them once
      await test('search-hall').first().scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.querySelectorAll('[data-testid=search-hall]')].every((e) => e.hasAttribute('data-ready')), null, { timeout: 60000 });
      for (const part of ['.home-file', '.home-ros']) await page.locator(part).scrollIntoViewIfNeeded();
      await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
      done.push(`${await keyboard(page)} controls by keyboard`);

      // the two searches show their end at once instead of moving, with the numbers of the record
      assert.deepEqual(await test('search-hall').locator('b').allInnerTexts(), ['13,103', '69,250']);
      done.push('the searches stand still at their end');

      await page.evaluate(() => window.scrollTo(0, 0));
      if (await test('menu').isVisible()) {
        await escapeCloses(page, test('menu'), page.getByRole('navigation', { name: 'Menu' }));
        await test('menu').click();
      }
      await page.getByRole('navigation').getByRole('link', { name: 'Learn', exact: true }).and(page.locator(':visible')).click();
      await test('carry-on').waitFor();
      done.push('the menu closes with Escape');

      await home();
      assert.deepEqual(await page.getByRole('contentinfo').getByRole('link').allInnerTexts(), ['COCO Lab, by Gautham Anil', 'About', 'Help', 'GitHub']);
      await page.getByRole('contentinfo').getByRole('link', { name: 'Help' }).click();
      await page.getByRole('heading', { level: 1, name: 'Help' }).waitFor();
      await escapeCloses(page, page.getByRole('main').getByRole('button', { name: 'Report a problem' }), test('report'));
      for (const [name, there] of [['All pages', 'Everything on this site'], ['Privacy', 'Privacy']]) {   // each row is one link: its name, and what it is
        await page.getByRole('main').getByRole('link', { name: new RegExp('^' + name) }).last().click();
        await page.getByRole('heading', { level: 1, name: there }).waitFor();
        await page.goBack(); await page.getByRole('heading', { level: 1, name: 'Help' }).waitFor();
      }
      // the settings are behind Pause, and Help opens them too
      const settings = page.getByRole('main').getByRole('button', { name: 'Settings' });
      const sound = test('settings').getByRole('checkbox', { name: 'Sound while driving' });
      await escapeCloses(page, settings, test('settings'));
      await settings.click();
      assert.equal(await sound.isChecked(), false);
      await sound.check();
      await page.keyboard.press('Escape');
      await page.reload();
      await settings.click();
      assert.equal(await sound.isChecked(), true);
      await page.keyboard.press('Escape');
      done.push('settings are remembered');

      await page.getByRole('link', { name: 'list of words' }).click();
      await page.getByRole('heading', { level: 1, name: 'What the words mean' }).waitFor();
      await page.getByRole('searchbox').fill('Theta*');
      await page.getByRole('term').filter({ hasText: 'Theta*' }).waitFor();
      await page.getByRole('searchbox').fill('no-matching-term');
      await page.getByText('No word like that here.').waitFor();
      await page.getByRole('link', { name: 'COCO Lab', exact: true }).click();
      await page.locator('[data-testid=title][data-ready=true]').waitFor();
      done.push('Help and its list of words');

      // the button goes straight into the Depot (a phone held upright is asked to turn); choosing a world is under Drive in the header
      const inDepot = test('turn-phone').or(page.locator('.dr-hud')).first();
      for (const [way, there] of [['drive', inDepot], ['learn', test('carry-on')], ['build', test('urdf-studio')], ['run-ros2', test('v7-ros2-guide')]]) {
        await test('home-' + way).click();
        await there.waitFor({ timeout: 90000 });
        if (there === inDepot) assert.match(page.url(), /view=play&game=free&world=depot$/);
        await page.goBack();
        await page.locator('[data-testid=title][data-ready=true]').waitFor();
        done.push('Home opens ' + way);
      }
      await page.goto(site + '?view=learn&lesson=astar-vs-dijkstra');
      assert.match(await answerLesson(page, /Neither/i), /You were right/);
      done.push('the first answer in the lesson');
      assert.deepEqual(errors, []);
      report.results.push({ device, pass: true, done });
    } catch (error) {
      report.results.push({ device, pass: false, done, errors: [...errors, String(error)] });
      console.error(device, 'after:', done.at(-1) ?? 'opening Home', '\n', error);
    } finally {
      await context.close();
      writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
    }
  }
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' }), page = await context.newPage(), errors = [], done = []; let asked = 0;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/assets/GameApp-*.css', (route) => (asked++ ? route.continue() : route.abort()));
    try {
      await page.goto(site);
      await page.waitForFunction(() => window.__cocoStage?.session?.world, null, { timeout: 120000 });   // Home has prepared the drive
      assert.ok(asked > 0, 'Home did not ask for the driving page’s styles');
      await page.getByTestId('home-drive').click();
      await page.getByTestId('hud-stop').waitFor({ timeout: 90000 });
      await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-testid=hud-stop]')).position === 'absolute', null, { timeout: 15000 });
      assert.deepEqual(errors, []);
      done.push('styles that broke off once are there when somebody drives');
      report.results.push({ device: 'a line that breaks', pass: true, done });
    } catch (error) {
      report.results.push({ device: 'a line that breaks', pass: false, done, errors: [...errors, String(error)] });
      console.error('a line that breaks\n', error);
    } finally { await context.close(); writeFileSync(output, JSON.stringify(report, null, 2) + '\n'); }
  }
} finally {
  await browser.close();
}
if (report.results.some(result => !result.pass)) process.exitCode = 1;
else console.log(report.results.map(({ device, done }) => `${device}: ${done.join('; ')}`).join('\n'));
