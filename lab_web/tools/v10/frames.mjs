// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: how smoothly it drives. A free drive in the Depot, W held and some turning, for --seconds; then the time between two pictures (middle, the
 * slowest one in a hundred, the longest) and every pause of the page over 50 ms.
 *
 *   node tools/v10/frames.mjs SITE [--gpu intel|nvidia] [--phone] [--seconds 12]
 *
 * --phone: a window of 915 x 412 (a phone is driven sideways) at 2.625 pixels each, touch, and a processor four times slower: a rough stand-in for a mid-range phone, never the
 * real thing. The graphics chip stays this laptop's.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), site = args[0], gpu = opt('--gpu', 'intel'), phone = args.includes('--phone'), seconds = Number(opt('--seconds', 12));
const env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
const browser = await chromium.launch({ env, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] });
try {
  const context = await browser.newContext({ ignoreHTTPSErrors: true, ...(phone ? { viewport: { width: 915, height: 412 }, deviceScaleFactor: 2.625, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }) }), page = await context.newPage();
  await page.addInitScript(() => { window.v10long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.v10long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); });
  if (phone) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto(`${site}?view=play&game=free&world=depot`);
  await page.waitForSelector('main[data-ready=true]', { timeout: 60000 }); await page.waitForTimeout(2500);
  const from = await page.evaluate(() => { const g = window.v10gaps = []; let last = 0; const f = (t) => { if (last) g.push(t - last); last = t; window.v10raf = requestAnimationFrame(f); }; requestAnimationFrame(f); return performance.now(); });
  const keys = ['w', 'w', 'a', 'w', 'd', 'w'], each = (seconds * 1000) / keys.length;
  for (const k of keys) { await page.keyboard.down(k); await page.waitForTimeout(each); await page.keyboard.up(k); }
  const r = await page.evaluate((from) => { cancelAnimationFrame(window.v10raf); const g = [...window.v10gaps].sort((a, b) => a - b), gl = window.__cocoGame.renderer.renderer.getContext(), d = gl.getExtension('WEBGL_debug_renderer_info'); return { fps: Math.round(1000 / g[g.length >> 1]), middle: +g[g.length >> 1].toFixed(1), slowest1in100: +g[Math.floor(g.length * 0.99)].toFixed(1), longest: +g[g.length - 1].toFixed(1), pictures: g.length, pauses: window.v10long.filter((l) => l[0] > from), draws: window.__cocoGame.renderer.stats.draws, px: [gl.drawingBufferWidth, gl.drawingBufferHeight], chip: d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL).slice(0, 70) : '', pose: window.__cocoGame.tick.pose.map((v) => +v.toFixed(2)) }; }, from);
  console.log(JSON.stringify({ gpu, phone, mains: readFileSync('/sys/class/power_supply/ACAD/online', 'utf8').trim() === '1', profile: execFileSync('powerprofilesctl', ['get'], { encoding: 'utf8' }).trim(), ...r }));
} finally { await browser.close(); }
