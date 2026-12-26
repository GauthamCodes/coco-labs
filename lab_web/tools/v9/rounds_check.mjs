// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the older games, as challenges in the two worlds. Each of them is opened by its own address and started, on a phone
 * held upright and lying down and on a desktop. The line at the top must say what to do, nothing on the screen may cover
 * anything else or be cut off, and End must lead back to driving freely.
 *
 * Without --quick COCO also plays them: a round is driven by its own button (Go there, Grab, Drop) until it is over, and
 * what was delivered must be what was asked for; the race and the two that hide something are finished by moving COCO
 * with the model's own kidnap input, so their endings are seen, not how hard they are.
 *
 *   node tools/v9/rounds_check.mjs SITE OUT.json [--quick] [--only rod-red,race] [--sizes portrait] [--shots DIR] [--jobs 3] [--say]
 *
 * G1_GPU as in gpu.mjs; software by default, as in CI.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { hudGeometry } from './hud.mjs';
import { begin } from '../v10/begin.mjs';

const args = process.argv.slice(2);
const flag = (name) => { const i = args.indexOf(`--${name}`); return i >= 0 && !!args.splice(i, 1); };
const opt = (name, d) => { const i = args.indexOf(`--${name}`); return i < 0 ? d : args.splice(i, 2)[1]; };
const quick = flag('quick'), say = flag('say'), only = opt('only', '')?.split(',').filter(Boolean), sizes = opt('sizes', 'portrait,landscape,desktop').split(','), shots = opt('shots', null), jobs = Number(opt('jobs', 3));
const [site, out] = args;
if (shots) mkdirSync(shots, { recursive: true });

const ROUND = { note: 'round', button: 'auto' }, HERE = { note: 'v6-activity', button: 'set' };
const TRIPS = {
  'rod-red': { ...ROUND, q: 'game=fetch_colour&colour=red', says: /^Fetch the red rod for the Dispatch dock\. Starts when you move\./, runs: / 1:\d\d left/, brings: ['rod_red'] },
  'rod-green': { ...ROUND, q: 'game=fetch_colour&colour=green', says: /^Fetch the green rod for the Dispatch dock\. Starts/, runs: / left/, brings: ['rod_green'] },
  'rod-blue': { ...ROUND, q: 'game=fetch_colour&colour=blue', says: /^Fetch the blue rod for the Dispatch dock\. Starts/, runs: / left/, brings: ['rod_blue'] },
  'rod-yellow': { ...ROUND, q: 'game=fetch_colour&colour=yellow', says: /^Fetch the yellow rod for the Dispatch dock\. Starts/, runs: / left/, brings: ['rod_yellow'] },
  deliver: { ...ROUND, q: 'game=fetch_rush&seed=1', says: /^Fetch the [a-z ]+ for (?:Dock \d|the [A-Z][a-z]+ dock)\. Starts when you move\./, runs: / 0 of 2 delivered, 5:\d\d left/, brings: 2 },
  nav2: { ...ROUND, q: 'game=fetch_rush&seed=1&race=nav2', says: /The see-through COCO is recorded/, brings: 2 },
  forklifts: { ...ROUND, q: 'game=rush_hour', says: /^Fetch the [a-z ]+ for (?:Dock \d|the [A-Z][a-z]+ dock)\. Starts when you move\./, runs: / 0:\d\d/, button: null, brings: 1 },
  find: { ...HERE, q: 'game=free&world=proving&activity=find', says: /^Find the marker Not seen yet\. COCO knows \d+ % of the floor\./, ends: /^Found in / },
  lost: { ...HERE, q: 'game=free&world=proving&activity=lost', says: /^Where is COCO\? /, button: 'point', ends: /^You were [\d.]+ c?m off, / },
  race: { ...HERE, q: 'game=free&world=proving&activity=race', says: /^Race COCO’s planner The clock starts when you move/, button: null, ends: /^[\d.]+ s\. COCO’s planner needs [\d.]+, so / },
};
const SIZE = { desktop: { viewport: { width: 1440, height: 900 } }, landscape: nothingPhone1(true), portrait: nothingPhone1(false) };

const rows = [], began = Date.now(), browser = await chromium.launch(launchOptions());
async function check(name, size, play) {
  const want = TRIPS[name], row = { name, size, ok: false, faults: [] }, ctx = await browser.newContext({ ...SIZE[size], serviceWorkers: 'block' }), p = await ctx.newPage();
  const fault = (what) => row.faults.push(what), line = async (id) => (await p.getByTestId(id).innerText().catch(() => '')).replace(/\s+/g, ' ').replace(/ End$/, '');
  const shot = (at) => (shots ? p.screenshot({ path: join(shots, `${name}-${at}-${size}.png`) }) : null);
  p.on('pageerror', (e) => fault(`page error: ${e}`)); p.on('console', (m) => { if (m.type() === 'error') fault(`console: ${m.text()}`); });
  const layout = async (at) => { const g = await hudGeometry(p); if (g.clashes.length || g.cut.length) fault(`${at}: ${[...g.clashes, ...g.cut.map((c) => `${c} is cut off`)].join(', ')}`); };
  try {
    await p.goto(`${site}?view=play&${want.q}${play ? '' : '&tier=low'}`);
    await begin(p);
    await p.getByTestId(want.note).waitFor({ timeout: 60000 });
    await p.waitForFunction(() => (window.__cocoGame?.tick?.tick ?? 0) > 8 || window.__cocoGame?.session?.waits, null, { timeout: 60000 });
    await p.locator('.dr-says p').waitFor({ state: 'detached', timeout: 15000 }).catch(() => {});   // (a message stands in the line's place on a phone's low screen)
    row.says = await line(want.note);
    if (!want.says.test(row.says)) fault(`the line says "${row.says}"`);
    if (want.button) { const kind = await p.getByTestId('hud-primary').getAttribute('data-kind', { timeout: 5000 }).catch(() => null); if (kind !== want.button) fault(`the button is "${kind}"`); }
    await layout('driving'); await shot('driving');
    if (want.runs) {   // V10: its clock begins with the driver
      await p.keyboard.down('KeyW'); await p.waitForFunction(() => !window.__cocoGame.session.waits && window.__cocoGame.tick.tick > 8, null, { timeout: 20000 }); await p.keyboard.up('KeyW');
      const line = await p.waitForFunction(([id, source]) => { const said = (document.querySelector(`[data-testid=${id}]`)?.textContent ?? '').replace(/\s+/g, ' '); return new RegExp(source).test(said) && said; }, [want.note, want.runs.source], { timeout: 20000 }).then((h) => h.jsonValue(), () => null);
      if (!line) fault(`its clock says "${await p.getByTestId('round').textContent()}"`);
    }
    if (!play) {
      await p.getByTestId(want.note).getByRole('button', { name: /^End the/ }).click();
      await p.waitForFunction(() => new URLSearchParams(location.search).get('game') === 'free' && !document.querySelector('[data-testid=round], [data-testid=v6-activity]') && (window.__cocoGame?.tick?.tick ?? 0) > 3, null, { timeout: 120000 }).catch(() => fault('End does not lead back to driving freely'));
    } else {
      const button = p.getByTestId('hud-primary');
      if (want.note === 'round') {
        // as a person would: press the button whenever it offers something new to do
        const delivered = [], t0 = Date.now(); let held = null;
        while (!(await p.getByTestId('round-over').count()) && Date.now() - t0 < 420000) {
          const [kind, off, carried] = await p.evaluate(() => { const b = document.querySelector('[data-testid=hud-primary]'); return [b?.dataset.kind, b?.getAttribute('aria-disabled') === 'true', window.__cocoGame?.tick?.game?.assist?.carried ?? null]; });
          if (held && !carried) delivered.push(held);
          held = carried;
          if (['auto', 'grab', 'drop'].includes(kind) && !off) { await button.click({ timeout: 2000 }).catch(() => {}); await p.waitForTimeout(400); }
          await p.waitForTimeout(150);
        }
        if (held) delivered.push(held);
        row.brought = delivered; row.took_s = Math.round((Date.now() - t0) / 1000);
        if (Array.isArray(want.brings) ? String(delivered) !== String(want.brings) : new Set(delivered).size < want.brings) fault(`it brought ${delivered.join(', ') || 'nothing'}`);
        row.end = await line('round-over');
        if (!/^(Delivered|All two delivered) in \d+ seconds\./.test(row.end)) fault(`the end says "${row.end}"`);
      } else {
        const put = (x, y) => p.evaluate(([x, y]) => window.__cocoGame.session.send([{ kind: 'kidnap', x, y, theta: 0, has_theta: true }]), [x, y]);
        const at = await p.evaluate(() => { const s = window.__cocoGame.activity.setup; return s.marker ?? s.goal ?? null; });
        if (name === 'lost') { await button.click(); const plan = p.getByTestId('tactical-map').locator('canvas'); await plan.waitFor(); await layout('the map'); const box = await plan.boundingBox(); await plan.click({ position: { x: box.width * 0.6, y: box.height * 0.45 } }); }
        else if (name === 'race') { await p.keyboard.down('KeyW'); await p.waitForTimeout(400); await p.keyboard.up('KeyW'); await p.waitForTimeout(1500); await shot('together'); await put(...at); }
        else { await put(at[0] - 1, at[1]); await p.waitForTimeout(1200); await shot('seen'); await put(...at); }
        await p.locator('[data-testid=v6-activity][data-done=true]').waitFor({ timeout: 30000 });
        row.end = await line('v6-activity');
        if (!want.ends.test(row.end)) fault(`the end says "${row.end}"`);
      }
      await p.waitForTimeout(400); await layout('at the end'); await shot('end');
    }
  } catch (e) { fault(String(e).split('\n')[0]); await shot('failed'); }
  row.ok = !row.faults.length; rows.push(row);
  if (say || !row.ok) console.log(`${row.ok ? 'ok  ' : 'FAIL'} ${name} ${size}${row.took_s ? ` ${row.took_s} s` : ''} ${row.ok ? row.end ?? row.says : row.faults.join(' | ')}`);
  await ctx.close();
}
// each at every size while it is running; playing them to the end once is enough, on a desktop
const names = Object.keys(TRIPS).filter((n) => !only.length || only.includes(n)), todo = quick ? names.filter((n) => only.length || !/^rod-(green|blue|yellow)$/.test(n)).flatMap((n) => sizes.map((s) => [n, s, false])) : names.map((n) => [n, sizes.includes('desktop') ? 'desktop' : sizes[0], true]);
await Promise.all(Array.from({ length: jobs }, async () => { while (todo.length) await check(...todo.shift()); }));
await browser.close();
const passed = rows.length > 0 && rows.every((r) => r.ok);
writeFileSync(out, JSON.stringify({ site, quick, took_s: Math.round((Date.now() - began) / 1000), passed, rows }, null, 1) + '\n');
console.log(JSON.stringify({ passed, checked: rows.length, failed: rows.filter((r) => !r.ok).map((r) => `${r.name} ${r.size}`), took_s: Math.round((Date.now() - began) / 1000) }));
process.exit(passed ? 0 : 1);
