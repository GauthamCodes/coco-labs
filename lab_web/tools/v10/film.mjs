// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: a short film of the way from Home to driving, as it happens: the live first scene, the press, the flight in behind COCO, a few metres by hand,
 * then a goal and the path COCO plans there. Nothing is staged or cut: every picture the browser shows is kept with its own time.
 *
 *   node tools/v10/film.mjs SITE OUT.mp4 [--shape wide|tall] [--gpu nvidia|intel]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2), opt = (n, d) => { const k = args.indexOf(n); return k < 0 ? d : args.splice(k, 2)[1]; };
const shape = opt('--shape', 'wide'), gpu = opt('--gpu', 'nvidia'), [site, out] = args, tall = shape === 'tall';
const env = { ...process.env, ...(gpu === 'nvidia' ? { __NV_PRIME_RENDER_OFFLOAD: '1', __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/10_nvidia.json' } : { __EGL_VENDOR_LIBRARY_FILENAMES: '/usr/share/glvnd/egl_vendor.d/50_mesa.json' }) };
const size = tall ? { width: 412, height: 860 } : { width: 1280, height: 800 }, scale = tall ? 2 : 1;
const browser = await chromium.launch({ env, args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist', '--enable-gpu'] }), tmp = mkdtempSync(join(process.env.CLAUDE_JOB_DIR ?? tmpdir(), 'film-'));
try {
  const context = await browser.newContext({ viewport: size, deviceScaleFactor: scale, hasTouch: tall, isMobile: tall, ignoreHTTPSErrors: true }), page = await context.newPage(), cdp = await context.newCDPSession(page), frames = [];
  // (an emulated phone's whole screen would be this laptop's: the page asks for it at the press, and here nobody answers)
  if (tall) await page.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
  await page.goto(site);
  await page.waitForFunction(() => window.__cocoStage?.session?.world && document.querySelector('.home-scene[data-live]'), null, { timeout: 60000 });
  // begin when the forklift comes into sight, as it does every few seconds
  await page.waitForFunction(() => { const a = window.__cocoStage.session.lastTick?.game?.actors?.find((x) => x[0] === 'forklift_north_south'); return a && a[2] > 15.2 && a[2] < 15.7 && a[3] > 0; }, null, { timeout: 20000, polling: 50 });
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push([metadata.timestamp, data]); void cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 93, maxWidth: size.width * scale, maxHeight: size.height * scale, everyNthFrame: 1 });
  const wait = (ms) => page.waitForTimeout(ms);
  await wait(1300);
  await page.locator('[data-testid=home-drive]').click({ noWaitAfter: true });
  await page.waitForSelector('main[data-ready=true]'); await wait(1500);
  const hold = async (key, ms) => {
    if (!tall) { await page.keyboard.down(key); await wait(ms); await page.keyboard.up(key); return; }
    const b = await page.locator('.dr-joy').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2, [dx, dy] = { w: [0, -58], a: [-30, -48], d: [30, -48] }[key];
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 5 }); await wait(ms); await page.mouse.up();
  };
  await hold('w', 2600); await wait(250);
  // a goal beyond the end of the aisle, on the map
  await page.locator('[data-testid=hud-primary]').click(); await wait(900);
  const plan = page.locator('.dr-plan canvas'), box = await plan.boundingBox();
  const [x, y] = await page.evaluate(({ box, turned }) => {   // where on the picture of the map that place is
    const w = window.__cocoGame.session.world, gx = (33.4 - w.origin[0]) / w.resolution, gy = w.height - (11.4 - w.origin[1]) / w.resolution, [cw, ch] = turned ? [box.height, box.width] : [box.width, box.height], k = Math.min(cw / w.width, ch / w.height);
    const px = (cw - w.width * k) / 2 + gx * k, py = (ch - w.height * k) / 2 + gy * k; return turned ? [py, box.height - px] : [px, py];
  }, { box, turned: tall });
  await plan.click({ position: { x, y } }); await wait(700);
  await page.locator('[data-testid=hud-primary]').click(); await wait(6000);
  await cdp.send('Page.stopScreencast');
  // each picture stays until the next one came
  const list = frames.map(([t, data], k) => { const f = join(tmp, `${String(k).padStart(5, '0')}.jpg`); writeFileSync(f, Buffer.from(data, 'base64')); return `file '${f}'\nduration ${((frames[k + 1]?.[0] ?? t + 0.05) - t).toFixed(4)}`; }).join('\n');
  writeFileSync(join(tmp, 'list.txt'), `${list}\nfile '${join(tmp, `${String(frames.length - 1).padStart(5, '0')}.jpg`)}'\n`);
  mkdirSync(dirname(resolve(out)), { recursive: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', join(tmp, 'list.txt'), '-vf', `fps=60,scale=${size.width * scale}:-2:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart', out]);
  const s = frames[frames.length - 1][0] - frames[0][0];
  console.log(`${out}: ${frames.length} pictures in ${s.toFixed(1)} s (${(frames.length / s).toFixed(0)} a second)`);
} finally { await browser.close(); rmSync(tmp, { recursive: true }); }
