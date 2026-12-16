// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V8.3: the waiting screen in a real browser, with a stand-in Codespace (Playwright routes the two
 * wss://<name>-876x.app.github.dev sockets; no Codespace and no network are used).
 *
 *   node tools/v8/wait_check.mjs BASE_URL OUT.json [--browser chromium|firefox] [--shots DIR]
 *
 * Tab A opens Play as the guide's "Open a Codespace" leaves it (?live=codespace-wait): the card says GitHub is
 * creating the Codespace and the browser model plays, labelled MODEL. Tab B opens the link a Codespace's
 * terminal prints; it hands the Codespace to tab A (BroadcastChannel) and says so. The stand-in gateway is
 * first down (connection closed), then says {"type":"starting","stage":"gazebo"}, then "nav2", then welcome.
 * Checks: the handoff; stages in order; MODEL stays labelled and keeps moving while waiting; the probe sends
 * only hello (no code, no command); LIVE's own sockets (the bridge, the control socket) open only after welcome.
 * Evidence class: MODEL page behaviour with a stand-in server (not a Codespace).
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { chromium, firefox } from 'playwright';

const [base, out, ...rest] = process.argv.slice(2);
const arg = (k, d = null) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d; };
const engine = arg('--browser', 'chromium') === 'firefox' ? firefox : chromium;
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });
const NAME = 'fuzzy-space-train-x7g9q4w5';
const CODE = 'AB12CD34';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rec = { schema: 'coco_lab.v8_wait_check', base, browser: arg('--browser', 'chromium'), probes: [], probe_frames: [],
  bridge_opened_ms: null, claim_ms: null, welcome_ms: null, stages_a: [], checks: {}, errors: [] };

const browser = await engine.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const t0 = Date.now();
let phase = 'down';                        // the stand-in Codespace's state, moved on by this script
await ctx.routeWebSocket(/app\.github\.dev/, (ws) => {
  const url = ws.url();
  if (url.includes('-8765.')) { rec.bridge_opened_ms ??= Date.now() - t0; ws.onMessage(() => undefined); return; }   // stays open, silent
  rec.probes.push({ at_ms: Date.now() - t0, phase });
  if (phase === 'down') { ws.close({ code: 1006 }); return; }
  ws.onMessage((m) => {
    let f = {}; try { f = JSON.parse(String(m)); } catch { /* not JSON */ }
    if (f.type === 'claim') { rec.claim_ms ??= Date.now() - t0; rec.claim_has_code = String(m).includes(CODE); }
    rec.probe_frames.push({ phase, type: f.type, has_code: String(m).includes(CODE) });
    if (f.type !== 'hello') return;
    if (phase === 'ready') {
      rec.welcome_ms ??= Date.now() - t0;
      ws.send(JSON.stringify({ type: 'welcome', protocol: 'coco.v1', commands: ['drive', 'stop', 'set_mode', 'nav_goal'], limits: {} }));
    } else {
      ws.send(JSON.stringify({ type: 'starting', protocol: 'coco.v1', stage: phase, stages: [], elapsed_s: 1 }));
      ws.close({ code: 1013, reason: 'COCO is starting' });
    }
  });
});

const stageOf = (page) => page.evaluate(() => {
  const now = document.querySelector('[data-testid="v8-wait"] [data-state="now"]');
  return now ? now.getAttribute('data-testid').replace('v8-stage-', '') : null;
});
const chip = (page) => page.evaluate(() => document.querySelector('[data-testid="r5-evidence-chip"]')?.textContent?.trim() ?? null);
const speed = (page) => page.evaluate(() => parseFloat(document.querySelector('.v.num')?.textContent ?? 'NaN'));

try {
  const A = await ctx.newPage();
  await A.goto(`${base}?view=play&game=free&world=depot&live=codespace-wait`);
  await A.waitForSelector('[data-testid="v8-wait-title"]', { timeout: 60000 });
  rec.checks.title_screen_says_waiting = true;
  await A.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 300000 });
  await A.click('[data-testid="g1-play"]');
  await A.waitForSelector('[data-testid="v8-wait"]', { timeout: 30000 });
  await sleep(1500);
  rec.stages_a.push({ at_ms: Date.now() - t0, stage: await stageOf(A) });
  rec.checks.creating_first = (await stageOf(A)) === 'creating';
  rec.checks.model_labelled_while_waiting = (await chip(A))?.includes('MODEL') ?? false;
  // drive the model while waiting: W for 1.5 s, and see the HUD's speed or position change
  await A.mouse.click(640, 400);             // focus the game (a floor tap only places a goal pin)
  await A.keyboard.down('w'); await sleep(1500);
  rec.model_speed_while_waiting = await speed(A);
  await A.keyboard.up('w');
  rec.checks.model_drives_while_waiting = rec.model_speed_while_waiting > 0.05;
  if (shots) await A.screenshot({ path: `${shots}/1-creating.png` });

  const B = await ctx.newPage();
  await B.goto(`${base}?view=play&game=free&world=depot&live=codespace&cs=${NAME}&csd=app.github.dev#code=${CODE}`);
  await B.waitForFunction(() => !!document.querySelector('[data-testid="v8-handed"]'), null, { timeout: 60000 })
    .then(() => { rec.checks.link_tab_hands_over = true; }, () => { rec.checks.link_tab_hands_over = false; });
  rec.link_tab_text = (await B.evaluate(() => document.body.innerText)).slice(0, 400);
  rec.checks.link_tab_address_forgets_code = !B.url().includes(CODE);
  await A.bringToFront();
  for (const [ph, wait] of [['down', 5000], ['gazebo', 7000], ['nav2', 7000], ['ready', 9000]]) {
    phase = ph;
    const until = Date.now() + wait;
    while (Date.now() < until) { const st = await stageOf(A); if (rec.stages_a.at(-1)?.stage !== st) rec.stages_a.push({ at_ms: Date.now() - t0, stage: st }); await sleep(400); }
    if (shots && ph !== 'ready') await A.screenshot({ path: `${shots}/2-${ph}.png` });
  }
  const seq = rec.stages_a.map((s) => s.stage).filter((s, i, a) => s && s !== a[i - 1]);
  rec.stage_sequence = seq;
  rec.checks.stages_in_order = JSON.stringify(seq.filter((s) => s !== null)) === JSON.stringify(['creating', 'container', 'gazebo', 'nav2', 'connected'])
    || JSON.stringify(seq) === JSON.stringify(['creating', 'container', 'gazebo', 'nav2']);
  rec.checks.probe_sends_only_hello = rec.probe_frames.filter((f) => f.phase !== 'ready').every((f) => f.type === 'hello' && !f.has_code);
  rec.checks.live_only_after_welcome = rec.welcome_ms !== null && rec.bridge_opened_ms !== null && rec.bridge_opened_ms >= rec.welcome_ms
    && (rec.claim_ms === null || rec.claim_ms >= rec.welcome_ms);
  // LIVE's own control socket (LiveSource) opens after the probe's welcome; the claim itself is the unchanged V7.2
  // path (the stand-in bridge cannot speak the Foxglove protocol, so Play leaves LIVE before claiming)
  const ready = rec.probes.filter((p) => p.phase === 'ready');
  rec.checks.live_control_socket_after_welcome = ready.length >= 2 && ready[1].at_ms >= rec.welcome_ms;
  rec.pass = Object.values(rec.checks).every(Boolean);
} catch (e) {
  rec.errors.push(String(e?.stack ?? e).slice(0, 600));
  rec.pass = false;
}
await browser.close();
writeFileSync(out, JSON.stringify(rec, null, 1) + '\n');
console.log(JSON.stringify({ pass: rec.pass, checks: rec.checks, stage_sequence: rec.stage_sequence, errors: rec.errors }, null, 1));
process.exit(rec.pass ? 0 : 1);
