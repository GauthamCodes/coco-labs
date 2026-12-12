// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.5 browser half against the real broker (hosting/measure/e2e_browser_local.py), on this machine.
 *
 *   VITE_COCO_HOSTED_BASE=http://127.0.0.1:8780 npx vite build --outDir DIR && npx vite preview --outDir DIR --port 4733
 *   node tools/v6/hosted_e2e.mjs http://localhost:4733/coco-labs/ OUT.json
 *
 * Play from ?live=hosted: the sheet opens, the proof of work runs in the page, the queue and start phases show,
 * READY hands the proxied URLs to LIVE. A second visitor from the same address is refused in words (one per
 * visitor) and keeps the browser model. Disconnect ends the session at the broker.
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';

const [site, out] = process.argv.slice(2);
const b = await chromium.launch(launchOptions());
const rep = { site, when: new Date().toISOString(), phases: [], requests: [], second: null, errors: [], pass: false };
const t0 = Date.now();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
const p = await ctx.newPage();
p.on('pageerror', (e) => rep.errors.push(String(e)));
p.on('request', (r) => { const u = new URL(r.url()); if (u.port === '8780') rep.requests.push(`${r.method()} ${u.pathname}${u.search ? '?…' : ''}`); });
p.on('websocket', (ws) => rep.requests.push(`WS ${new URL(ws.url()).pathname}`));
await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
await p.goto(`${site}?view=play&game=free&world=depot&live=hosted`);
await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 300000 });
await p.click('[data-testid="g1-play"]');
let last = '';
const deadline = Date.now() + 120000;
while (Date.now() < deadline) {
  const words = await p.evaluate(() => [document.querySelector('[data-testid="v6-hosted-phase"]')?.textContent, document.querySelector('[data-testid="r5-live-status"]')?.textContent].filter(Boolean).join(' | '));
  if (words && words !== last) { rep.phases.push({ s: +((Date.now() - t0) / 1000).toFixed(1), words }); last = words; }
  if (/Could not|failed|closed|answer|LIVE|Disconnected|simulator/i.test(words) && rep.requests.some((r) => r.startsWith('WS /s/'))) break;
  await p.waitForTimeout(250);
}
await p.screenshot({ path: out.replace(/\.json$/, '-1.png'), timeout: 60000 }).catch((e) => rep.errors.push(`screenshot: ${e.message.split('\n')[0]}`));
// a second visitor (same address): one session per visitor
const ctx2 = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
const q = await ctx2.newPage();
await q.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
await q.goto(`${site}?view=play&game=free&world=depot&live=hosted`);
await q.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 300000 });
await q.click('[data-testid="g1-play"]');
await q.waitForFunction(() => /browser model/.test(document.querySelector('[data-testid="r5-live-status"]')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
rep.second = await q.evaluate(() => document.querySelector('[data-testid="r5-live-status"]')?.textContent ?? null);
await q.screenshot({ path: out.replace(/\.json$/, '-2.png'), timeout: 60000 }).catch(() => {});
// the first visitor leaves: the session ends at the broker
const close = p.locator('[data-testid="r5-live-disconnect"]');
if (await close.count()) await close.click();
else await p.locator('[data-testid="v6-hosted-cancel"]').click().catch(() => {});
await p.waitForTimeout(1500);
rep.ended_by_visitor = rep.requests.some((r) => r.startsWith('DELETE /api/sessions/'));
rep.pass = rep.requests.includes('GET /api/challenge') && rep.requests.includes('POST /api/sessions')
  && rep.requests.some((r) => r.startsWith('WS /s/') && r.endsWith('/bridge')) && rep.requests.some((r) => r.startsWith('WS /s/') && r.endsWith('/ws'))
  && /one per address/.test(rep.second ?? '') && rep.ended_by_visitor && rep.errors.filter((e) => !e.startsWith('screenshot:')).length === 0;
writeFileSync(out, JSON.stringify(rep, null, 1));
console.log(JSON.stringify({ pass: rep.pass, phases: rep.phases, requests: [...new Set(rep.requests)], second: rep.second, ended: rep.ended_by_visitor, errors: rep.errors.slice(0, 3) }, null, 1));
await b.close();
process.exit(rep.pass ? 0 : 1);
