// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: the path from Home to driving, looked at: a picture of Home, one every so often during the flight, and some while driving.
 *
 *   node tools/v10/path.mjs SITE OUTDIR [--shape wide|tall|side] [--gpu nvidia|intel|none] [--early]     (--early: press at once, before anything is ready)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; }, flag = (n) => { const k = args.indexOf(n); if (k >= 0) args.splice(k, 1); return k >= 0; };
const shape = opt('--shape', 'wide'), gpu = opt('--gpu', 'nvidia'), early = flag('--early'), [site, out] = args;
const SIZE = { wide: [1440, 900, 1], tall: [412, 860, 2], side: [915, 412, 2] }, [width, height, deviceScaleFactor] = SIZE[shape], touch = shape !== 'wide';
const env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
const browser = await chromium.launch({ args: gpu === 'none' ? [] : ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'], env });
mkdirSync(out, { recursive: true });
const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor, hasTouch: touch, isMobile: touch, ignoreHTTPSErrors: true })).newPage(), t0 = Date.now(), at = () => `${((Date.now() - t0) / 1000).toFixed(2)} s`;
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('  ', m.type(), m.text().slice(0, 400)); });
page.on('pageerror', (e) => console.log('   page error', String(e.stack ?? e).slice(0, 900)));
const shot = async (n) => page.screenshot({ path: join(out, `${shape}-${n}.png`) });
try {
  await page.goto(site); await page.waitForSelector('[data-testid=home-drive]');
  await page.waitForFunction(() => [...document.querySelectorAll('.home-scene img')].every((i) => i.complete && i.naturalWidth)); console.log('picture', at());
  await shot('1-picture');
  if (!early) {
    await page.waitForSelector('.home-scene[data-live]', { timeout: 30000 }); console.log('live world', at());
    await page.waitForFunction(() => { const c = document.querySelector('.home-scene canvas'); return !!c && !!window.__cocoStage?.session?.world; }, null, { timeout: 40000 }).then(() => console.log('model', at()), () => console.log('model not there'));
    await page.waitForTimeout(700); await shot('2-live');
  }
  const pressed = Date.now(), since = () => `${Date.now() - pressed} ms`;
  await page.locator('[data-testid=home-drive]').click();
  for (let k = 0; k < 6; k++) { await shot(`3-flight-${k}`); console.log('  flight', k, since()); await page.waitForTimeout(90); }
  await page.waitForSelector('main[data-ready=true]', { timeout: 60000 }); console.log('ready', since());
  await page.waitForTimeout(500); await shot('4-behind');
  if (touch) { const b = await page.locator('.dr-joy').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 - 60); }
  else await page.keyboard.down('w');
  await page.waitForTimeout(1500); await shot('5-driving'); console.log('speed', await page.locator('[data-testid=speed]').innerText());
  if (touch) await page.mouse.up(); else await page.keyboard.up('w');
  console.log('draws', await page.evaluate(() => JSON.stringify(window.__cocoGame?.renderer.stats)), 'pose', await page.evaluate(() => JSON.stringify(window.__cocoGame?.tick?.pose)));
} catch (e) { console.log('FAILED', String(e).slice(0, 500)); await shot('9-failed'); }
await browser.close();
