// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: where the time goes that tools/v10/times.mjs measures: the same window, line and drawing without a graphics chip, once, with what was loaded when, how
 * long each picture took to draw and every pause of the page.
 *
 *   node tools/v10/where.mjs SITE press|link|again [--read 10] [--gpu intel|nvidia] [--fast]     (--fast: without the slow line)
 */
import { chromium } from 'playwright';
import { lineArgs, startLine, trust } from './line.mjs';

const args = process.argv.slice(2), opt = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d), [site, kind] = args, gpu = opt('--gpu', ''), read = Number(opt('--read', 10)) * 1000;
const line = await startLine(args.includes('--fast') ? { mbit: 2000, delay: 0 } : { mbit: 10, delay: 60 }), env = gpu === 'nvidia' ? { ...process.env, __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { ...process.env, __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' };
const browser = await chromium.launch({ env, args: [...(gpu ? ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] : ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist']), ...lineArgs(line.port), ...trust()] });
try {
  const p = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage();
  await p.addInitScript(() => {
    const say = window.v10log = [], t = (n, x = performance.now()) => say.push([Math.round(x), n]); window.v10t = t;
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.duration > 60) t(`pause ${Math.round(e.duration)} ms`, e.startTime); }).observe({ type: 'longtask', buffered: true });
    for (const [o, k, n] of [[FontFaceSet.prototype, 'load', 'fonts.load'], [window, 'createImageBitmap', 'createImageBitmap'], [Response.prototype, 'arrayBuffer', 'arrayBuffer']]) { const f = o[k]; o[k] = function (...a) { const x = performance.now(), r = f.apply(this, a); Promise.resolve(r).then(() => { if (performance.now() - x > 40) t(`waited ${Math.round(performance.now() - x)} ms for ${n} ${String(a[0]).slice(0, 40)}`); }); return r; }; }
    let g = null, live = false, moved = false, first = null, stage = null; const from = [];
    const look = () => {
      const s = window.__cocoStage; if (s && s !== stage) { stage = s; t('Home makes the world'); }
      if (stage?.sceneReady && !live) { live = true; t('the world is drawn'); } if (stage?.session?.world && !first) { first = true; t('the model is there (Home)'); }
      const n = window.__cocoGame;
      if (n && !g) { g = n; t('the driving page is there'); const f = n.renderer.frame.bind(n.renderer); let k = 0; n.renderer.frame = (d) => { const a = performance.now(); f(d); n.renderer.renderer.getContext().finish(); if (k++ < 14) t(`   picture ${k}: ${Math.round(performance.now() - a)} ms`); }; }
      const pose = n?.tick?.pose; if (pose) { if (!from.length) { from.push(...pose); t('first tick on the driving page'); } if (!moved && Math.hypot(pose[0] - from[0], pose[1] - from[1]) > 0.01) { moved = true; t('COCO moves'); } }
      requestAnimationFrame(look);
    }; look();
    addEventListener('keydown', (e) => { if (e.code === 'KeyW' && !e.repeat) t('W'); }, true);
  });
  if (kind === 'again') {   // the first visit, until it has driven; then this one, in a page of its own
    const q = await p.context().newPage(); await q.goto(site); await q.getByTestId('home-drive').waitFor(); await q.waitForTimeout(9000); await q.getByTestId('home-drive').click(); await q.waitForSelector('main[data-ready=true]'); await q.waitForTimeout(9000); await q.close();
  }
  await p.goto(site + (kind === 'link' ? '?view=play&game=free&world=depot' : ''), { waitUntil: 'commit' });
  if (kind === 'again') { await p.getByTestId('home-drive').waitFor(); await p.evaluate(() => window.v10t('PRESS')); await p.getByTestId('home-drive').click({ noWaitAfter: true }); }
  if (kind === 'press') { await p.getByTestId('home-drive').waitFor(); await p.waitForTimeout(Math.max(0, read - await p.evaluate(() => performance.now()))); await p.evaluate(() => window.v10t('PRESS')); await p.getByTestId('home-drive').click({ noWaitAfter: true }); }
  const until = Date.now() + 40000;
  while (Date.now() < until) { if (await p.evaluate(() => window.v10log.some((x) => x[1] === 'COCO moves'))) break; if (await p.evaluate(() => !!window.__cocoGame)) await p.keyboard.down('w'); await p.waitForTimeout(80); }
  const log = await p.evaluate(() => [...window.v10log, ...Object.entries(window.__cocoPerf?.marks ?? {}).map(([n, at]) => [Math.round(at - performance.timeOrigin), `* ${n}`]), ...performance.getEntriesByType('resource').filter((e) => e.duration > 30 || e.transferSize > 20000).map((e) => [Math.round(e.responseEnd), `  got ${e.name.split('/').pop().slice(0, 34)} (${Math.round(e.transferSize / 1000)} KB, asked ${Math.round(e.startTime)})`])]);
  for (const [at, n] of log.sort((a, b) => a[0] - b[0])) console.log(String(at).padStart(6), n);
} finally { await browser.close(); line.close(); }
