// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * G1.8: update isolation, as a CI regression (M5's review probe,
 * tools/perf/m5_review_update.mjs, with assertions). A copy of the built site is
 * served as build A; a page opens and is controlled by A's service worker; the site
 * is rebuilt in place as build B (static hosting: A's files are gone) and B's worker
 * takes over the open page. Then, for the page that is still build A:
 *
 *   - openDocumentMixed: false -- a file it asks for is A's bytes, never B's, both
 *     by its own fetch and by its workers' build-pinned path (__b/<A>/...);
 *   - "New version ready" is shown, and the page was not reloaded;
 *   - A's cache is kept while the page is open, and deleted once no page of A is;
 *   - a reload gives a consistent build B.
 *
 * V9 (2026-12-25): a visitor who only reads has no worker and no copy. For two pages of theirs, open while a third build C
 * is published whose files have other names (B's are gone):
 *
 *   - reading alone registered no worker;
 *   - the next page they open loads, in C, at its own address;
 *   - what starts COCO's model says that a new version is ready, and works after Reload.
 *
 *   node tools/update_isolation_check.mjs DIST OUTDIR [--template SW_TEMPLATE.js]
 */
import { chromium } from 'playwright';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildServiceWorker } from './build_service_worker.mjs';
import { begin } from './v10/begin.mjs';

const [dist, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = mkdtempSync(join(tmpdir(), 'g1-update-'));
cpSync(resolve(dist), root, { recursive: true, filter: (p) => !p.includes('/v1') });
// --template OLD.js runs the same checks against another worker template (M5's fails them: the control)
const ti = process.argv.indexOf('--template');
// V5.5: a tracer is prepended to the worker under test. It reports lifecycle events, each navigation's respondWith
// and when it settles, and cache deletions, as GET /__swlog?... to this test server. A worker's own fetches bypass
// its fetch handler, so the trace survives a frozen page. The production template is unchanged.
const SW_TRACER = `const __swT=(...a)=>{try{fetch(self.registration.scope+'__swlog?'+encodeURIComponent(a.join(' ')),{cache:'no-store'}).catch(()=>{})}catch{}};
self.addEventListener('install',()=>__swT('install'));self.addEventListener('activate',()=>__swT('activate'));
self.addEventListener('message',e=>__swT('message',typeof e.data==='string'?e.data:(e.data&&e.data.type)||'?'));
{const rw=FetchEvent.prototype.respondWith;FetchEvent.prototype.respondWith=function(p){const nav=this.request.mode==='navigate';
if(nav){__swT('respondWith navigate',new URL(this.request.url).pathname);Promise.resolve(p).then(()=>__swT('responded navigate'),e=>__swT('respond failed navigate',String(e)))}return rw.call(this,p)}}
{const del=CacheStorage.prototype.delete;CacheStorage.prototype.delete=function(n){__swT('caches.delete start',n);return del.call(this,n).then(r=>{__swT('caches.delete done',n);return r})}}
const __c={fetch:[0,0],body:[0,0],digest:[0,0],put:[0,0]};const __w=(k,p)=>{__c[k][0]++;return p.then(r=>{__c[k][1]++;return r})};
{const f=self.fetch.bind(self);self.fetch=(...a)=>String(a[0]).includes('__swlog')?f(...a):__w('fetch',f(...a))}
{const ab=Response.prototype.arrayBuffer;Response.prototype.arrayBuffer=function(){return __w('body',ab.call(this))}}
{const dg=SubtleCrypto.prototype.digest;SubtleCrypto.prototype.digest=function(...a){return __w('digest',dg.apply(this,a))}}
{const put=Cache.prototype.put;Cache.prototype.put=function(...a){return __w('put',put.apply(this,a))}}
let __hb;self.addEventListener('install',()=>{__hb=setInterval(()=>__swT('hb',JSON.stringify(__c)),1000)});self.addEventListener('activate',()=>clearInterval(__hb));
`;
const template = SW_TRACER + readFileSync(ti > 0 ? process.argv[ti + 1] : new URL('../src/offline/sw.template.js', import.meta.url), 'utf8');
// V5.5: on CI only, the reload after the simulated deploy hung for 90 s on two V5.5 runs (0 of 23 elsewhere;
// never locally, even on one core). These logs explain such a stall when it happens.
const T0 = Date.now();
const requestLog = [];
const swLog = [];
const swTrace = [];
const server = createServer((req, res) => {
  if (req.url.includes('/__swlog?')) {
    swTrace.push({ t: Date.now() - T0, msg: decodeURIComponent(req.url.split('/__swlog?')[1]) }); if (swTrace.length > 300) swTrace.shift();
    res.writeHead(204).end(); return;
  }
  const entry = { t: Date.now() - T0, url: req.url, sw: req.headers['service-worker'] ?? null, mode: req.headers['sec-fetch-mode'] ?? null };
  requestLog.push(entry); if (requestLog.length > 400) requestLog.shift();
  res.on('finish', () => { entry.ms = Date.now() - T0 - entry.t; entry.status = res.statusCode; });
  const u = new URL(req.url, 'http://localhost'), path = decodeURIComponent(u.pathname.replace(/^\/coco-labs\//, '')).replace(/(^|\/)$/, '$1index.html'), file = resolve(root, path);   // a folder is its index.html, as on GitHub Pages
  if (!file.startsWith(root + '/') || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  const mime = file.endsWith('.html') ? 'text/html' : /\.m?js$/.test(file) ? 'text/javascript' : file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.json') ? 'application/json' : file.endsWith('.css') ? 'text/css' : 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const site = `http://127.0.0.1:${server.address().port}/coco-labs/`;
const browser = await chromium.launch(process.env.G1_CHROMIUM ? { executablePath: process.env.G1_CHROMIUM } : {});
const report = { scope: 'Functional deploy test (G1.8 update isolation), not a timing measurement', errors: [], checks: {} };
const PROBE = 'review-static-probe.json';
try {
  writeFileSync(join(root, PROBE), '"A"');
  const a = buildServiceWorker(root, template); report.versionA = a.version;
  const p = await browser.newPage();
  p.on('pageerror', (e) => report.errors.push(String(e)));
  const cdp = await p.context().newCDPSession(p);
  cdp.on('ServiceWorker.workerVersionUpdated', (e) => { swLog.push({ t: Date.now() - T0, versions: e.versions.map((v) => ({ id: v.versionId, status: v.status, running: v.runningStatus, script: v.scriptURL.split('/').pop() })) }); if (swLog.length > 200) swLog.shift(); });
  await cdp.send('ServiceWorker.enable').catch(() => {});
  // navigations wait for the document, then for the title -- not for every subresource ('load'),
  // which a busy CI runner has taken over 30 s to fire (twice: 05b1553, 5d3cdb2)
  const NAV = { waitUntil: 'domcontentloaded', timeout: 90000 };
  await p.goto(site, NAV); await p.getByTestId('title').waitFor({ timeout: 90000 });
  await p.evaluate(() => { window.__notReloaded = true; });
  await p.evaluate(async () => { await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }); });
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 60000 });
  const controllerVersion = () => p.evaluate(() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = (e) => r(e.data); navigator.serviceWorker.controller.postMessage('static-version', [c.port2]); }));
  const snapshot = () => p.evaluate(async ([probe]) => {
    const build = document.querySelector('meta[name="coco-build"]').content;
    const own = await (await fetch('./' + probe)).json();
    const pr = await fetch(`./__b/${build}/${probe}`), pinned = pr.ok ? await pr.json() : `HTTP ${pr.status}`;
    const controller = await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = (e) => r(e.data); navigator.serviceWorker.controller.postMessage('static-version', [c.port2]); });
    return { documentBuild: build, asset: own, pinnedAsset: pinned, controller };
  }, [PROBE]);
  // the page says hello (its build) on controllerchange; give it a moment, then read A's files once
  await p.waitForTimeout(500);
  report.before = await snapshot();
  const cachesOf = () => p.evaluate(() => caches.keys());
  writeFileSync(join(root, PROBE), '"B"');
  const b = buildServiceWorker(root, template); report.versionB = b.version;
  // V8 close: wait for B to take over without messaging A's worker. The earlier wait (G2.9) was an async
  // predicate, and waitForFunction does not await one: the returned Promise is truthy, so it passed at once and
  // the snapshots below messaged A's worker while B was installing. In both CI stalls read (jobs 154401667029 and
  // 155226228846, run 50321734498), B installed, Chromium began stopping A to activate B, and one of those messages restarted A
  // (worker 0: stopping, stopped, starting within 12 ms). B then stayed "installed" for 17 s, the notice never
  // showed, and the reload killed A mid-navigation, which never answered. controllerchange is the page's own signal
  // that B claimed it; nothing is sent to A while it is being replaced.
  await p.evaluate(() => { window.__controllerChanged = new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', () => r(true), { once: true })); });
  await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  report.controllerChanged = await p.evaluate(() => Promise.race([window.__controllerChanged, new Promise((r) => setTimeout(() => r(false), 120000))]));
  if (!report.controllerChanged) throw new Error('B did not take over the open page in 120 s');
  report.takeoverMs = Date.now() - T0;
  const askVersion = () => p.evaluate(() => new Promise((r) => { const w = navigator.serviceWorker.controller; if (!w) { r(null); return; } const c = new MessageChannel(); const t = setTimeout(() => r(null), 5000); c.port1.onmessage = (e) => { clearTimeout(t); r(e.data); }; w.postMessage('static-version', [c.port2]); }));
  report.controllerAfterTakeover = await askVersion();
  if (report.controllerAfterTakeover !== b.version) throw new Error(`after controllerchange the controller is ${report.controllerAfterTakeover}, not B`);
  report.observations = [];
  for (let i = 0; i < 20; i++) { report.observations.push(await snapshot()); await p.waitForTimeout(100); }
  report.openDocumentMixed = report.observations.some((x) => x.documentBuild !== x.controller && (x.asset === 'B' || x.pinnedAsset === 'B'));
  report.stableBSeen = report.observations.some((x) => x.controller === b.version);
  await p.getByTestId('update-notice').waitFor({ timeout: 15000 }).catch(() => {});
  report.noticeShown = await p.getByTestId('update-notice').isVisible();
  report.noticeButtons = await p.evaluate(() => [...document.querySelectorAll('[data-testid="update-notice"] button')].map((x) => x.textContent));
  report.notReloaded = await p.evaluate(() => window.__notReloaded === true);
  report.cachesWhileAOpen = await cachesOf();
  report.aCacheKeptWhileOpen = report.cachesWhileAOpen.some((n) => n.endsWith('-' + a.version));
  report.reloadStartedMs = Date.now() - T0;
  let stallTimer;
  const stall = new Promise((r) => { stallTimer = setTimeout(async () => {
    const probe = p.evaluate(async () => { const reg = await navigator.serviceWorker.getRegistration(); return { controller: !!navigator.serviceWorker.controller, active: reg?.active?.state ?? null, waiting: reg?.waiting?.state ?? null, installing: reg?.installing?.state ?? null, caches: await caches.keys() }; });
    r({ atMs: Date.now() - T0, page: await Promise.race([probe, new Promise((q) => setTimeout(() => q('page did not answer in 5 s'), 5000))]).catch((e) => String(e)) });
  }, 20000); });
  try { await p.reload(NAV); } catch (e) { report.reloadStall = await Promise.race([stall, new Promise((q) => setTimeout(() => q('no stall probe'), 30000))]); throw e; } finally { clearTimeout(stallTimer); }
  await p.getByTestId('title').waitFor({ timeout: 90000 });
  await p.waitForTimeout(1500);
  report.afterReload = await snapshot();
  report.hardReloadConsistent = report.afterReload.documentBuild === b.version && report.afterReload.asset === 'B' && report.afterReload.pinnedAsset === 'B';
  report.cachesAfterReload = await cachesOf();
  // Chrome itself makes a deleted copy again, empty, when it stores what it has compiled of a script that came from there (found 2026-12-26 in 5 of 20 crowded runs). So what counts is
  // that nothing is left in it; the next page clears the empty one away (sw.template.js, `drop`; test/service_worker.test.ts)
  report.leftInA = await p.evaluate(async (v) => { const name = (await caches.keys()).find((n) => n.endsWith('-' + v)); return name ? (await (await caches.open(name)).keys()).length : 0; }, a.version);
  report.aCacheDeletedOnceClosed = report.leftInA === 0;
  report.controllerAfterReload = await controllerVersion();
  // the game's model worker boots through the build-pinned path (Pyodide, the packs) under B
  const pinnedRequests = [];
  p.on('request', (r) => { if (r.url().includes('/__b/')) pinnedRequests.push(r.url().replace(site, '')); });
  await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
  await p.goto(`${site}?view=play&game=free&world=proving&tier=low`);
  await begin(p);
  report.pinnedRequests = pinnedRequests.slice(0, 12);
  report.pinnedWorkerBoots = pinnedRequests.some((u) => u.includes(`__b/${b.version}/generated/pyodide/`)) && pinnedRequests.some((u) => u.includes(`__b/${b.version}/generated/arena/`));
  /* a visitor who only reads: no worker, no copy */
  const reader = await browser.newContext(), home = await reader.newPage(), answer = await reader.newPage();
  for (const q of [home, answer]) q.on('pageerror', (e) => report.errors.push(String(e)));
  await home.goto(site, NAV); await home.getByTestId('title').waitFor({ timeout: 90000 });
  await answer.goto(`${site}?view=workbench&question=depot-search`, NAV); await answer.locator('[data-testid=rs-again-start]:enabled').waitFor({ timeout: 90000 });
  report.readerWorkers = await home.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
  const renamed = ['Contents', 'arena.worker'].map((name) => { const f = readdirSync(join(root, 'assets')).find((x) => x.startsWith(name + '-') && x.endsWith('.js')); if (!f) throw new Error('no chunk ' + name); return [f, f.replace(/(.)\.js$/, (_, c) => (c === 'x' ? 'y' : 'x') + '.js')]; });
  for (const [was, now] of renamed) renameSync(join(root, 'assets', was), join(root, 'assets', now));
  for (const f of readdirSync(root, { recursive: true }).filter((x) => x.endsWith('.html') || /^assets\/.*\.js$/.test(x))) {
    const text = readFileSync(join(root, f), 'utf8'), next = renamed.reduce((t, [was, now]) => t.replaceAll(was, now), text); if (next !== text) writeFileSync(join(root, f), next);
  }
  const c = buildServiceWorker(root, template), buildOf = (q) => q.evaluate(() => document.querySelector('meta[name="coco-build"]').content); report.versionC = c.version;
  await home.evaluate(() => { window.__notReloaded = true; });
  await home.locator('[data-testid=site-header] a:visible', { hasText: 'Learn' }).click();
  await home.getByRole('heading', { level: 1, name: 'How a robot finds its way' }).waitFor({ timeout: 30000 });
  report.readerHome = { build: await buildOf(home), loadedAgain: await home.evaluate(() => window.__notReloaded !== true), at: new URL(home.url()).pathname };
  const says = answer.getByTestId('rs-again-says'), start = () => answer.getByTestId('rs-again-start').click();
  await start(); await answer.getByTestId('update-notice').waitFor({ timeout: 30000 });
  report.readerAnswer = { said: await says.textContent(), build: await buildOf(answer) };
  await answer.getByTestId('update-reload').click(); await answer.locator('[data-testid=rs-again-start]:enabled').waitFor({ timeout: 90000 });
  await start(); await answer.waitForFunction(() => /[1-9]\d* of 200 done, (all )?exactly the same/.test(document.querySelector('[data-testid=rs-again-says]')?.textContent ?? ''), null, { timeout: 120000 });
  Object.assign(report.readerAnswer, { after: await buildOf(answer), then: await says.textContent() });
  await reader.close();
  report.checks = {
    reader_has_no_worker: report.readerWorkers === 0,
    reader_next_page_in_C: report.readerHome.build === c.version && report.readerHome.loadedAgain && /\/learn\/$/.test(report.readerHome.at),
    reader_model_after_reload: report.readerAnswer.build === b.version && report.readerAnswer.after === c.version,
    openDocumentMixed_false: report.openDocumentMixed === false && report.stableBSeen,
    page_A_reads_A: report.observations.every((x) => x.asset === 'A' && x.pinnedAsset === 'A'),
    new_version_notice: report.noticeShown && report.noticeButtons.join('|') === 'Save run|Reload',
    no_forced_reload: report.notReloaded,
    old_cache_kept_while_open: report.aCacheKeptWhileOpen,
    old_cache_deleted_once_closed: report.aCacheDeletedOnceClosed,
    reload_consistent_B: report.hardReloadConsistent,
    model_worker_pinned: report.pinnedWorkerBoots,
    no_page_errors: report.errors.length === 0,
  };
  report.passed = Object.values(report.checks).every(Boolean);
} catch (e) {
  report.error = String(e); report.passed = false;
  report.requestLog = requestLog.slice(-60);
  report.swLog = swLog.slice(-30);
  report.swTrace = swTrace.slice(-60);
  console.log(JSON.stringify({ diagnostics: { reloadStartedMs: report.reloadStartedMs, reloadStall: report.reloadStall, swLog: report.swLog, swTrace: report.swTrace, requestLog: report.requestLog } }));
} finally {
  report.swTrace ??= swTrace.slice(-60);
  // one line on every run, so a stalled run can be read against a normal one
  console.log(JSON.stringify({ swTraceSummary: report.swTrace.filter((x) => !x.msg.startsWith('message')).map((x) => `${x.t} ${x.msg}`) }));
  writeFileSync(join(out, 'checks.json'), JSON.stringify(report, null, 1) + '\n');
  await browser.close(); await new Promise((r) => server.close(r));
  // V5.5: each run copied the whole site (~98 MB) into the temp directory and left it there
  rmSync(root, { recursive: true, force: true });
}
console.log(JSON.stringify({ passed: report.passed, checks: report.checks, error: report.error }));
process.exitCode = report.passed ? 0 : 1;
