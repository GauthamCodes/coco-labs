// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V7.2 against a REAL GitHub Codespace, from the public site, as a visitor does it.
 *
 *   node tools/v7/codespace_e2e.mjs 'https://gauthamcodes.github.io/coco-labs/?view=play&...&cs=NAME&csd=app.github.dev#code=CODE' \
 *     OUT.json --browser chromium|firefox [--shots DIR]
 *
 * The link is the one `coco-codespace` prints. Steps, each recorded with what the stack itself reported back over
 * the forwarded port (the gateway's telemetry and replies, never the page's drawing):
 *   1. LIVE: the evidence chip turns LIVE; every WebSocket's URL (must be wss:// to *.app.github.dev).
 *   2. drive: W held 2 s; the stack's pose moves.
 *   3. Nav2 goal: a tap on the floor sends nav_goal; the gateway accepts it and the stack's pose moves toward it.
 *   4. STOP: the STOP button; the gateway confirms the latch and the pose stops changing.
 *   5. spawn: the sample cart is created in Gazebo (spawn_result ok); an URDF with a <gazebo><plugin> is refused.
 * The control code is never written to OUT or the console.
 */
import { chromium, firefox } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const [link, out] = args;
const opt = (k, d) => { const i = args.indexOf(k); return i > 0 ? args[i + 1] : d; };
const which = opt('--browser', 'chromium');
const shots = opt('--shots', null);
const video = opt('--video', null);   // records the run (the release demo's LIVE part)
if (shots) mkdirSync(shots, { recursive: true });
const UNSAFE = '<robot name="sneaky"><link name="base"><visual><geometry><box size="0.2 0.2 0.2"/></geometry></visual></link>'
  + '<gazebo><plugin name="x" filename="libgz-sim-system.so"/></gazebo></robot>';

const rep = { browser: which, when: new Date().toISOString(), sockets: [], steps: {}, errors: [], pass: false };
const t0 = Date.now();
const s = () => +((Date.now() - t0) / 1000).toFixed(1);
const b = await (which === 'firefox' ? firefox : chromium).launch(which === 'firefox' ? {} : { args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', ...(video ? { recordVideo: { dir: video, size: { width: 1280, height: 720 } } } : {}) });
const p = await ctx.newPage();
p.on('pageerror', (e) => rep.errors.push(String(e).slice(0, 200)));
let pose = null; let latched = null; const sent = []; const got = [];
p.on('websocket', (ws) => {
  const u = new URL(ws.url());
  rep.sockets.push({ at_s: s(), scheme: u.protocol, host: u.host, path: u.pathname });
  ws.on('framesent', (f) => { if (typeof f.payload === 'string') { try { const m = JSON.parse(f.payload); if (m.type && m.type !== 'ping') sent.push({ at_s: s(), type: m.type }); } catch { /* binary */ } } });
  ws.on('framereceived', (f) => {
    if (typeof f.payload !== 'string') return;
    try {
      const m = JSON.parse(f.payload);
      if (m.type === 'telemetry') { if (m.robot?.pose) pose = { x: m.robot.pose.x, y: m.robot.pose.y }; if (m.platform?.stop) latched = m.platform.stop.latched; return; }
      if (m.type && !['pong', 'ping'].includes(m.type)) got.push({ at_s: s(), type: m.type, ok: m.ok, code: m.code, message: m.message?.slice(0, 160), verdict: m.verdict, name: m.name, accepted: m.accepted });
    } catch { /* not JSON */ }
  });
});
const shot = async (name) => { if (shots) await p.screenshot({ path: join(shots, name), timeout: 60000 }).catch((e) => rep.errors.push(`shot ${name}: ${e.message.split('\n')[0]}`)); };
const chip = () => p.evaluate(() => document.querySelector('[data-testid="r5-evidence-chip"]')?.textContent ?? '');
const text = (id) => p.evaluate((t) => document.querySelector(`[data-testid="${t}"]`)?.textContent ?? '', id);
const dist = (a, c) => (a && c ? +Math.hypot(c.x - a.x, c.y - a.y).toFixed(3) : null);

try {
  await p.addInitScript(() => { try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* none */ } });
  await p.goto(link);
  await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 300000 });
  await p.click('[data-testid="g1-play"]');
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline && !/LIVE/.test(await chip())) await p.waitForTimeout(250);
  rep.steps.live = { chip: await chip(), at_s: s(), status: await text('r5-live-status') };
  rep.link_forgotten = !(await p.evaluate(() => location.hash.includes('code=') || location.search.includes('cs=')));
  await p.waitForTimeout(3000);
  await shot('live.jpg');
  if (/LIVE/.test(rep.steps.live.chip)) {
    // (not Escape: in Play that is Pause.) The gateway latches STOP when a driver connects: release it (R), as a
    // visitor does, before driving.
    for (let i = 0; i < 20 && !/HOLD/.test(await p.locator('button.g1-stop').first().textContent().catch(() => '') ?? ''); i++) await p.waitForTimeout(250);
    rep.steps.release = { button_before: await p.locator('button.g1-stop').first().textContent().catch(() => null), latched_before: latched };
    await p.keyboard.press('KeyR'); await p.waitForTimeout(2000);
    rep.steps.release.latched_after = latched; rep.steps.release.sent = sent.slice(-4);
    // 2. drive
    const d0 = pose; await p.keyboard.down('KeyW'); await p.waitForTimeout(2000); await p.keyboard.up('KeyW'); await p.waitForTimeout(1500);
    rep.steps.drive = { before: d0, after: pose, moved_m: dist(d0, pose), drive_frames: sent.filter((f) => f.type === 'drive').length };
    // 3. Nav2 goal: tap the floor ahead
    const g0 = pose; const gotBefore = got.length;
    await p.mouse.click(640, 190);   // the floor ahead of COCO (1280x720, chase camera): places the goal
    await p.waitForTimeout(800);
    await p.keyboard.press('KeyF');  // AUTO: sends it to Nav2
    await p.waitForTimeout(12000);
    rep.steps.goal = { sent_nav_goal: sent.some((f) => f.type === 'nav_goal'), replies: got.slice(gotBefore).slice(0, 6), before: g0, after: pose, moved_m: dist(g0, pose), status: await text('r5-live-status') };
    await shot('goal.jpg');
    // 4. STOP
    await p.keyboard.press('Space');   // STOP (two STOP buttons exist, one per layout; the key is the desktop one)
    await p.waitForTimeout(1500);
    const st0 = pose; await p.waitForTimeout(3000);
    rep.steps.stop = { sent_stop: sent.some((f) => f.type === 'stop'), latched, held_m: dist(st0, pose), button: await p.locator('button.g1-stop:visible').first().textContent().catch(() => null) };
    await shot('stop.jpg');
    // release the latch (R) so spawning has a known pose; spawning does not need motion
    await p.keyboard.press('KeyR').catch(() => {});
    // 5. spawn: open the LIVE sheet
    await p.locator('[data-testid="r5-live-button"]').click();
    await p.waitForSelector('[data-testid="v7-spawn-cart"]', { timeout: 15000 });
    const sp0 = got.length;
    await p.click('[data-testid="v7-spawn-cart"]');
    await p.waitForFunction(() => /in Gazebo and|not created/.test(document.querySelector('[data-testid="v7-spawn-words"]')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
    rep.steps.spawn_safe = { words: await text('v7-spawn-words'), result: got.slice(sp0).find((m) => m.type === 'spawn_result') ?? null };
    await shot('spawn.jpg');
    const un0 = got.length;
    await p.setInputFiles('[data-testid="v7-spawn-file"]', { name: 'sneaky.urdf', mimeType: 'application/xml', buffer: Buffer.from(UNSAFE) });
    await p.waitForTimeout(5000);
    rep.steps.spawn_unsafe = { replies: got.slice(un0).slice(0, 4), status: await text('r5-live-status'), words: await text('v7-spawn-words') };
  }
} catch (e) { rep.errors.push(`step: ${e.message.split('\n')[0]}`); }

const st = rep.steps;
rep.checks = {
  live: /LIVE/.test(st.live?.chip ?? ''),
  wss_to_codespace: rep.sockets.length > 0 && rep.sockets.filter((x) => x.host.endsWith('.app.github.dev')).every((x) => x.scheme === 'wss:') && rep.sockets.some((x) => x.host.endsWith('.app.github.dev')),
  code_removed_from_address: rep.link_forgotten === true,
  drive_moved: (st.drive?.moved_m ?? 0) > 0.05,
  goal_sent_and_moved: !!st.goal?.sent_nav_goal && (st.goal?.moved_m ?? 0) > 0.05 && !st.goal.replies.some((m) => m.type === 'error'),
  stop_latched_and_held: !!st.stop?.sent_stop && st.stop.latched === true && (st.stop.held_m ?? 1) < 0.02,
  spawn_safe_created: st.spawn_safe?.result?.ok === true,
  spawn_unsafe_refused: (st.spawn_unsafe?.replies ?? []).some((m) => m.type === 'error' && /refused/i.test(m.message ?? '')),
};
rep.pass = Object.values(rep.checks).every(Boolean) && rep.errors.length === 0;
rep.sockets = rep.sockets.map((x) => ({ ...x, host: x.host.replace(/^[^.]*?(-\d+)\./, '<codespace>$1.') }));   // the Codespace's name is not kept
writeFileSync(out, JSON.stringify(rep, null, 1));
console.log(JSON.stringify({ browser: which, pass: rep.pass, checks: rep.checks, errors: rep.errors.slice(0, 3) }, null, 1));
await ctx.close(); await b.close();
process.exit(rep.pass ? 0 : 1);
