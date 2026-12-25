// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.5 browser half against the real broker (hosting/measure/e2e_browser_local.py), on this machine.
 *
 *   VITE_COCO_HOSTED_BASE=http://127.0.0.1:8780 npx vite build --outDir DIR && npx vite preview --outDir DIR --port 4733
 *   node tools/v6/hosted_e2e.mjs http://localhost:4733/coco-labs/ OUT.json
 *   node tools/v6/hosted_e2e.mjs https://gauthamcodes.github.io/coco-labs/ OUT.json https://coco-ros2.malaysiawest.cloudapp.azure.com
 *     (the live site against the real host: the start is about a minute; when LIVE connects it also drives
 *      forward for 2 s and records the pose the stack reports)
 *
 * Play from ?live=hosted: the sheet opens, the proof of work runs in the page, the queue and start phases show,
 * READY hands the proxied URLs to LIVE. A second visitor from the same address is refused in words (one per
 * visitor) and keeps the browser model. Disconnect ends the session at the broker.
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';
import { label, openConnection } from '../v9/live_page.mjs';

const [site, out, brokerArg] = process.argv.slice(2);
const brokerHost = brokerArg ? new URL(brokerArg).host : null;
const isBroker = (u) => (brokerHost ? u.host === brokerHost : u.port === '8780');
const b = await chromium.launch(launchOptions());
const rep = { site, when: new Date().toISOString(), phases: [], requests: [], second: null, errors: [], pass: false };
const t0 = Date.now();
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
const p = await ctx.newPage();
p.on('pageerror', (e) => rep.errors.push(String(e)));
p.on('request', (r) => { const u = new URL(r.url()); if (isBroker(u)) rep.requests.push(`${r.method()} ${u.pathname}${u.search ? '?…' : ''}`); });
let stackPose = null;   // the stack's own pose, from the gateway's telemetry (map frame)
p.on('websocket', (ws) => {
  rep.requests.push(`WS ${new URL(ws.url()).pathname}`);
  ws.on('framereceived', (f) => {
    if (typeof f.payload !== 'string' || !f.payload.includes('"telemetry"')) return;
    try { const m = JSON.parse(f.payload); if (m.robot?.pose) stackPose = { x: m.robot.pose.x, y: m.robot.pose.y, frame: m.robot.frame }; } catch { /* not JSON */ }
  });
});
await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
await p.goto(`${site}?view=play&game=free&world=depot&live=hosted`);
await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 300000 });
await p.click('[data-testid="g1-play"]');
let last = '';
const deadline = Date.now() + (brokerHost ? 300000 : 120000);
const chip = () => label(p);
while (Date.now() < deadline) {
  const words = await p.evaluate(() => [document.querySelector('[data-testid="v6-hosted-phase"]')?.textContent, document.querySelector('[data-testid="r5-live-status"]')?.textContent].filter(Boolean).join(' | '));
  if (words && words !== last) { rep.phases.push({ s: +((Date.now() - t0) / 1000).toFixed(1), words }); last = words; }
  if (brokerHost && /LIVE/.test(await chip())) { rep.live_chip_s = +((Date.now() - t0) / 1000).toFixed(1); break; }
  if (/Could not|failed|closed|answer|switched off|Disconnected|simulator/i.test(words) && rep.requests.some((r) => r.startsWith('WS /s/'))) break;
  if (/switched off|not available|busy/i.test(words)) break;
  await p.waitForTimeout(250);
}
rep.chip = await chip();
if (brokerHost && /LIVE/.test(rep.chip)) {
  // drive forward for 2 s; the pose is what the stack reports to the page (Play's own tick)
  // the stack's pose from the gateway's telemetry: what ROS 2 says, not the page's drawing
  const pose = async () => stackPose && { ...stackPose };
  await p.waitForTimeout(3000);
  await p.locator('canvas').first().click({ position: { x: 300, y: 300 } }).catch(() => {});   // focus Play
  // the gateway may hold STOP for a new driver: release it (R), as a visitor does
  if (await p.getByTestId('hud-release').isVisible()) { await p.keyboard.press('KeyR'); await p.waitForTimeout(2000); }
  const p0 = await pose();
  await p.keyboard.down('KeyW'); await p.waitForTimeout(2000); await p.keyboard.up('KeyW'); await p.waitForTimeout(1500);
  const p1 = await pose();
  rep.drive = { held_s: 2, before: p0, after: p1, moved_m: p0 && p1 ? +Math.hypot(p1.x - p0.x, p1.y - p0.y).toFixed(3) : null };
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
// LIVE closes its page when it connects: open it again to reach Disconnect
await openConnection(p).catch(() => {});
await p.waitForTimeout(500);
const close = p.locator('[data-testid="r5-live-disconnect"]');
if (await close.count()) await close.click();
else await p.locator('[data-testid="v6-hosted-cancel"]').click().catch(() => {});
await p.waitForTimeout(1500);
rep.ended_by_visitor = rep.requests.some((r) => r.startsWith('DELETE /api/sessions/'));
rep.pass = rep.requests.includes('GET /api/challenge') && rep.requests.includes('POST /api/sessions')
  && rep.requests.some((r) => r.startsWith('WS /s/') && r.endsWith('/bridge')) && rep.requests.some((r) => r.startsWith('WS /s/') && r.endsWith('/ws'))
  && /one per address/.test(rep.second ?? '') && rep.ended_by_visitor && rep.errors.filter((e) => !e.startsWith('screenshot:')).length === 0
  && (!brokerHost || (/LIVE/.test(rep.chip) && (rep.drive?.moved_m ?? 0) > 0.05));   // live: LIVE connected and the stack moved COCO
writeFileSync(out, JSON.stringify(rep, null, 1));
console.log(JSON.stringify({ pass: rep.pass, phases: rep.phases, requests: [...new Set(rep.requests)], second: rep.second, ended: rep.ended_by_visitor, errors: rep.errors.slice(0, 3) }, null, 1));
await b.close();
process.exit(rep.pass ? 0 : 1);
