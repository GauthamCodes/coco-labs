// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// STOP and release in Drive while it is LIVE, against a loopback fixture: a driver, and someone who only watches.
// (V4.6's defect, a watcher told STOPPED while COCO drove on, was reproduced by this file's --expect-original on the
// page of that time; see its history.)
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { resolve, sep } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const { WebSocketServer } = createRequire(import.meta.resolve('pyodide'))('ws');
const [site, output] = process.argv.slice(2);
assert.ok(site && output, 'Usage: live_play_controls.mjs SITE OUT');
const out = resolve(output) + sep;
const host = '127.0.0.1';
const bridgePort = 19665;
const gatewayPort = 19666;
mkdirSync(out, { recursive: true });

class Cdr {
  buffer = Buffer.alloc(1200);
  offset = 4;
  constructor() { this.buffer[1] = 1; }
  align(n) { this.offset += (n - (this.offset - 4) % n) % n; }
  u32(v) { this.align(4); this.buffer.writeUInt32LE(v, this.offset); this.offset += 4; }
  f64(v) { this.align(8); this.buffer.writeDoubleLE(v, this.offset); this.offset += 8; }
  string(value) {
    const bytes = Buffer.from(value + '\0');
    this.u32(bytes.length);
    bytes.copy(this.buffer, this.offset);
    this.offset += bytes.length;
  }
  header(frame) { this.u32(1); this.u32(0); this.string(frame); }
  pose(x, y) { for (const v of [x, y, 0, 0, 0, 0, 1]) this.f64(v); }
  emptyCovariance() { for (let i = 0; i < 36; i++) this.f64(0); }
  packet(subscription) {
    const prefix = Buffer.alloc(13);
    prefix[0] = 1;
    prefix.writeUInt32LE(subscription, 1);
    return Buffer.concat([prefix, this.buffer.subarray(0, this.offset)]);
  }
}

const bridge = new WebSocketServer({ host, port: bridgePort });
const gateway = new WebSocketServer({ host, port: gatewayPort });
let browser;
let sim;
let interval;
let history = [];
const reply = (socket, event) => socket.send(JSON.stringify(event));
try {
  await Promise.all([once(bridge, 'listening'), once(gateway, 'listening')]);
  const observers = new Map();
  bridge.on('connection', socket => {
    reply(socket, { op: 'serverInfo', name: 'Synthetic UI reproduction', supportedEncodings: ['cdr'], capabilities: [] });
    reply(socket, { op: 'advertise', channels: [
      { id: 1, topic: '/tf', encoding: 'cdr', schemaName: 'tf2_msgs/msg/TFMessage' },
      { id: 2, topic: '/odom', encoding: 'cdr', schemaName: 'nav_msgs/msg/Odometry' },
    ] });
    socket.on('message', data => {
      const message = JSON.parse(String(data));
      if (message.op === 'subscribe') observers.set(socket, message.subscriptions);
    });
    socket.on('close', () => observers.delete(socket));
  });
  const gateways = new Map();
  gateway.on('connection', socket => {
    gateways.set(socket, false);
    socket.on('message', data => {
      const message = JSON.parse(String(data));
      const { type, mode } = message;
      history.push({ type, ...(mode ? { mode } : {}), t: Date.now() });
      if (type === 'hello') reply(socket, { type: 'welcome', protocol: 'coco.v1', config: {} });
      else if (type === 'ping') reply(socket, { type: 'pong', t: message.t });
      else if (type === 'claim' && sim.authorize) {
        gateways.set(socket, true);
        reply(socket, { type: 'ack', id: message.id });
      } else if (type === 'stop') {
        if (gateways.get(socket)) {
          sim.latched = true;
          sim.says = Date.now() + (sim.late ?? 0);   // (what it reports comes later than what it does)
          history.push({ type: 'fixture-accepted-stop' });
          reply(socket, { type: 'ack', id: message.id });
        } else {
          history.push({ type: 'fixture-refused-stop' });
          reply(socket, { type: 'error', code: 'driver_required', message: 'Only the driver can STOP.', id: message.id });
        }
      } else if (type === 'set_mode' && gateways.get(socket)) {
        sim.releaseRequested = true;
        reply(socket, { type: 'ack', id: message.id });
      }
    });
    socket.on('close', () => gateways.delete(socket));
  });
  const pulse = () => {
    if (!sim) return;
    const speed = sim.latched ? 0 : 0.35, latched = sim.latched && Date.now() >= (sim.says ?? 0);
    sim.x += speed / 10;
    for (const [socket, subscriptions] of sim.quiet ? [] : observers) {
      for (const { id, channelId } of subscriptions) {
        const cdr = new Cdr();
        if (channelId === 1) {
          cdr.u32(2);
          cdr.header('map'); cdr.string('odom'); cdr.pose(0, 0);
          cdr.header('odom'); cdr.string('base_footprint'); cdr.pose(sim.x, 6);
        } else {
          cdr.header('odom'); cdr.string('base_footprint'); cdr.pose(sim.x, 6);
          cdr.emptyCovariance();
          for (const v of [speed, 0, 0, 0, 0, 0]) cdr.f64(v);
          cdr.emptyCovariance();
        }
        socket.send(cdr.packet(id));
      }
    }
    for (const socket of gateways.keys()) reply(socket, { type: 'telemetry',
      robot: { truth: { x: sim.x, y: 6, yaw: 0 } },
      platform: { arbiter: { mode: latched ? 'stop' : sim.mode ?? 'teleop', active: latched ? 'stop' : sim.mode ?? 'teleop' }, stop: { latched } },
      nav: { goal: null },
    });
  };
  interval = setInterval(pulse, 100);
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
  for (const role of ['spectator', 'driver']) {
    sim = { x: 23, latched: false, authorize: role === 'driver', releaseRequested: false };
    history = [];
    const context = await browser.newContext(nothingPhone1(false));
    await context.grantPermissions(['local-network-access'], { origin: new URL(site).origin });
    const p = await context.newPage();
    // V8 close: the driver's touch-hold failed 3 times in CI (false !== true, which assertion unknown) and never locally.
    // The page records its own timeline of the hold, so a failure can be read rather than guessed.
    await p.addInitScript(() => {
      const trace = [];
      window.__holdTrace = trace;
      const at = () => Math.round(performance.now());
      for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture', 'contextmenu', 'touchstart', 'touchend', 'touchcancel']) {
        addEventListener(type, (e) => { const id = e.target?.closest?.('[data-testid]')?.getAttribute('data-testid'); if (/^hud-/.test(id ?? '')) trace.push([at(), type, id]); }, { capture: true });
      }
      const send = WebSocket.prototype.send;
      WebSocket.prototype.send = function (data) { if (typeof data === 'string' && /"type":"(stop|set_mode)"/.test(data)) trace.push([at(), 'send', JSON.parse(data).type]); return send.call(this, data); };
      try { new PerformanceObserver((list) => { for (const t of list.getEntries()) trace.push([Math.round(t.startTime), 'longtask', Math.round(t.duration)]); }).observe({ type: 'longtask', buffered: true }); } catch { /* none */ }
    });
    p.setDefaultTimeout(15000);
    const r = { site, role, fixture: 'Synthetic loopback Foxglove and gateway replies. No ROS 2, Gazebo, container or hardware.', browser: browser.version(), errors: [] };
    const test = id => p.getByTestId(id);
    const snapshot = () => p.evaluate(() => ({
      mode: document.querySelector('[data-testid=mode-chip]')?.dataset.mode,
      speed: document.querySelector('[data-testid=speed] .v')?.textContent,
      release: document.querySelector('[data-testid=hud-release]')?.getAttribute('aria-label'),
    }));
    p.on('pageerror', error => r.errors.push(String(error)));
    try {
      // V10: the page that connects opens with the drive (Pause no longer leads there); a phone held upright goes on upright
      await p.goto(new URL('?view=play&game=free&world=depot&live=1', site).href, { waitUntil: 'domcontentloaded' });
      r.build = await p.locator('meta[name=coco-build]').getAttribute('content');
      await test('drive-upright').tap({ timeout: 60000 });
      await test('r5-live-sheet').waitFor({ timeout: 120000 });
      assert.equal(await test('r5-live-docker').evaluate((e) => e.closest('details').open), true, 'the part for one’s own computer is open');
      await test('r5-live-url').fill('ws://' + host + ':' + bridgePort);
      if (role === 'driver') await test('r5-live-code').fill('AUIFAKE0');
      await test('r5-live-connect').click();
      // the label and the message in one look: the message goes by itself after a few seconds
      r.connected = await (await p.waitForFunction(() => document.querySelector('[data-testid=evidence-badge]')?.textContent.includes('Live ROS 2') && document.querySelector('[data-testid=play-message]')?.textContent)).jsonValue();
      assert.match(r.connected, role === 'driver' ? /You are driving COCO in Gazebo now/ : /You are watching/, 'the page says who drives');
      await p.waitForFunction(() => document.querySelector('[data-testid=mode-chip]')?.dataset.mode === 'manual');
      r.before = { page: await snapshot(), gateway: { ...sim } };
      const stopBox = await test('hud-stop').boundingBox();
      await p.touchscreen.tap(stopBox.x + stopBox.width / 2, stopBox.y + stopBox.height / 2);
      if (role === 'spectator') {
        const refusal = test('play-message').filter({ hasText: /Only the driver can STOP/i });
        await refusal.waitFor({ timeout: 5000 });
        r.refusal = await refusal.innerText();
        await p.screenshot({ path: out + 'spectator-refusal-visible.jpg', quality: 78 });
      }
      await p.waitForTimeout(1000);
      r.afterStop = { page: await snapshot(), gateway: { ...sim } };
      if (role === 'spectator') {
        assert.equal(r.afterStop.page.mode, 'manual');
        assert.equal(r.afterStop.page.release, undefined);
        assert.equal(r.afterStop.gateway.latched, false);
        assert.ok(r.afterStop.gateway.x > r.before.gateway.x + 0.25);
      } else {
        assert.equal(r.afterStop.gateway.latched, true);
        assert.equal(r.afterStop.page.mode, 'stopped');
        const box = await test('hud-release').boundingBox();
        const cdp = await context.newCDPSession(p);
        const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
        const holdFrom = await p.evaluate(() => performance.now());
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await p.waitForTimeout(1500);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        // V8 close: the hold releases on the lift, so set_mode leaves the page as the lift is handled; wait (10 s at
        // most) for it to reach the fixture rather than read the fixture in the same instant
        const until = Date.now() + 10000;
        while (!sim.releaseRequested && Date.now() < until) await p.waitForTimeout(50);
        r.afterTouchHold = { page: await snapshot(), gateway: { ...sim } };
        r.holdTrace = await p.evaluate((from) => window.__holdTrace.filter(([t]) => t >= from - 50).map(([t, ...rest]) => [Math.round(t - from), ...rest]), holdFrom);
        assert.equal(r.afterTouchHold.gateway.latched, true, 'the gateway stays latched until it confirms');
        assert.equal(r.afterTouchHold.page.mode, 'stopped', 'the page stays stopped until the gateway confirms');
        assert.equal(sim.releaseRequested, true, 'a 1.5 s touch-hold asked the gateway to release');
        assert.equal(history.filter(e => e.type === 'stop').length, 1, 'one STOP only');
        assert.ok(history.some(e => e.type === 'set_mode' && e.mode === 'teleop'), 'set_mode teleop was sent');
        await p.screenshot({ path: out + 'driver-waiting-for-gateway-release.jpg', quality: 78 });
        sim.latched = false;
        await p.waitForFunction(() => document.querySelector('[data-testid=mode-chip]')?.dataset.mode === 'manual');
        r.afterGatewayConfirms = { page: await snapshot(), gateway: { ...sim } };
        assert.equal(await test('hud-stop').isVisible(), true, 'STOP is back once the gateway confirms');
        await p.screenshot({ path: out + 'driver-gateway-released.jpg', quality: 78 });
        // V10: the thumb stays on the stick and moves on while STOP is on its way. Choosing a mode is what releases STOP at the gateway, so nothing may be sent until its report is there
        sim.mode = 'auto'; sim.late = 700;
        const pad = await p.evaluate(() => { const b = document.querySelector('.dr-stick, [data-testid=g1-stick], [data-testid=hud-stick]')?.getBoundingClientRect(); return b && { x: b.x + b.width / 2, y: b.y + b.height / 2 }; }) ?? { x: 100, y: 330 };
        const octagon = await test('hud-stop').boundingBox(), other = { x: octagon.x + octagon.width / 2, y: octagon.y + octagon.height / 2, id: 2 }, thumb = (dy) => ({ x: pad.x, y: pad.y - dy, id: 1 });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb(0)] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [thumb(45)] });
        const drives = Date.now() + 5000; while (!history.some((e, k) => k > history.length - 6 && e.type === 'drive') && Date.now() < drives) await p.waitForTimeout(50);
        assert.ok(history.at(-1).type === 'drive' || history.at(-2)?.type === 'drive', 'the thumb drives');
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb(45), other] });
        const stopped = Date.now() + 5000; while (!sim.latched && Date.now() < stopped) await p.waitForTimeout(20);
        assert.equal(sim.latched, true, 'a second finger on STOP');
        const upTo = history.findLastIndex((e) => e.type === 'stop');
        for (const dy of [38, 52, 30, 48, 35, 50, 41, 55]) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [thumb(dy), other] }); await p.waitForTimeout(60); }
        r.whileStopIsOnItsWay = history.slice(upTo + 1).filter((e) => e.type === 'set_mode' || e.type === 'drive');
        assert.deepEqual(r.whileStopIsOnItsWay, [], 'a thumb that stays on the stick must not undo STOP');
        await p.waitForFunction(() => document.querySelector('[data-testid=mode-chip]')?.dataset.mode === 'stopped', null, { timeout: 8000 });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        sim.latched = false; sim.late = 0; sim.mode = 'teleop'; history.splice(upTo, 1);
        await p.waitForFunction(() => document.querySelector('[data-testid=mode-chip]')?.dataset.mode === 'manual');
        // V9: Gazebo has no pause, so COCO keeps moving behind Pause: the page says so, and STOP still works beside it
        await test('g1-pause').tap();
        const pause = test('g1-pause-menu');
        await pause.waitFor();
        const from = sim.x;
        await p.waitForTimeout(600);
        assert.ok(sim.x > from, 'the fixture drives on while Pause is open');
        r.pauseSays = (await pause.innerText()).slice(0, 200);
        assert.match(r.pauseSays, /COCO keeps going in Gazebo/, 'Pause says COCO has not stopped');
        const beside = await test('hud-stop').boundingBox();
        await p.touchscreen.tap(beside.x + beside.width / 2, beside.y + beside.height / 2);
        const by = Date.now() + 5000;
        while (!sim.latched && Date.now() < by) await p.waitForTimeout(50);
        assert.equal(sim.latched, true, 'STOP beside an open Pause stopped COCO');
        assert.equal(history.filter(e => e.type === 'stop').length, 2, 'one STOP each time');
        await p.screenshot({ path: out + 'driver-stop-beside-pause.jpg', quality: 78 });
        // V10: the browser model stands still while ROS 2 drives. The key that was held when that began must not drive it on when it comes back
        const model = () => p.evaluate(() => { const s = window.__cocoGame.session, t = s.lastTick; return { v: t?.v ?? 0, tick: t?.tick ?? 0 }; });
        const leave = async () => { await test('r5-menu-live').tap(); await test('r5-live-disconnect').tap(); await test('r5-live-connect').waitFor(); };
        sim.latched = false; await leave();
        sim.quiet = true;   // (the connection takes its time: the visitor closes the page and drives the model meanwhile)
        await test('r5-live-url').fill('ws://' + host + ':' + bridgePort); await test('r5-live-code').fill('AUIFAKE0'); await test('r5-live-connect').tap(); await p.waitForTimeout(400);
        await p.keyboard.press('Escape'); await p.keyboard.down('KeyW');
        await p.waitForFunction(() => (window.__cocoGame.session.lastTick?.v ?? 0) > 0.1, null, { timeout: 15000 });
        sim.quiet = false;
        await p.waitForFunction(() => document.querySelector('[data-testid=evidence-badge]')?.textContent.includes('Live ROS 2'), null, { timeout: 15000 });
        await p.keyboard.up('KeyW');
        await test('g1-pause').tap(); await leave(); await p.keyboard.press('Escape');
        const back = await model(); await p.waitForFunction((n) => (window.__cocoGame.session.lastTick?.tick ?? 0) > n + 8, back.tick, { timeout: 15000 });
        r.modelAfterwards = await model();
        assert.ok(Math.abs(r.modelAfterwards.v) < 0.005, `the model drives on with a key that was let go long ago (${r.modelAfterwards.v} m/s)`);
      }
      r.pass = true;
    } catch (error) {
      r.pass = false;
      r.error = String(error).slice(0, 1600);
      r.body = await p.locator('body').innerText({ timeout: 1000 }).then(s => s.slice(0, 2500)).catch(() => '');
      process.exitCode = 1;
    } finally {
      r.gatewayIntents = history.filter(frame => frame.type !== 'ping');
      writeFileSync(out + role + '.json', JSON.stringify(r, null, 2) + '\n');
      console.log(role, r.pass, r.error ?? '', r.holdTrace ? 'holdTrace ' + JSON.stringify(r.holdTrace) : '');
      await context.close();
    }
  }
} finally {
  clearInterval(interval);
  await browser?.close();
  for (const server of [bridge, gateway]) {
    for (const client of server.clients) client.terminate();
    server.close();
  }
}
