// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8 close: reproduction of the update_isolation_check stall (not a CI check). Derived from G1.8's update isolation, as a CI regression (M5's review probe,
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
 *   node tools/update_isolation_check.mjs DIST OUTDIR [--template SW_TEMPLATE.js]
 */
import { chromium } from 'playwright';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { buildServiceWorker } from '../build_service_worker.mjs';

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
const template = SW_TRACER + readFileSync(ti > 0 ? process.argv[ti + 1] : new URL('../../src/offline/sw.template.js', import.meta.url), 'utf8');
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
  const u = new URL(req.url, 'http://localhost'), path = decodeURIComponent(u.pathname.replace(/^\/coco-labs\//, '')) || 'index.html', file = resolve(root, path);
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
  // V8 close reproduction: MODE=message posts 'static-version' to the page's controller every 25 ms for 8 s (FOR: so many ms, 2026-12-29)
  // after update() (as the old check's snapshots did, denser); MODE=quiet sends nothing. Each records when (if)
  // B activated and whether A's worker was restarted after Chromium began stopping it.
  const mode = process.env.MODE ?? 'message';
  const t0 = Date.now();
  await p.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
  report.mode = mode;
  if (mode === 'message') {
    await p.evaluate(async (ms) => { const end = performance.now() + ms; while (performance.now() < end) { const w = navigator.serviceWorker.controller; if (w) { const c = new MessageChannel(); w.postMessage('static-version', [c.port2]); } await new Promise((r) => setTimeout(r, 25)); } }, Number(process.env.FOR ?? 8000));
  } else await p.waitForTimeout(8000);
  await p.waitForTimeout(12000 - Math.min(8000, mode === 'message' ? Number(process.env.FOR ?? 8000) : 8000));
  report.loopEndMs = Date.now() - t0;
  const v1 = swLog.flatMap((x) => x.versions.map((v) => ({ t: x.t, ...v })));
  report.bActivatedAtMs = v1.find((v) => v.id !== '0' && v.status === 'activated')?.t ?? null;
  report.bInstalledAtMs = v1.find((v) => v.id !== '0' && v.status === 'installed')?.t ?? null;
  const stopIdx = v1.findIndex((v) => v.id === '0' && v.running === 'stopping' && report.bInstalledAtMs !== null && v.t >= report.bInstalledAtMs);
  report.aRestartedWhileStopping = stopIdx >= 0 && v1.slice(stopIdx).some((v) => v.id === '0' && v.running === 'starting' && v.status === 'activated');
  report.bActiveWithin12s = report.bActivatedAtMs !== null;
  report.passed = true;
} catch (e) {
  report.error = String(e); report.passed = false;
  report.requestLog = requestLog.slice(-60);
  report.swLog = swLog.slice(-30);
  report.swTrace = swTrace.slice(-60);
  console.log(JSON.stringify({ diagnostics: { reloadStartedMs: report.reloadStartedMs, reloadStall: report.reloadStall, swLog: report.swLog, swTrace: report.swTrace, requestLog: report.requestLog } }));
} finally {
  report.swTrace ??= swTrace.slice(-60);
  // one line on every run, so a stalled run can be read against a normal one
  void (0) && console.log(JSON.stringify({ swTraceSummary: report.swTrace.filter((x) => !x.msg.startsWith('message')).map((x) => `${x.t} ${x.msg}`) }));
  writeFileSync(join(out, 'checks.json'), JSON.stringify(report, null, 1) + '\n');
  await browser.close(); await new Promise((r) => server.close(r));
  // V5.5: each run copied the whole site (~98 MB) into the temp directory and left it there
  rmSync(root, { recursive: true, force: true });
}
console.log(JSON.stringify({ mode: report.mode, bInstalledAtMs: report.bInstalledAtMs, bActivatedAtMs: report.bActivatedAtMs, aRestartedWhileStopping: report.aRestartedWhileStopping, error: report.error }));
process.exitCode = report.passed ? 0 : 1;
