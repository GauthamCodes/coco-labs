// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/*
 * V3 (re-audit fixes): check each fixed R-P0/R-P1 in a browser, on a site build.
 *   node tools/v3/reaudit_probe.mjs SITE OUT_DIR
 * Writes OUT_DIR/reaudit_probe.json and screenshots; exits 1 if any check fails. Emulated phone sizes are emulation.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ headless: true, args: ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const rec = { site, checks: {} };
const check = (name, ok, detail) => { rec.checks[name] = { ok: !!ok, detail }; };
const overlap = (a, c) => a && c && a.x < c.x + c.width && c.x < a.x + a.width && a.y < c.y + c.height && c.y < a.y + a.height;
const startPlay = async (p, portrait = false) => {
  await p.goto(`${site}?view=play&game=free&world=depot`);
  await p.waitForSelector('[data-testid="g1-play"]:not([disabled])', { timeout: 240000 });
  // in portrait, "Play in portrait" is the visitor's choice and starts the round itself
  if (portrait) await p.getByTestId('g1-rotate-portrait').click({ timeout: 30000 });
  else await p.getByTestId('g1-play').click();
};
try {
  // R-P0-1 + R-P1-3: portrait, chosen by the visitor
  {
    const ctx = await b.newContext(nothingPhone1(false));
    const p = await ctx.newPage();
    await startPlay(p, true);
    await p.waitForTimeout(2500);
    const stop = await p.getByTestId('hud-stop').boundingBox();
    check('R-P0-1 portrait STOP visible', stop && stop.width >= 40 && stop.height >= 40, stop);
    const box = async (sel) => p.locator(sel).first().boundingBox().catch(() => null);
    const gauge = await box('.g1-gauge'), auto = await box('.g1-auto'), cam = await box('.g1-cam'), pill = await box('.g1-pill'), top = await box('.g1-top-right');
    const tele = await box('[data-testid=g2-telemetry]');
    check('R-P1-3 gauge clear of AUTO and CAM', !overlap(gauge, auto) && !overlap(gauge, cam), { gauge, auto, cam });
    check('R-P1-3 title clear of the corner buttons', !overlap(pill, top), { pill, top });
    const tut = await box('.g1-tut-card');
    check('R-P1-3 tutorial card clear of the title', !overlap(tut, pill), { tut, pill });
    check('R-P1-3 telemetry inside the screen', !tele || (tele.x >= 0 && tele.x + tele.width <= 412.5), tele);
    check('R-P1-3 STOP clear of GRAB, AUTO, CAM', !overlap(stop, await box('[data-testid=hud-primary]')) && !overlap(stop, auto) && !overlap(stop, cam), stop);
    await p.screenshot({ path: join(out, 'portrait_play.png') });
    await ctx.close();
  }
  // R-P1-4: the tutorial at the top; a click on the floor below it sets a goal while it is up
  {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    const p = await ctx.newPage();
    await startPlay(p);
    await p.getByTestId('g1-tutorial').waitFor({ timeout: 20000 });
    const card = await p.locator('.g1-tut-card').boundingBox();
    check('R-P1-4 card in the top third', card && card.y + card.height < 800 * 0.45, card);
    await p.mouse.click(640, 560);
    await p.waitForTimeout(800);
    const goal = await p.evaluate(() => !!document.querySelector('[data-testid=hud-go], .g1-go, [data-testid=g1-go]') || /GO/.test(document.body.innerText));
    check('R-P1-4 a floor click under the card reaches the game (goal UI)', goal, null);
    const n = await p.getByTestId('g1-tut-next').count();
    check('R-P1-4 NEXT button', n === 1, n);
    await p.screenshot({ path: join(out, 'tutorial_desktop.png') });
    await ctx.close();
  }
  // R-P0-2: the Live Stack page's badge
  {
    const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await p.goto(`${site}?view=live&setup=docker`);
    const badge = await p.getByTestId('evidence-badge').first().textContent({ timeout: 60000 });
    check('R-P0-2 Live page badge LIVE (local)', /^LIVE/.test(badge ?? ''), badge);
    await p.screenshot({ path: join(out, 'live_page.png') });
    // R-P1-1
    await p.goto(`${site}?view=nonexistent`);
    await p.waitForTimeout(2500);
    check('R-P1-1 unknown bare view opens home', !p.url().includes('/v1/') && (await p.getByTestId('title').count()) === 1, p.url());
    // R-P1-5
    await p.goto(site);
    await p.getByTestId('title').waitFor({ timeout: 60000 });
    await p.getByRole('button', { name: 'What is real here' }).click();
    const note = await p.locator('[role=note]').first().innerText();
    check('R-P1-5 What is real here lists LIVE, STACK is a simulation', /\bLIVE\b/.test(note) && /a simulation/.test(note) && !/real ROS 2 stack/.test(note), note.slice(0, 400));
    // R-P0-3 / R-P0-4
    await p.goto(`${site}?view=learn&lesson=astar-vs-dijkstra&step=ros2`);
    await p.waitForTimeout(4000);
    const t1 = await p.locator('body').innerText();
    check('R-P0-3 no "within 1e-15"', !/within\s+1e-15/.test(t1) && /1\.08e-15/.test(t1), null);
    await p.goto(`${site}?view=learn&lesson=write-the-heuristic&step=ros2`);
    await p.waitForTimeout(4000);
    const t2 = await p.locator('body').innerText();
    check('R-P0-4 the 42/60 caveat is stated', /42 of 60/.test(t2) && /convention, not a better planner/.test(t2), null);
    // R-P1-2 (words): the Connect sheet
    await startPlay(p);
    await p.getByTestId('r5-live-button').click();
    const sheet = await p.getByTestId('r5-live-sheet').innerText();
    check('R-P1-2 Connect sheet: driver STOP, not "code or not"', !/code or not/.test(sheet) && /watcher's STOP is refused/.test(sheet), null);
  }
} catch (e) { rec.error = String(e?.message ?? e).slice(0, 400); }
await b.close();
rec.pass = !rec.error && Object.values(rec.checks).every((c) => c.ok);
writeFileSync(join(out, 'reaudit_probe.json'), JSON.stringify(rec, null, 1));
for (const [k, v] of Object.entries(rec.checks)) console.log(v.ok ? 'ok  ' : 'FAIL', k);
console.log(JSON.stringify({ pass: rec.pass, error: rec.error ?? null }));
process.exit(rec.pass ? 0 : 1);
