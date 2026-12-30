// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: what the rest of the site says is so, in a real browser and through the pages' own controls: driving, the world editor, the leaderboard and its sets, the
 * games, "Set up an experiment", Compare and the recordings. Each was wrong until v8.0.1 (docs/v8.0.1/STUDENTS.md, "The rest of the site"); right_check.mjs does the same for "Test your own method" and Build.
 *
 *   node tools/v801/rest_check.mjs SITE OUT.json [--only drive,editor,boards,games,experiments,inside,tools,finger]     (G1_GPU: g1/gpu.mjs)
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';
import { begin } from '../v10/begin.mjs';

const [site, out, ...rest] = process.argv.slice(2), only = rest.includes('--only') ? rest[rest.indexOf('--only') + 1].split(',') : null;
const options = launchOptions(); options.args.push('--autoplay-policy=no-user-gesture-required');
const b = await chromium.launch(options), found = [], errors = [], t0 = Date.now();
const check = (what, ok, saw) => { found.push({ what, ok: !!ok, saw, s: Number(((Date.now() - t0) / 1000).toFixed(1)) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(saw)}`}`); };
const page = async (path, init) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
  p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(`${path}: ${e}`)); if (init) await p.addInitScript(init);
  await p.goto(site + path); return p;
};

/** Driving: the world's pace while the stick moves, a click on the raised floor, the motor in Pause, the ramps of the Proving Ground. */
async function drive() {
  // what the motor's hum was told last, and when
  const p = await page('?view=play&game=free&world=depot', () => {
    const set = AudioParam.prototype.setTargetAtTime, gain = AudioContext.prototype.createGain; window.gains = [];
    AudioContext.prototype.createGain = function (...a) { const g = gain.apply(this, a); window.gains.push(g.gain); return g; };
    AudioParam.prototype.setTargetAtTime = function (v, ...a) { this.told = v; return set.call(this, v, ...a); };
    try { localStorage.setItem('coco.prefs.v1.sound', 'true'); } catch { /* the setting is pressed below */ }
  });
  await begin(p);
  const put = async (x, y, theta) => { await p.evaluate((a) => window.__cocoGame.session.send([{ kind: 'kidnap', x: a[0], y: a[1], theta: a[2], has_theta: true }]), [x, y, theta]); await p.waitForTimeout(1500); };
  const says = () => p.getByTestId('play-message').innerText().catch(() => '');
  // the camera stands behind COCO on the raised floor: click the pixel of a place up there, and one of the floor far below it
  await put(38, 28, 0);
  const click = async (x, y, z) => {
    const where = () => p.evaluate(([x, y, z]) => { const r = window.__cocoGame.renderer, c = r.cam.camera; c.updateMatrixWorld(); const v = c.position.clone().set(x, y, z).project(c), q = r.canvas.getBoundingClientRect(); return [q.left + (v.x + 1) / 2 * q.width, q.top + (1 - v.y) / 2 * q.height]; }, [x, y, z]);
    // (a computer that draws slowly still has the camera on its way there: aim when the place has been in the window, and in one spot, for two seconds)
    let at = await where(), since = Date.now();
    for (const end = Date.now() + 60000; Date.now() < end && (Date.now() - since < 2000 || !(at[0] > 0 && at[0] < 1440 && at[1] > 0 && at[1] < 900));) { await p.waitForTimeout(200); const now = await where(); if (Math.hypot(now[0] - at[0], now[1] - at[1]) >= .5) since = Date.now(); at = now; }
    await p.mouse.click(at[0], at[1]); await p.waitForTimeout(400); return p.evaluate(() => window.__cocoGame.renderer.goalAt);
  };
  const up = await click(40.7, 28.1, .649839);
  check('a click on the raised floor sets the goal where one clicked', up && Math.hypot(up[0] - 40.7, up[1] - 28.1) < .15, up);
  // the stick, moved all the time: the model takes ten steps a second, no more
  await put(23, 6, 0);
  const pace = async (moving) => {
    const from = await p.evaluate(() => [performance.now(), window.__cocoGame.tick.tick]);
    for (let k = 0; Date.now() < 1e15; k++) { const now = await p.evaluate(() => performance.now()); if (now - from[0] > 1800) break; if (moving) await p.mouse.move(220 + 40 * Math.sin(k / 3), 640 + 40 * Math.cos(k / 2)); else await p.waitForTimeout(60); }
    return p.evaluate(([t, n]) => (window.__cocoGame.tick.tick - n) / ((performance.now() - t) / 1000), from);
  };
  // (in turns, and the middle of five: how fast a slow computer is changes by half from one stretch to the next)
  const turns = []; for (let k = 0; k < 5; k++) { const rest = await pace(false); await p.mouse.move(220, 640); await p.mouse.down(); turns.push([rest, await pace(true)]); await p.mouse.up(); }
  const [still, busy] = [0, 1].map((k) => turns.map((t) => t[k]).sort((a, b) => a - b)[2]);
  // never more than ten steps a second, and where the computer can hold that pace, the same with the stick as without. One that cannot (GitHub's, without a graphics chip)
  // makes a step or two for each picture and shows the world in slow motion: how fast then depends on the picture, not on the stick. What the session itself does on such a
  // computer is held with a clock of its own in test/g1_session_pacing.test.ts
  const holds = still >= 9;
  check('the world keeps its pace while the stick moves', still < 10.8 && busy < 11.2 && (!holds || Math.abs(busy - still) <= 1), { steps_a_second: { still, busy } });
  console.log(`     steps a second: ${still.toFixed(1)} with the stick still, ${busy.toFixed(1)} while it moves`);
  // the motor
  if (!(await p.evaluate(() => window.gains.length))) { await p.keyboard.press('Escape'); await p.getByTestId('dr-settings').click(); await p.getByRole('switch', { name: /sound/i }).or(p.getByLabel(/sound/i)).first().click(); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); }
  await put(23, 6, 0); await p.keyboard.down('KeyW'); await p.waitForTimeout(1500);
  const hum = () => p.evaluate(() => Math.max(0, ...window.gains.map((g) => g.told ?? 0)));
  const loud = await hum(); await p.keyboard.press('Escape'); await p.keyboard.up('KeyW'); await p.waitForTimeout(500);
  check('the motor is silent in Pause', loud > .02 && (await hum()) === 0, [loud, await hum()]);
  await p.context().close();

  const q = await page('?view=play&game=free&world=proving'); await begin(q);
  await q.evaluate(() => window.__cocoGame.session.send([{ kind: 'kidnap', x: 2.4, y: 2, theta: 0, has_theta: true }])); await q.waitForTimeout(1200);
  const heard = new Set(), end = Date.now() + 25000, line = q.getByTestId('play-message');
  await q.keyboard.down('KeyW'); while (Date.now() < end && ![...heard].some((w) => /a ramp stops COCO/.test(w))) { heard.add(await line.innerText().catch(() => '')); await q.waitForTimeout(60); } await q.keyboard.up('KeyW');
  check('a ramp that stops COCO is explained', [...heard].some((w) => /In this world a ramp stops COCO like a wall/.test(w)), [[...heard], await q.evaluate(() => window.__cocoGame.tick.pose)]);
  await q.context().close();
}

/** The world editor: what is drawn is what is there, and what is said about it is so. */
async function editor() {
  const p = await page('?view=workbench&tab=editor'), plan = p.getByTestId('r5-canvas'), verdict = () => p.getByTestId('r5-check').innerText(), tool = (t) => p.getByTestId(`r5-tool-${t}`).click();
  const settled = () => p.waitForFunction(() => !/Checking/.test(document.querySelector('[data-testid=r5-check]')?.textContent ?? 'Checking'), null, { timeout: 90000 });
  await p.getByTestId('r5-check').waitFor(); await settled(); await plan.scrollIntoViewIfNeeded();
  const spot = async (x, y) => { const q = await plan.boundingBox(), { m, h } = await plan.evaluate((c) => ({ m: Number(c.dataset.metre), h: Number(/by (\d+(?:\.\d+)?) m/.exec(c.getAttribute('aria-label'))[1]) })); return [q.x + 34 + x * m, q.y + 12 + (h - y) * m]; };
  const drag = async (a, c) => { await p.mouse.move(...await spot(...a)); await p.mouse.down(); await p.mouse.move(...await spot(...c), { steps: 6 }); await p.mouse.up(); }, press = async (x, y) => p.mouse.click(...await spot(x, y)), pieces = async () => Number(/with (\d+) pieces/.exec(await plan.getAttribute('aria-label'))[1]);
  await drag([2, 4], [5, 4]);
  // how long the wall is on the plan: from its first white point to its last, along its middle
  const long = await plan.evaluate((c) => { const m = Number(c.dataset.metre), d = c.width / c.getBoundingClientRect().width, g = c.getContext('2d'), h = Number(/by (\d+(?:\.\d+)?) m/.exec(c.getAttribute('aria-label'))[1]), y = Math.round((12 + (h - 4) * m) * d), row = g.getImageData(0, y, c.width, 1).data; let a = -1, z = -1; for (let x = Math.round(38 * d); x < c.width - 20 * d; x++) if (row[4 * x] > 215 && row[4 * x + 1] > 215) { if (a < 0) a = x; z = x; } return (z - a) / d / m; });
  check('a wall of 3 m is 3 m long on the plan', Math.abs(long - 3) < .08, long);
  await tool('door'); await press(3.5, 4); const two = await pieces(); await tool('erase'); await press(3.5, 4);
  check('Remove on a door takes the door, and leaves its wall', two === 2 && (await pieces()) === 1, [two, await pieces()]);
  await tool('box'); await press(8, 5); await tool('goal'); await press(8, 5); await p.waitForTimeout(600); await settled();
  check('a goal inside a box is no goal', /Goal 1 is in something, or too close to it\. Move it\./.test(await verdict()) && await p.getByTestId('r5-play').isDisabled(), await verdict());
  await p.getByTestId('r5-goals').getByRole('button', { name: 'Remove goal 1' }).click(); await tool('goal'); await press(10, 7); await p.waitForTimeout(600); await settled();
  check('one beside it is', /COCO can get to the goal/.test(await verdict()), await verdict());
  await p.getByTestId('r5-title').fill('A long name '.repeat(9)); await p.evaluate(() => { navigator.clipboard.writeText = (t) => { window.copied = t; return Promise.resolve(); }; });
  await p.getByTestId('r5-share').click(); await p.waitForFunction(() => window.copied); const link = await p.evaluate(() => window.copied);
  const seen = async (hash) => { const q = await page(`?view=workbench&tab=editor${hash}`); await q.waitForFunction(() => !/Checking/.test(document.querySelector('[data-testid=r5-check]')?.textContent ?? 'Checking'), null, { timeout: 90000 }); const r = [await q.getByTestId('r5-canvas').getAttribute('aria-label'), await q.getByTestId('r5-how').innerText(), (await q.getByTestId('r5-title').inputValue()).length]; await q.context().close(); return r; };
  const hash = link.slice(link.indexOf('#')), whole = await seen(hash), cut = await seen(hash.slice(0, -60));
  check('a floor with a long name opens again from its link, whole', /with 2 pieces and 1 goal/.test(whole[0]) && whole[2] === 80, whole);
  check('a link that was cut short is told', /did not open\. The link is incomplete/.test(cut[1]), cut);
  await p.context().close();
}

/** The leaderboard: the order that its rule gives, and what its numbers count. */
async function boards() {
  const p = await page('?view=workbench&tab=leaderboard#board-arena-nav-50-planning'); await p.getByTestId('board-arena-nav-50-planning').waitFor();
  const rows = await p.locator('table.tl-ranking tbody tr[data-testid^=entry-]').evaluateAll((l) => l.filter((r) => /^\d+$/.test(r.cells[0].textContent)).map((r) => ({ name: r.dataset.testid.slice(6), found: Number(/^\d+/.exec(r.cells[2].textContent)[0]), path: r.cells[3].textContent, room: Number(r.cells[4].textContent), squares: Number(r.cells[5].textContent.replaceAll(',', '')) })));
  const wrong = rows.slice(1).filter((r, i) => { const a = rows[i]; return a.found === r.found && a.path === r.path && a.room === r.room && a.squares > r.squares; }), at = (n) => rows.findIndex((r) => r.name === n);
  check('among equal paths fewer squares come first: A* stands above Dijkstra', rows.length > 4 && !wrong.length && at('astar') >= 0 && at('astar') < at('dijkstra'), rows);
  await p.evaluate(() => { location.hash = 'board-depot-nav-100-planning'; }); await p.getByTestId('board-depot-nav-100-planning').waitFor();
  const theta = p.getByTestId('entry-theta_star'); await theta.getByRole('button', { name: /^More/ }).click(); const more = await p.locator('#more-theta_star').innerText();
  check('Theta* as a ROS 2 node: the routes that ROS 2 has a map of', /on 14 depot-nav-100 scenarios/.test(more) && /0\/3/.test(more) && !/57\/60/.test(more), more.slice(0, 900));
  check('and what its own file says wrong about the price of a step is put right', /What a step costs\s*It takes the mean of both squares\./.test(more) && /take the square that is entered/.test(more), more.slice(0, 900));
  check('and how it is checked is what happens', /whenever its routes, its floor, its file or the version of the model or the verifier changes/.test(more) && !/on each change/.test(more), more.slice(-600));
  await p.evaluate(() => { location.hash = 'board-depot-nav-100-control'; }); await p.getByTestId('board-depot-nav-100-control').waitFor();
  check('the time counts the drives that arrived, and the page says so', /Time and least room count only the drives that arrived/.test(await p.locator('main').innerText()), '');
  const q = await page('?view=workbench&tab=benchmarks#task-fetch-10'); const kept = async (id, words) => { await q.evaluate((h) => { location.hash = h; }, id); await q.getByTestId(`suite-${id}`).waitFor(); await q.waitForFunction(() => !/^…$/.test([...document.querySelectorAll('[data-testid=bench-v1] dt')].find((d) => d.textContent === 'Kept back')?.nextSibling.textContent ?? '…'), null, { timeout: 60000 }); const t = await q.locator('main').innerText(); return [words.test(t), t.slice(0, 1200)]; };
  const a = await kept('task-fetch-10', /Three of the six are the same round[\s\S]*Nothing: these are all there are/), c = await kept('multi-depot-30', /9 more like these\. They are not in use/), d = await kept('arena-nav-50', /The four ramps are not drawn; A\* may not use them and goes round/);
  check('the sets say what is in them, what is kept back and what is not drawn', a[0] && c[0] && d[0], [a, c, d]);
  const r = await page('?view=ros2'); await r.locator('#r2-own').waitFor(); check('Safari is told that it cannot reach the reader’s own computer', /Safari never lets a website do that/.test(await r.locator('main').innerText()), '');
  await p.context().close(); await q.context().close(); await r.context().close();
}

/** The games: the small map keeps to itself what it is asked for, and the race's clock. */
async function games() {
  const p = await page('?view=play&game=free&world=proving&activity=lost'); await begin(p); await p.waitForFunction(() => window.__cocoGame.activity?.id === 'lost'); await p.waitForTimeout(1500);
  /** points of a strong colour on the small map (the laser's, red to blue) */
  const loud = () => p.locator('.dr-gauge canvas').first().evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 90 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 120) n++; return n; });
  const hidden = await loud(); await p.getByRole('button', { name: 'End the challenge' }).click(); await p.waitForTimeout(1200); const shown = await loud();
  check('“Where is COCO?”: the small map does not show it', hidden < 5 && shown > 15, { hidden, shown });
  await p.context().close();
}

/** "Set up an experiment": a scale that never ended, the names one gives, a second setting, refusals in words, an example that works, and files that take a while. */
async function experiments() {
  const p = await page('?view=workbench&tab=experiments'), go = p.locator('.wb-runbar button[type=submit]'), alert = () => p.locator('.wb-runbar [role=alert]').innerText({ timeout: 20000 }).catch(() => '');
  const field = (name) => p.getByLabel(name, { exact: true }), finished = () => p.getByTestId('wb-digest').waitFor({ timeout: 150000 }).then(() => true, () => false);
  const rows = () => p.getByTestId('wb-summary').locator('tbody th').allInnerTexts();
  await field('How many').fill('1'); await p.getByText('More about the routes').click();
  // A* and Dijkstra add up one path in another order: the lengths of these two routes differ in their last digit, and the page hung
  const drawn = [];
  for (const seed of ['9', '2']) { await field('Random seed for the routes').fill(seed); await go.click(); drawn.push(await finished() && await p.locator('.wb-charts svg').count()); }
  check('one route whose two lengths differ by rounding is drawn', drawn.every((n) => n >= 3), drawn);
  const cost = await p.getByLabel('Compare by').selectOption({ label: 'Path cost' }).then(() => p.locator('.wb-charts svg').count()); check('and its cost too', cost >= 3, cost);
  // names
  await p.locator('.tl-method').nth(1).locator('select').first().selectOption({ label: 'A*' }); await go.click();
  const twice = await alert(); check('two methods of one name are refused in a sentence', /^Two algorithms are called 'astar': give each an id\.$/.test(twice), twice);
  for (const [i, name] of [[0, 'narrow'], [1, 'wide']]) { const m = p.locator('.tl-method').nth(i); await m.locator('summary').first().click(); await m.getByLabel('Name in the results').fill(name); await m.getByLabel(/^inflation_radius/).fill(i ? '1.2' : '0.3'); }
  await go.click(); await finished(); const names = await rows(); check('the names one gives are the names in the results', names.join() === 'narrow,wide', names);
  await field('How many').fill(''); await go.click(); const none = await alert(); check('an emptied field is named', none === '“How many” needs a number.', none); await field('How many').fill('1');
  // a setting that is varied, and a second one
  await p.getByText('Vary a setting').click(); await p.getByRole('button', { name: 'Choose a setting to vary' }).click(); await p.getByRole('button', { name: 'Vary a second one' }).click();
  const varied = await p.locator('details', { hasText: 'Vary a setting' }).locator('select').evaluateAll((all) => all.map((s) => s.value)); await go.click(); const ran = await finished();
  check('two settings to vary are two, with values they can take', ran && new Set(varied).size === 2 && !/—/.test(await p.locator('.wb-charts figure').filter({ hasText: 'for each pair of settings' }).innerText()), [varied, ran, await p.locator('.wb-runbar').innerText()]);
  for (let i = 0; i < 2; i++) await p.locator('details', { hasText: 'Vary a setting' }).getByRole('button', { name: 'Remove' }).first().click();
  await p.getByRole('radio', { name: 'My own' }).check(); const lines = p.getByLabel(/^One route on each line/); await lines.fill(await lines.getAttribute('placeholder')); await go.click();
  check('the example of a route is one of this floor', await finished(), await p.locator('.wb-runbar').innerText());
  // drives that end early, and their files
  await p.getByLabel('Methods for').selectOption({ index: 1 }); await field('How many').fill('1'); await p.getByText('Name and time limit').click(); await field('Stop a run after (steps of 0.1 s)').fill('60'); await go.click(); await finished();
  check('a drive that never arrives is not called quick without a word', /never arrives counts with the time at which it ended/.test(await p.getByTestId('wb-ended').innerText().catch(() => '')), '');
  const file = p.waitForEvent('download', { timeout: 150000 }).catch(() => null), press = p.getByRole('button', { name: 'Export with traces' }); await press.click();
  const said = await p.getByTestId('wb-saving').innerText().catch(() => ''), off = await press.isDisabled(), got = await file;
  check('files that take a while say so', /of 2 done/.test(said) && off && /_traces\.zip$/.test(got?.suggestedFilename() ?? ''), [said, off, got?.suggestedFilename()]);
  await p.context().close();
}

/** Compare, "Look inside COCO" and the recordings: a cost that is not known, a goal without room, and a recording that begins where it was recorded. */
async function inside() {
  const p = await page('?view=compare&world=depot&goal=19.5,19.5'), ready = () => p.waitForFunction(() => document.querySelector('[data-testid=compare-workspace]')?.dataset.ready === 'true', null, { timeout: 120000 });
  await p.getByTestId('compare-workspace').waitFor(); await ready();
  const moved = await p.getByTestId('compare-moved').innerText().catch(() => ''); check('a goal inside a shelf: the page says where the paths end', /^COCO has no room at that goal\. The paths end at the nearest place that has, 1\.\d metres away\.$/.test(moved), moved);
  await p.goto(`${site}?view=compare&goal=6,-3`); await p.getByTestId('compare-workspace').waitFor(); await ready(); await p.getByTestId('compare-method-0').selectOption({ label: 'Dijkstra' }); await p.waitForTimeout(500); await ready(); await p.getByTestId('compare-method-1').selectOption({ label: 'D* Lite' }); await p.waitForTimeout(500); await ready();
  /** how many squares of a pane have a colour of the scale's blue end, and how many the plain colour of a square that was checked */
  const colours = (k) => p.getByTestId(`compare-pane-${k}`).locator('canvas').evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let strong = 0, all = 0; for (let i = 0; i < d.length; i += 4) { const hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]); all++; if (hi > 120 && hi - lo > 90) strong++; } return strong / all; });
  const [all, lite] = [await colours(0), await colours(1)], key = await p.locator('.cmp-key').innerText();
  check('D* Lite’s squares have no colour of a cost, and the key says why', all > .1 && lite < all / 5 && /counts from the goal/.test(key), { all, lite, key });
  await p.getByTestId('compare-family-localise').click(); await ready(); await p.getByText('Type in where it is put down').click(); await p.locator('form input[name=x]').fill('6'); await p.locator('form input[name=y]').fill('-5'); await p.getByRole('button', { name: 'Use this goal' }).click(); await p.waitForTimeout(1500);
  const down = await p.locator('main').innerText(); check('COCO is not put down inside something, and the page says so', /has no room there, so it was not put down/.test(down) && !/Traceback|Error/.test(down), down.slice(0, 1500));
  const q = await page('?view=research&casefile=lab1_run_astar'), of = () => q.locator('[data-testid=timeline] output').first().innerText(); await q.getByTestId('timeline').waitFor(); await q.waitForFunction(() => / of [1-9]/.test(document.querySelector('[data-testid=timeline] output')?.textContent ?? ''), null, { timeout: 60000 });
  const whole = Number(/of ([\d.]+) s/.exec(await of())?.[1]); check('a recording begins where it was recorded', whole > 60 && whole < 90, await of());
  await q.goto(`${site}?view=research&casefile=lab2_rl_fidelity_1_tour`); await q.getByText('The outline is where it believed it was, and that was wrong from the start.').waitFor({ timeout: 60000 }).then(() => check('the outline is what COCO believed', true, ''), async () => check('the outline is what COCO believed', false, (await q.locator('main').innerText()).slice(0, 300)));
  await p.context().close(); await q.context().close();
}

/** 30 December: the tools as somebody uses them who makes a slip: links that were changed, an experiment as text, a run that is stopped at once. */
async function tools() {
  const lost = /We cannot read this link/, main = (p) => p.locator('main').innerText(), says = (p, words) => p.waitForFunction((w) => new RegExp(w).test(document.querySelector('main')?.innerText ?? ''), words.source, { timeout: 90000 }).then(() => true, () => false);
  const spec = { schema: 'coco.experiment.v1', title: 'two', world: 'coco_depot_v1', family: 'planning', seed: 1, algorithms: [{ name: 'prm' }, { name: 'rrt_star' }], scenarios: { kind: 'sampled', n: 2, seed: 1, min_separation_m: 5 } }, run = Buffer.from(JSON.stringify(spec)).toString('base64url');
  // Compare, from a results table
  const c = await page(`?view=compare&world=depot&xrun=0#xexp=${run}`); await c.waitForFunction(() => document.querySelector('[data-testid=compare-status-1]')?.dataset.status, null, { timeout: 120000 }); await c.waitForTimeout(1500);
  const pane = await c.getByTestId('compare-pane-1').locator('p').innerText(), table = await c.getByTestId('compare-expansions-1').innerText();
  check('Compare: a method that counts no squares has no number of them, over its picture as in the table', table === '–' && /^–\s*squares checked/.test(pane), [pane, table]);
  const from = c.getByTestId('compare-source'), named = await from.evaluate((e) => e.selectedOptions[0].textContent); await from.selectOption('live'); await c.waitForTimeout(800);
  check('and its route is the experiment’s, until one chooses another', named === 'The route of the experiment' && (await from.evaluate((e) => e.selectedOptions[0].value)) === 'live' && !(await from.locator('option[value=table]').count()), named); await c.context().close();
  for (const [what, q] of [['a run that is not there', 'world=depot&xrun=9999'], ['another world than its own', 'world=v1&xrun=0']]) { const p = await page(`?view=compare&${q}#xexp=${run}`), ok = await says(p, lost); check(`Compare, a link to ${what}: a broken link, in a sentence`, ok && !/Error/.test(await main(p)), (await main(p)).slice(0, 500)); await p.context().close(); }
  // a code link that took the full stop of its sentence along
  const s = await page('?view=workbench&tab=studio#code=q1ZKzk9JVbJSqlDIzCtJLUrMU0hKLFbSUUrLzEkFShkAAA.'); check('a code link with a full stop at its end says that it is damaged', await says(s, /This code link is damaged or was cut/), (await main(s)).slice(0, 400)); await s.context().close();
  // an experiment as text, with a slip in it
  const p = await page('?view=workbench&tab=experiments'), go = p.locator('.wb-runbar button[type=submit]'); await p.getByText('The experiment as text').click(); const text = p.locator('.wb-text textarea'), typed = (await text.inputValue()).replace('"scenarios"', '"scenaros"'); await text.fill(typed); await p.getByRole('button', { name: 'Apply the text' }).click();
  const slip = await p.locator('.wb-text [role=alert]').innerText({ timeout: 10000 }).catch(() => ''); check('a slip in the experiment’s text is named, and the text is still there', /needs "scenarios"/.test(slip) && (await text.inputValue().catch(() => '')) === typed, slip);
  // stopped while its workers are still starting: twice, because a stop ends the workers, and the next run begins with new ones
  await p.reload(); await go.waitFor(); await p.getByLabel('How many', { exact: true }).fill('50'); const stop = p.getByRole('button', { name: 'Stop here' }), free = () => p.waitForFunction(() => { const x = document.querySelector('.wb-runbar button[type=submit]'); return x && !x.disabled; }, null, { timeout: 20000 }).then(() => true, () => false);
  await go.click(); await stop.waitFor({ timeout: 90000 }); await p.waitForFunction(() => /^[1-9]/.test(document.querySelector('.tl-count b')?.textContent ?? ''), null, { timeout: 90000 }); await stop.click(); const first = await free();
  await go.click(); await stop.waitFor({ timeout: 90000 }); await p.waitForTimeout(300); await stop.click(); check('“Stop here” ends a run also while it is still starting', first && await free(), [first, await p.locator('.wb-runbar').innerText()]);
  await p.context().close();
}

/** 30 December: the world editor under a finger, on a phone held upright. */
async function finger() {
  const p = await (await b.newContext({ viewport: { width: 412, height: 915 }, serviceWorkers: 'block', hasTouch: true, isMobile: true, deviceScaleFactor: 2 })).newPage(); p.setDefaultTimeout(60000); p.on('pageerror', (e) => errors.push(`the editor on a phone: ${e}`)); await p.goto(`${site}?view=workbench&tab=editor`);
  const plan = p.getByTestId('r5-canvas'), settled = () => p.waitForFunction(() => !/Checking/.test(document.querySelector('[data-testid=r5-check]')?.textContent ?? 'Checking'), null, { timeout: 90000 }); await p.getByTestId('r5-check').waitFor(); await settled();
  const cdp = await p.context().newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const spot = async (x, y) => { const q = await plan.boundingBox(), { m, h } = await plan.evaluate((c) => ({ m: Number(c.dataset.metre), h: Number(/by (\d+(?:\.\d+)?) m/.exec(c.getAttribute('aria-label'))[1]) })); return [q.x + 34 + x * m, q.y + 12 + (h - y) * m, m]; };
  await p.getByTestId('r5-tool-box').tap(); await plan.scrollIntoViewIfNeeded(); const [x, y] = await spot(5, 6); await touch('touchStart', x, y); await touch('touchEnd'); await p.waitForTimeout(400);
  await p.getByTestId('r5-tool-select').tap(); await p.waitForTimeout(300); await plan.scrollIntoViewIfNeeded(); const [x1, y1, m] = await spot(5, 6), top = (await plan.boundingBox()).y; await touch('touchStart', x1, y1); await p.waitForTimeout(250); const now = (await plan.boundingBox()).y;
  for (let k = 1; k <= 6; k++) { await touch('touchMove', x1 + k * m / 2, y1); await p.waitForTimeout(40); } await touch('touchEnd'); await p.waitForTimeout(500);
  // the plan's own colours: the chosen box is drawn at (8, 6), and nothing at (8, 5)
  const lit = async (a, c) => { const [px, py] = await spot(a, c), q = await plan.boundingBox(); return plan.evaluate((el, [u, v]) => { const d = el.width / el.getBoundingClientRect().width, g = el.getContext('2d').getImageData(Math.round(u * d), Math.round(v * d), 1, 1).data; return Math.max(g[0], g[1], g[2]); }, [px - q.x, py - q.y]); };
  const there = await lit(8, 6), below = await lit(8, 5.05), floor = await lit(11, 3); check('a piece lands where the finger lets it go, and the plan stays where it is under the finger', top === now && there > floor + 30, { top, now, there, below, floor });
  // the widest floor there is
  const wide = p.getByLabel(/^Width/); await wide.fill('60'); await wide.press('Enter'); await p.waitForTimeout(900);
  const size = await p.evaluate(() => [document.documentElement.scrollWidth, 412, Math.round(document.querySelector('[data-testid=r5-canvas]').getBoundingClientRect().right)]); check('a floor of 60 m fits a phone', size[0] <= size[1] && size[2] <= size[1], size);
  await p.context().close();
}

const parts = { drive, editor, boards, games, experiments, inside, tools, finger }, queue = only ?? Object.keys(parts);
const lane = async () => { for (let k; (k = queue.shift());) await parts[k]().catch((e) => check(`the check of "${k}" itself ran to its end`, false, String(e).slice(0, 500))); };
await Promise.all([lane(), lane()]);
check('no error on the pages', !errors.length, errors);
await b.close();
const ok = found.every((f) => f.ok);
writeFileSync(out, JSON.stringify({ site, when: new Date().toISOString(), ok, found }, null, 1));
console.log(`${found.filter((f) => f.ok).length} of ${found.length} right, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(ok ? 0 : 1);
