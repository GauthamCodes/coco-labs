// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * 2026-12-28: pictures of Drive's controls, for a person to look at: at rest, while driving, with a goal, and stopped, on a
 * computer (1440 × 900) and a phone on its side (915 × 412), and the pause menu (2026-12-29: a phone drives sideways only, so
 * held upright it only asks to be turned). Evidence class: MODEL.
 * Given two sites, the first is "before" and the second "after", with the same steps in each.
 *
 *   node tools/v10/controls_shots.mjs OUTDIR SITE [SITE2] [--log]          (G1_GPU: g1/gpu.mjs; SwiftShader by default)
 *
 * --log also prints each picture into the log, as a small JPEG in base64 on a line `SHOT name data`, for a reviewer who can read
 * a run's log but not its artifacts.
 *
 * Nothing here passes or fails a page: the checks of Drive's layout are tools/v9/drive_check.mjs and its neighbours.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { begin } from './begin.mjs';

const args = process.argv.slice(2), toLog = args.includes('--log');
const [out, ...sites] = args.filter((a) => a !== '--log');
if (!out || !sites.length) { console.error('usage: controls_shots.mjs OUTDIR SITE [SITE2]'); process.exit(2); }
mkdirSync(out, { recursive: true });
const SHAPES = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
  side: nothingPhone1(true),
};
const names = sites.length > 1 ? ['before', 'after'] : ['now'];
const log = [];

const browser = await chromium.launch(launchOptions());
for (const [k, site] of sites.entries()) {
  for (const [shape, options] of Object.entries(SHAPES)) {
    const tag = `${names[k]}-${shape}`, touch = !!options.hasTouch, done = [];
    const context = await browser.newContext({ ...options, serviceWorkers: 'block' });
    const page = await context.newPage();
    const shot = async (n) => {
      await page.screenshot({ path: join(out, `${tag}-${n}.png`) });
      if (toLog) console.log(`SHOT ${tag}-${n} ${(await page.screenshot({ type: 'jpeg', quality: 72, scale: 'css' })).toString('base64')}`);
      done.push(n);
    };
    try {
      await page.goto(new URL('?view=play&game=free&world=depot', site).href);
      await begin(page);
      await page.waitForTimeout(800);
      await shot('1-rest');
      // drive: the stick with a thumb, W and A with the keyboard
      if (touch) {
        const z = await page.locator('[data-testid=joystick-zone]').boundingBox();
        const x = z.x + z.width * 0.35, y = z.y + z.height * 0.6;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 20, y - 55, { steps: 5 });
      } else { await page.keyboard.down('KeyW'); await page.keyboard.down('KeyA'); }
      await page.waitForTimeout(1400);
      await shot('2-driving');
      if (touch) await page.mouse.up(); else { await page.keyboard.up('KeyA'); await page.keyboard.up('KeyW'); }
      await page.waitForTimeout(600);
      // a goal on the floor ahead, with a short tap or a click
      const vw = options.viewport.width, vh = options.viewport.height;
      if (touch) await page.touchscreen.tap(vw * 0.58, vh * 0.55); else await page.mouse.click(vw * 0.55, vh * 0.55);
      await page.waitForTimeout(900);
      await shot('3-goal');
      await page.locator('.dr-stop').click();
      await page.waitForTimeout(500);
      await shot('4-stopped');
      await page.getByTestId('g1-pause').click();
      await page.waitForTimeout(500);
      await shot('5-paused');
      log.push({ tag, site, shots: done });
    } catch (e) {
      await shot('9-failed').catch(() => {});
      log.push({ tag, site, shots: done, error: String(e).slice(0, 400) });
    }
    await context.close();
  }
}
await browser.close();
writeFileSync(join(out, 'shots.json'), JSON.stringify(log, null, 2));
console.log(JSON.stringify(log, null, 2));
