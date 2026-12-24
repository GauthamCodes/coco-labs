// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// The world editor end to end in a real browser: a small floor drawn by mouse and checked live, two searches compared on it, driven
// in the browser model (COCO goes to its goal by itself), downloaded as a ROS 2 package, an impossible floor refused in words, Undo;
// then a second floor drawn with the keyboard alone.
//   node tools/r5/editor_e2e.mjs SITE OUT_DIR [chromium|firefox]        (G1_GPU=intel|nvidia draws with the laptop's own chip)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, firefox } from 'playwright';
import { unzipSync } from 'fflate';
import { launchOptions } from '../g1/gpu.mjs';

const [site, out, which = 'chromium'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await (which === 'firefox' ? firefox.launch() : chromium.launch(launchOptions()));
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const rec = { browser: which, steps: {}, page_errors: [] };
const shot = (page, name) => page.screenshot({ path: join(out, `${which}_${name}.png`) });
const open = async () => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => rec.page_errors.push(String(e.message ?? e)));
  await page.goto(`${site}?view=workbench&tab=editor`);
  const id = (t) => page.getByTestId(t);
  const verdict = async (re, timeout = 60000) => { await id('r5-check').filter({ hasText: re }).waitFor({ timeout }); return id('r5-check').innerText(); };
  await verdict(/COCO fits/, 120000);
  return { page, id, verdict };
};
try {
  const { page, id, verdict } = await open(), cv = id('r5-canvas');
  // the floor's metres on the page: 34 px of scale on the left and below, 12 px of room above (the floor is 12 by 9 m)
  const at = async (x, y) => { await cv.scrollIntoViewIfNeeded(); const r = await cv.boundingBox(), m = Number(await cv.getAttribute('data-metre')); return [r.x + 34 + x * m, r.y + 12 + (9 - y) * m]; };
  const tool = (t) => id(`r5-tool-${t}`).click();
  const press = async (x, y) => { await page.mouse.click(...await at(x, y)); await page.waitForTimeout(120); };
  await tool('wall');
  await page.mouse.move(...await at(6, .1)); await page.mouse.down(); await page.mouse.move(...await at(6, 8.9), { steps: 8 }); await page.mouse.up();
  await tool('door'); await press(6, 4.5);
  await tool('bench'); await press(9, 2);
  await tool('rack'); await press(3, 6.5);
  await tool('start'); await press(2, 2);
  await tool('goal'); await press(10, 7); await press(3, 3.5);
  await id('r5-title').fill('Two rooms');
  rec.steps.built = { verdict: await verdict(/can get to both goals/), goals: (await id('r5-goals').innerText()).replace(/\s+/g, ' ') };
  await shot(page, '1_floor');

  await id('r5-experiment').click();
  await id('r5-exp').waitFor({ timeout: 180000 });
  rec.steps.compared = (await id('r5-exp').locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '));

  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), id('r5-package').click()]);
  await dl.saveAs(join(out, dl.suggestedFilename()));
  const files = Object.keys(unzipSync(new Uint8Array(readFileSync(join(out, dl.suggestedFilename())))));
  rec.steps.package = { file: dl.suggestedFilename(), files: files.length, world: files.some((f) => /\.(world|sdf)$/.test(f)), map: files.some((f) => /\.pgm$/.test(f)), says: await id('r5-status').innerText() };

  const [play] = await Promise.all([ctx.waitForEvent('page'), id('r5-play').click()]);
  play.on('pageerror', (e) => rec.page_errors.push('drive: ' + String(e.message ?? e)));
  await play.locator('[data-testid=g1-play]:not([disabled])').click({ timeout: 180000 });
  const state = () => play.evaluate(() => ({ mode: document.querySelector('[data-testid=mode-chip]')?.dataset.mode, x: window.__cocoGame.tick.pose[0], y: window.__cocoGame.tick.pose[1] }));
  const act = play.getByTestId('hud-primary');
  await act.waitFor(); await play.waitForTimeout(1500);
  const offered = (await act.innerText()).replace(/\s+/g, ' '), before = await state();
  await act.click();
  await play.waitForTimeout(6000);
  const after = await state();
  rec.steps.driven = { link_holds_the_floor: /#level=v1\./.test(play.url()), offered, before, after, moved_m: Math.hypot(after.x - before.x, after.y - before.y) };
  await shot(play, '2_driving');
  await play.close();

  await page.bringToFront();
  await tool('box'); await press(6, 4.5);
  rec.steps.refused = await verdict(/can’t get to goal|not/, 30000);
  await shot(page, '3_refused');
  await id('r5-undo').click();
  rec.steps.undone = await verdict(/can get to both goals/, 30000);
  await page.close();

  // the keyboard alone: Tab reaches every tool and the floor; Enter puts a piece in the middle and the arrows take it to its place
  const k = await open(), floor = k.id('r5-canvas');
  const reach = async (locator, limit = 60) => { for (let i = 0; i < limit; i++) { if (await locator.evaluate((e) => e === document.activeElement)) return i; await k.page.keyboard.press('Tab'); } throw new Error('Tab does not reach it'); };
  const put = async (t, keys) => { await k.id(`r5-tool-${t}`).focus(); await k.page.keyboard.press('Enter'); await reach(floor); await k.page.keyboard.press('Enter'); for (const [key, n] of keys) for (let i = 0; i < n; i++) await k.page.keyboard.press(key); };
  await k.page.evaluate(() => document.activeElement?.blur());
  const tabs = await reach(k.id('r5-tool-wall'));
  await put('wall', []);
  await put('goal', [['ArrowUp', 6], ['ArrowRight', 4]]);
  rec.steps.keyboard = { tabs_to_first_tool: tabs, verdict: await k.verdict(/can get to the goal/, 30000), goals: (await k.id('r5-goals').innerText()).replace(/\s+/g, ' '), hint: await k.id('r5-how').innerText() };
  await shot(k.page, '4_keyboard');
  await k.page.keyboard.press('Control+z');
  await k.page.close();

  rec.pass = rec.steps.compared.length === 4 && rec.steps.package.world && rec.steps.package.map && rec.steps.driven.link_holds_the_floor && /^Go/.test(rec.steps.driven.offered)
    && rec.steps.driven.after.mode === 'auto' && rec.steps.driven.moved_m > 0.5 && /^COCO can’t/.test(rec.steps.refused) && rec.page_errors.length === 0;
} catch (e) { rec.error = String(e?.message ?? e).slice(0, 600); rec.pass = false; }
writeFileSync(join(out, `${which}.json`), JSON.stringify(rec, null, 1) + '\n');
console.log(JSON.stringify(rec, null, 1));
await b.close();
process.exit(rec.pass ? 0 : 1);
