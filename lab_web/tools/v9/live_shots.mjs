// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: Drive on COCO's real ROS 2 software in Gazebo, checked as a visitor uses it, and the live picture of the Run
 * real ROS 2 page. Evidence class: LIVE. It needs a COCO stack on this computer, in the Depot, that has just started
 * (docker run ... --level depot, or docker/coco-ros2/entrypoint.sh), so that COCO stands where it starts.
 *
 *   COCO_CODE=... G1_GPU=intel node tools/v9/live_shots.mjs SITE OUT_DIR upright|side|drive|connected
 *
 *   upright, side   a phone, held one way or the other: let go of STOP and drive with a finger, STOP with a second one
 *   drive           by hand, then with Nav2 to several places, one of them down an aisle (aisle_1.png to aisle_4.png, to look at); STOP while Nav2 drives, by
 *                   key and with Pause open; taking over by hand; a cart in Gazebo; back to the model
 *   connected       the moment after connecting (drive.png); from the second connection on, STOP is on at that moment
 *
 * The code is COCO's own (it prints a new one for each connection); it comes from the environment and is never written.
 * Every distance is Gazebo's own (robot.truth in the gateway's telemetry), not what the page draws. live_<part>.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { connectOwn, message, openConnection, waitForLabel } from './live_page.mjs';

const [SITE, OUT, PART] = process.argv.slice(2);
if (!process.env.COCO_CODE || !['upright', 'side', 'drive', 'connected'].includes(PART)) { console.error('COCO_CODE=... node tools/v9/live_shots.mjs SITE OUT_DIR upright|side|drive|connected'); process.exit(2); }
mkdirSync(OUT, { recursive: true });
const rec = { schema: 'coco_lab.v9_live_shots', part: PART, evidence_class: 'LIVE (COCO\'s ROS 2 stack in Gazebo on this computer)', site: SITE, started: new Date().toISOString(), steps: [] };
const log = (name, value) => { rec.steps.push({ name, ...value }); console.log(name, JSON.stringify(value)); };

/** What the page needs to be read from outside: the gateway's last telemetry. */
const listen = () => {
  try { localStorage.setItem('coco.prefs.v1.tutorial', 'true'); } catch { /* no storage: the first hint shows */ }
  const Socket = window.WebSocket;
  window.WebSocket = class extends Socket {
    constructor(...a) { super(...a); this.addEventListener('message', (e) => { if (typeof e.data !== 'string') return; const m = JSON.parse(e.data); if (m.type === 'telemetry') window.__telemetry = m; }); }
  };
};
const truth = (p) => p.evaluate(() => { const t = window.__telemetry.robot.truth; return [t.x, t.y, t.yaw]; });
const latched = (p) => p.evaluate(() => window.__telemetry.platform.stop.latched);
const goal = (p) => p.evaluate(() => window.__telemetry.nav?.goal?.status ?? null);
const apart = (a, b) => +Math.hypot(a[0] - b[0], a[1] - b[1]).toFixed(3);
const until = async (p, is, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await is()) return Date.now() - t; await p.waitForTimeout(100); } return null; };
const moving = (p) => until(p, async () => { const a = await truth(p); await p.waitForTimeout(300); return apart(a, await truth(p)) > 0.03; }, 15000);

async function open(b, device) {
  const ctx = await b.newContext(device), p = await ctx.newPage();
  p.on('pageerror', (e) => log('page error', { text: String(e).slice(0, 300) }));
  await p.addInitScript(listen);
  // V10: the drive begins by itself; its link to a stack on this computer opens the page that connects (Pause no longer leads there)
  await p.goto(`${SITE}?view=play&game=free&world=depot&live=1`);
  await p.getByTestId('r5-live-sheet').waitFor({ timeout: 60000 });
  await p.waitForTimeout(800);
  const t = Date.now();
  await connectOwn(p, process.env.COCO_CODE);
  const live = await waitForLabel(p, 'LIVE', 20000);
  log('connected', { live, ms: Date.now() - t, stop_on: live && await latched(p), says: await message(p) });
  if (!live) { await b.close(); finish(1); }
  await p.waitForTimeout(700);
  return p;
}

/** Hold the red button until it lets go. */
async function letGo(p) {
  if (!await latched(p)) return;
  const r = await p.getByTestId('hud-release').boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(1000); await p.mouse.up(); await p.waitForTimeout(500);
  const a = await truth(p); await p.waitForTimeout(1500);
  log('let go by holding the button', { stop_on: await latched(p), then_moved_m: apart(a, await truth(p)) });
}
/** How far COCO rolls on once STOP is pressed, and whether it then stands still. */
async function stops(p, name, press) {
  await moving(p);
  const a = await truth(p); await press();
  const ms = await until(p, () => latched(p), 3000); await p.waitForTimeout(1200);
  const c = await truth(p); await p.waitForTimeout(2000);
  log(name, { ms, rolled_on_m: apart(a, c), moved_after_m: apart(c, await truth(p)) });
}

/** Turn by hand until the place is in the picture, click the floor there, or the map if it is too far away, and press Go. */
async function send(p, x, y, heading) {
  const off = async () => { const q = await truth(p), d = (heading ?? Math.atan2(y - q[1], x - q[0])) - q[2]; return Math.atan2(Math.sin(d), Math.cos(d)); };
  for (let k = 0; k < 4 && Math.abs(await off()) > (heading === undefined ? 0.25 : 0.08); k++) {
    const way = Math.sign(await off()), key = way > 0 ? 'KeyA' : 'KeyD';
    await p.keyboard.down(key);
    await until(p, async () => Math.sign(await off()) !== way || Math.abs(await off()) < 0.14, 8000);
    await p.keyboard.up(key); await p.waitForTimeout(600);
  }
  const at = await p.evaluate(([wx, wy]) => {
    let best = [0, 0, Infinity];
    for (let py = 60; py < innerHeight - 10; py += 10) for (let px = 10; px < innerWidth; px += 10) {
      const q = window.__cocoGame.renderer.pick(px, py), d = q ? Math.hypot(q[0] - wx, q[1] - wy) : Infinity;
      if (d < best[2]) best = [px, py, d];
    }
    return best;
  }, [x, y]);
  if (at[2] > 0.8) {   // too far away for the picture: on the map
    await p.keyboard.press('KeyM'); await p.getByTestId('tactical-map').waitFor(); await p.waitForTimeout(300);
    const [mx, my] = await p.evaluate(([wx, wy]) => {
      const w = window.__cocoGame.session.client.world, c = document.querySelector('[data-testid=tactical-map] canvas').getBoundingClientRect(), mpp = Math.max(w.width * w.resolution / c.width, w.height * w.resolution / c.height);
      return [c.x + c.width / 2 + (wx - w.origin[0] - w.width * w.resolution / 2) / mpp, c.y + c.height / 2 - (wy - w.origin[1] - w.height * w.resolution / 2) / mpp];
    }, [x, y]);
    await p.mouse.click(mx, my); await p.getByTestId('tactical-map').waitFor({ state: 'detached' });
  } else await p.mouse.click(at[0], at[1]);
  await p.waitForTimeout(400);
  await p.getByTestId('hud-primary').click();
  await until(p, async () => await goal(p) === 'executing', 8000);
}
/** The goal Nav2 was given (the click lands on the nearest floor in the picture, not always on the place asked for), and how far from it COCO ended. */
const arrives = async (p) => {
  const ms = await until(p, async () => await goal(p) !== 'executing', 120000); await p.waitForTimeout(400);
  const { given, pose } = await p.evaluate(() => { const t = window.__telemetry; return { given: [t.nav.goal.x, t.nav.goal.y], pose: [t.robot.pose.x, t.robot.pose.y] }; }), real = await truth(p);
  log('Nav2', { to: given.map((v) => +v.toFixed(2)), status: await goal(p), seconds: ms === null ? null : +(ms / 1000).toFixed(1), from_the_goal_m: apart(given, real), belief_off_m: apart(pose, real), says: await message(p) });
};

async function byFinger(b, side) {
  const p = await open(b, nothingPhone1(side)), cdp = await p.context().newCDPSession(p), way = side ? 'on its side' : 'upright';
  const touch = (type, ...at) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at });
  const middle = async (id, n) => { const r = await p.getByTestId(id).boundingBox(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), id: n }; };
  if (await latched(p)) { await touch('touchStart', await middle('hud-release', 0)); await p.waitForTimeout(900); await touch('touchEnd'); await p.waitForTimeout(600); }
  log(`${way}: let go with a finger`, { stop_on: await latched(p) });
  const zone = await middle('joystick-zone', 1), pushed = { ...zone, y: zone.y - 46 }, a = await truth(p);
  await touch('touchStart', zone); await touch('touchMove', pushed); await p.waitForTimeout(2200);
  await p.screenshot({ path: join(OUT, `phone_${side ? 'landscape' : 'portrait'}.png`) });
  log(`${way}: pushed the stick for 2.2 s`, { drove_m: apart(a, await truth(p)) });
  const stop = await middle('hud-stop', 2);
  await stops(p, `${way}: STOP with a second finger, the stick still pushed`, () => touch('touchStart', pushed, stop));
  await touch('touchEnd');
  await p.context().close();
}

async function byHandAndNav2(b) {
  const p = await open(b, { viewport: { width: 1120, height: 700 }, deviceScaleFactor: 2 });
  await letGo(p);
  const a = await truth(p); await p.keyboard.down('KeyW'); await p.waitForTimeout(2000); await p.keyboard.up('KeyW'); await p.waitForTimeout(500);
  log('held W for 2 s', { drove_m: apart(a, await truth(p)) });
  for (const [x, y] of [[16, 13.4], [15.8, 17.6]]) { await send(p, x, y); await arrives(p); }
  // down the aisle, with nothing on the picture but Drive itself
  await p.waitForTimeout(3500);
  await send(p, 22.5, 17.35, 0.05);
  await p.locator('.dr-note button', { hasText: 'Close' }).click({ timeout: 4000 }).catch(() => {});
  await p.mouse.move(560, 8); await p.waitForTimeout(2200);
  const bare = await p.addStyleTag({ content: '.dr-hud, .dr-stop-layer { visibility: hidden !important; }' });   // the world alone: nothing in the picture looks as if it could be pressed
  for (const i of [1, 2, 3, 4]) { await p.waitForTimeout(2000); await p.screenshot({ path: join(OUT, `aisle_${i}.png`) }); }   // guide_pictures.py says which one the page shows
  await bare.evaluate((e) => e.remove());
  log('pictures', { files: 'aisle_1.png to aisle_4.png, 2 s apart', says: await message(p) });
  await arrives(p);
  await send(p, 19.4, 17.3); await stops(p, 'STOP with the space bar while Nav2 drives', () => p.keyboard.press('Space'));
  // V10: and with W in the same moment. The gateway's word that STOP is on comes up to 0.2 s later, and choosing a mode, which is how a hand takes over from Nav2, releases it there
  await letGo(p); await send(p, 16, 17.3); await stops(p, 'STOP with the space bar while Nav2 drives, and W held from the same moment', async () => { await p.keyboard.down('Space'); await p.keyboard.down('KeyW'); });
  await p.keyboard.up('KeyW'); await p.keyboard.up('Space');
  await letGo(p);
  await send(p, 16, 17.3);
  await moving(p); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  await stops(p, 'STOP while Nav2 drives and Pause is open', () => p.getByTestId('hud-stop').click());
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await letGo(p);
  await send(p, 22.5, 17.35); await moving(p); await p.keyboard.down('KeyS'); await p.waitForTimeout(900); await p.keyboard.up('KeyS'); await p.waitForTimeout(700);
  const taken = await truth(p); await p.waitForTimeout(1500);
  log('took over by hand from Nav2', { then_moved_m: apart(taken, await truth(p)), says: await p.getByTestId('r5-compare-live').textContent().catch(() => null) });
  await p.screenshot({ path: join(OUT, 'taken_over.png') });
  await send(p, 22.5, 17.35); await arrives(p);
  await openConnection(p); await p.getByTestId('v7-spawn-cart').click();
  await until(p, async () => /is in Gazebo|not created/.test(await p.getByTestId('v7-spawn-words').textContent().catch(() => '')), 45000);
  log('a cart in Gazebo', { says: await p.getByTestId('v7-spawn-words').textContent() });
  await p.getByTestId('r5-live-disconnect').click();
  log('disconnected', { model: await waitForLabel(p, 'MODEL', 5000), says: await p.getByTestId('r5-live-status').textContent().catch(() => null) });
}

function finish(code) { writeFileSync(join(OUT, `live_${PART}.json`), JSON.stringify(rec, null, 1) + '\n'); process.exit(code); }
const b = await chromium.launch(launchOptions());
try {
  if (PART === 'upright' || PART === 'side') await byFinger(b, PART === 'side');
  else if (PART === 'drive') await byHandAndNav2(b);
  else { const p = await open(b, { viewport: { width: 1120, height: 700 }, deviceScaleFactor: 2 }); await p.mouse.move(560, 8); await p.waitForTimeout(400); await p.screenshot({ path: join(OUT, 'drive.png') }); }
} catch (e) { log('failed', { text: String(e.message ?? e).slice(0, 400) }); await b.close(); finish(1); }
await b.close();
finish(0);
