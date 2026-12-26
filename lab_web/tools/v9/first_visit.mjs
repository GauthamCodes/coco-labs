// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * What somebody downloads who opens this site for the first time and only reads one page, on a phone's screen and on a
 * computer's: everything that arrives, also in the background. It opens the page, reads down to its end, and stays: until
 * V9's last change a copy of the whole site was fetched 15 seconds after any page had opened, about 12 MB.
 *
 * V10: Home gets the drive ready while somebody reads, so that it can begin at once: the hall, COCO, and then Python (Gautham, 2026-12-25; it replaces
 * his limit of 1.5 MB). With data saving switched on, or on a slow line, it waits for the press, and the old limit holds.
 *
 *   node tools/v9/first_visit.mjs SITE [OUT.json] [--page '?view=learn'] [--seconds 30] [--most 7] [--saving 1.5]
 *
 * Each page is read four times: on both screens, as it is and with data saving switched on. Fails when a visit took more megabytes than --most, or with data saving
 * than --saving (1 MB = 1,000,000 bytes), or left a service worker behind. A phone, and data saving, are emulated here.
 */
// Playwright leaves out what a service worker fetches unless this is set before it starts
process.env.PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS = '1';
const { chromium } = await import('playwright');
const { writeFileSync } = await import('node:fs');
const { launchOptions } = await import('../g1/gpu.mjs');
const { SIZES } = await import('./look.mjs');

const args = process.argv.slice(2), option = (name, or) => { const i = args.indexOf(name); return i < 0 ? or : args.splice(i, 2)[1]; };
const page = option('--page', ''), seconds = Number(option('--seconds', 30)), most = Number(option('--most', 7)), least = Number(option('--saving', 1.5)), [site, out] = args;
const kindOf = (url) => (/\.(js|mjs|css|html)$/.test(url) || url.endsWith('/') ? 'code' : /\.woff2$/.test(url) ? 'type' : /\.(avif|webp|png|jpg|svg|ico)$/.test(url) ? 'pictures' : /\.(mp4|webm)$/.test(url) ? 'clips' : /\.glb$/.test(url) ? 'robot' : 'data');

const browser = await chromium.launch(launchOptions());
const visits = await Promise.all([['portrait', false], ['desktop', false], ['portrait', true], ['desktop', true]].map(async ([size, saving]) => {
  const context = await browser.newContext({ ...SIZES[size], ...(saving ? { extraHTTPHeaders: { 'Save-Data': 'on' } } : {}) }), files = new Map(), sizes = [];
  if (saving) await context.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: Object.assign(new EventTarget(), { saveData: true, effectiveType: '4g' }) }));
  context.on('requestfinished', (r) => sizes.push(r.sizes().then((s) => {
    const url = new URL(r.url()); if (url.protocol === 'blob:' || url.protocol === 'data:') return;
    const name = url.pathname + (r.serviceWorker() ? ' (background)' : ''), bytes = s.responseBodySize + s.responseHeadersSize;
    files.set(name, (files.get(name) ?? 0) + bytes);
  }).catch(() => { /* a request the browser gave up */ })));
  const p = await context.newPage(), t0 = Date.now(), wait = (ms) => p.waitForTimeout(ms);
  await p.goto(site + page, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('h1', { timeout: 60000 }); await wait(2500);
  const { height, view } = await p.evaluate(() => ({ height: document.documentElement.scrollHeight, view: innerHeight }));
  for (let y = 0; y < height; y += view * .5) { await p.evaluate((to) => scrollTo({ top: to, behavior: 'smooth' }), y); await wait(900); }
  await wait(Math.max(0, seconds * 1000 - (Date.now() - t0)));
  const workers = await p.evaluate(async () => (await navigator.serviceWorker?.getRegistrations())?.length ?? 0);
  await Promise.all(sizes); await context.close();
  const kinds = {}; let bytes = 0;
  for (const [name, n] of files) { bytes += n; const kind = name.endsWith('(background)') ? 'background' : kindOf(name); kinds[kind] = (kinds[kind] ?? 0) + n; }
  return { size, saving, megabytes: +(bytes / 1e6).toFixed(3), files: files.size, seconds: Math.round((Date.now() - t0) / 1000), workers, kinds,
    largest: [...files].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, n]) => `${(n / 1000).toFixed(0)} kB ${name.split('/').slice(-2).join('/')}`) };
}));
await browser.close();
const pass = visits.every((v) => v.megabytes <= (v.saving ? least : most) && v.workers === 0), report = { page: page || 'Home', most, most_saving: least, pass, visits };
if (out) writeFileSync(out, JSON.stringify(report, null, 1) + '\n');
for (const v of visits) console.log(`${v.size === 'portrait' ? 'phone (emulated)' : 'computer'}${v.saving ? ', saving data' : ''}: ${v.megabytes} MB in ${v.files} files, ${v.seconds} s, ${v.workers} worker(s). ${Object.entries(v.kinds).map(([k, n]) => `${k} ${(n / 1000).toFixed(0)} kB`).join(', ')}\n  ${v.largest.join('; ')}`);
console.log(pass ? 'PASS' : 'FAIL'); process.exitCode = pass ? 0 : 1;
