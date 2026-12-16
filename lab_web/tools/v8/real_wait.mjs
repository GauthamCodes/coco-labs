// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V8.3 against a REAL GitHub Codespace: the waiting screen as a visitor sees it, timed.
 *
 *   node tools/v8/real_wait.mjs BASE_URL OUT.json LINK_FILE [--browser chromium|firefox] [--shots DIR] [--minutes 20]
 *
 * Tab A opens Play's waiting screen (?live=codespace-wait) and presses PLAY, as the guide's button does, BEFORE the
 * Codespace exists, and records every stage the card shows (creating -> container -> gazebo -> nav2 -> connected)
 * with its UTC time, and when the evidence chip says LIVE. When LINK_FILE appears (the link `coco-codespace`
 * printed in the Codespace's terminal, written there by the person running the test), tab B opens it, as a visitor
 * clicking the terminal's link does, and must hand the link over to tab A. The control code is never written to
 * OUT, the console or a screenshot name. Evidence class: LIVE.
 */
import { chromium, firefox } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const [base, out, linkFile, ...rest] = process.argv.slice(2);
const arg = (k, d = null) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : d; };
if (!base || !out || !linkFile) { console.error('usage: real_wait.mjs BASE_URL OUT.json LINK_FILE [--browser B] [--shots DIR]'); process.exit(2); }
const engine = arg('--browser', 'chromium') === 'firefox' ? firefox : chromium;
const shots = arg('--shots');
const minutes = Number(arg('--minutes', '20'));
if (shots) mkdirSync(shots, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const utc = () => new Date().toISOString();
const rec = { schema: 'coco_lab.v8_real_wait', base, browser: arg('--browser', 'chromium'), started_utc: utc(),
  stages: [], link_opened_utc: null, handed_over: null, live_utc: null, chip_texts: [], sockets: [], checks: {}, errors: [] };

const browser = await engine.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
const stageOf = (page) => page.evaluate(() => {
  const now = document.querySelector('[data-testid="v8-wait"] [data-state="now"]');
  return now ? now.getAttribute('data-testid').replace('v8-stage-', '') : null;
});
const chip = (page) => page.evaluate(() => document.querySelector('[data-testid="r5-evidence-chip"]')?.textContent?.trim() ?? null);
const redact = (u) => u.replace(/#.*$/, '#…').replace(/code=[^&]*/g, 'code=…');

try {
  const A = await ctx.newPage();
  A.on('websocket', (ws) => rec.sockets.push({ at_utc: utc(), url: redact(ws.url()).replace(/\/\/[a-z0-9-]+-(876[56])\.app\.github\.dev/, '//<codespace>-$1.app.github.dev') }));
  await A.goto(`${base}?view=play&game=free&world=depot&live=codespace-wait`);
  await A.waitForSelector('[data-testid="v8-wait-title"]', { timeout: 60000 });
  await A.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 300000 });
  await A.click('[data-testid="g1-play"]');
  await A.waitForSelector('[data-testid="v8-wait"]', { timeout: 30000 });
  rec.play_pressed_utc = utc();
  const until = Date.now() + minutes * 60000;
  let B = null; let shot = 0;
  while (Date.now() < until) {
    const st = await stageOf(A).catch(() => null);
    const c = await chip(A).catch(() => null);
    if (rec.stages.at(-1)?.stage !== st) {
      rec.stages.push({ at_utc: utc(), stage: st });
      if (shots && st) await A.screenshot({ path: `${shots}/${++shot}-${st}.jpg`, type: 'jpeg', quality: 80 });
    }
    if (rec.chip_texts.at(-1)?.text !== c) rec.chip_texts.push({ at_utc: utc(), text: c });
    if (c?.includes('LIVE')) {
      rec.live_utc = utc();
      if (shots) { await sleep(3000); await A.screenshot({ path: `${shots}/${++shot}-live.jpg`, type: 'jpeg', quality: 80 }); }
      break;
    }
    if (!B && existsSync(linkFile)) {
      const link = readFileSync(linkFile, 'utf-8').trim();
      B = await ctx.newPage();
      rec.link_opened_utc = utc();
      await B.goto(link);
      rec.handed_over = await B.waitForFunction(() => !!document.querySelector('[data-testid="v8-handed"]'), null, { timeout: 60000 })
        .then(() => true, () => false);
      rec.link_tab_forgets_code = !B.url().includes('code=');
      await A.bringToFront();
    }
    await sleep(500);
  }
  const seq = rec.stages.map((s) => s.stage).filter((s, i, a) => s && s !== a[i - 1]);
  rec.stage_sequence = seq;
  rec.checks.stages_never_go_back = seq.every((s, i) => i === 0
    || ['creating', 'container', 'gazebo', 'nav2', 'connected'].indexOf(s) > ['creating', 'container', 'gazebo', 'nav2', 'connected'].indexOf(seq[i - 1]));
  rec.checks.model_until_live = rec.chip_texts.filter((c) => c.text && !c.text.includes('LIVE')).every((c) => c.text.includes('MODEL'));
  rec.checks.handed_over = rec.handed_over === true;
  rec.checks.link_tab_forgets_code = rec.link_tab_forgets_code === true;
  rec.checks.live = rec.live_utc !== null;
  rec.checks.wss_only = rec.sockets.filter((s) => s.url.includes('app.github.dev')).every((s) => s.url.startsWith('wss://'));
  rec.pass = Object.values(rec.checks).every(Boolean);
} catch (e) {
  rec.errors.push(String(e?.stack ?? e).slice(0, 600).replace(/code=[^&\s]*/g, 'code=…'));
  rec.pass = false;
}
await browser.close();
writeFileSync(out, JSON.stringify(rec, null, 1) + '\n');
console.log(JSON.stringify({ pass: rec.pass, checks: rec.checks, stage_sequence: rec.stage_sequence, live_utc: rec.live_utc, errors: rec.errors }, null, 1));
process.exit(rec.pass ? 0 : 1);
