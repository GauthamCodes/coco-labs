// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: every slider and button of the fourteen chapters does what its name says, and the numbers beside it are right.
 *
 *   node tools/v801/chapters_check.mjs SITE OUT.json [--only two-wheels,laser,…]
 *
 * Each control is moved over its whole range, and what the page then shows is compared with a formula or a count written here: the arc of two wheels, the odds
 * of a square, Bayes' rule and the average of an order of bays, the solution of the weight's equation, distances added up from the recorded poses.
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { launchOptions } from '../g1/gpu.mjs';

const [site, out, ...rest] = process.argv.slice(2), only = rest.includes('--only') ? rest[rest.indexOf('--only') + 1].split(',') : null, t0 = Date.now();
const data = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../src/lesson/data/${name}.json`, import.meta.url)), 'utf-8'));
/** The chapters' packing (tools/v9/make_chapters.py): each column as steps of 16 bits, the low bytes first. */
const unpack = ({ rows, columns, unit, data: d }) => { const b = gunzipSync(Buffer.from(d, 'base64')), n = rows * columns; return Array.from({ length: rows }, (_, r) => r).reduce((o, r) => { o.push(Array.from({ length: columns }, (_, c) => { const i = c * rows + r, v = ((o[r - 1]?.raw?.[c] ?? 0) + b[i] + 256 * b[n + i]) & 0xffff; return v; })); o[r].raw = [...o[r]]; o[r] = Object.assign(o[r].map((v) => (v === 32767 ? NaN : (v >= 32768 ? v - 65536 : v) * unit)), { raw: o[r].raw }); return o; }, []); };
const b = await chromium.launch(launchOptions()), found = [];
const words = (s) => s.replace(/\s+/g, ' ').trim(), near = (a, c, by) => Math.abs(a - c) <= by, number = (s) => Number(String(s).replaceAll(',', '').replace('−', '-').match(/-?\d+(\.\d+)?/)?.[0]);

async function open(id, answer) {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', serviceWorkers: 'block' })).newPage(), errors = [], log = { id, checks: [], errors };
  p.on('pageerror', (e) => errors.push(String(e)));
  await p.goto(`${site}?view=learn&lesson=${id}`);
  await p.getByTestId('option-' + answer).click();
  await p.locator('.lesson section[id]').nth(2).waitFor();
  const check = (what, ok, saw) => { log.checks.push({ what, ok: !!ok, ...(ok ? {} : { saw }) }); if (!ok) console.log(`FAIL ${id}: ${what}: ${JSON.stringify(saw)}`); };
  const ready = (part) => p.waitForFunction((x) => ![...document.getElementById(x).querySelectorAll('[data-model]')].some((e) => !e.hasAttribute('data-ready')), part, { timeout: 90000 });
  const at = async (part) => { await p.locator('#' + part).scrollIntoViewIfNeeded(); await ready(part); };
  const slide = async (name, v, part) => { await p.getByTestId('slider-' + name).fill(String(v)); await p.waitForTimeout(40); if (part) await ready(part); };
  /** a list of terms and values of one part, as an object */
  const figures = (part) => p.locator(`#${part} dl.lesson-figures`).first().evaluate((d) => Object.fromEntries([...d.querySelectorAll('dt')].map((t) => [t.textContent.trim(), t.nextElementSibling.textContent.trim()])));
  const text = async (sel) => words(await p.locator(sel).innerText());
  return { p, check, at, slide, figures, text, ready, log };
}

const CHAPTERS = {
  'two-wheels': [1, async ({ check, at, slide, figures, text, p }) => {
    await at('watch');
    let bad = [];
    for (const [l, r] of [[30, 22], [-10, 35], [35, -10], [20, 20], [-7, -7], [10, -10], [0, 0], [0, 12], [33, 34]]) {
      await slide('left', l, 'watch'); await slide('right', r, 'watch');
      const f = await figures('watch'), turn = ((r - l) / 100 / 0.274) * 6 * 180 / Math.PI, says = await text('#watch .lesson-now');
      const way = l === r ? (l === 0 ? /stands still/ : l > 0 ? /straight ahead/ : /backs up/) : l === -r ? new RegExp(`on the spot, to the ${l > r ? 'right' : 'left'}`) : new RegExp(`turns ${l > r ? 'right' : 'left'}`);
      const ok = near(number(f['The left wheels roll']), l * 0.06, 0.0051) && near(number(f['The right wheels roll']), r * 0.06, 0.0051) && (Math.round(turn) ? near(number(f['COCO turns']), Math.abs(turn), 0.51) && f['COCO turns'].endsWith(turn < 0 ? 'right' : 'left') : f['COCO turns'] === 'not at all') && way.test(says);
      if (!ok) bad.push([l, r, f, says]);
    }
    check('both speeds: metres rolled, degrees turned and the sentence, for nine pairs', !bad.length, bad);
    await slide('left', 30, 'watch'); await slide('right', 30, 'watch');
    const off = []; for (const n of [0, 2, 5, 10]) { await slide('noise', n, 'watch'); off.push(number((await figures('watch'))['Its wheel count is off by'])); }
    check('more error in the wheel count puts it further off, and none leaves it right', off[0] === 0 && off[1] > 0 && off[1] < off[2] && off[2] < off[3], off);
    await at('park');
    const marks = [];
    for (const [l, r] of [[30, 22], [24, 30], [35, 20]]) { await slide('park-left', l); await slide('park-right', r); await p.getByTestId('park-go').click(); await p.waitForFunction(() => /Parked|stopped/.test(document.querySelector('[data-testid=park-says]').textContent), null, { timeout: 30000 }); marks.push(await text('[data-testid=park-says]')); await p.getByTestId('park-go').click(); await p.waitForTimeout(80); }
    check('each of the three marks can be reached, and another one follows', marks.every((m) => /^Parked/.test(m)), marks);
    await slide('park-left', 20); await slide('park-right', 20); await p.getByTestId('park-go').click(); await p.waitForFunction(() => /stopped/.test(document.querySelector('[data-testid=park-says]').textContent), null, { timeout: 30000 });
    const miss = await text('[data-testid=park-says]'), dy = 0.88 - 1.2, dx = 1.05;   // the first mark again: 1.2 m straight on ends 32 cm above it and 105 cm to its left
    check('a miss is told in centimetres and on the right side', miss === `COCO stopped ${Math.round(-dy * 100)} cm above the mark and ${Math.round(dx * 100)} cm to the left of it.`, miss);
  }],
  laser: [0, async ({ check, at, slide, figures, p }) => {
    await at('watch');
    const of = async () => (await figures('watch'));
    const came = async () => { const m = (await of())['Beams that came back'].match(/(\d+) of (\d+)/); return [Number(m[1]), Number(m[2])]; };
    const start = await of();
    const shares = []; for (const m of [12, 6, 3, 1]) { await slide('range', m, 'watch'); shares.push([number((await of())['This scan shows']), ...(await came())]); }
    check('the shorter it sees, the less a scan shows and the fewer beams come back', shares.every((s, i) => !i || (s[0] < shares[i - 1][0] && s[1] <= shares[i - 1][1])), shares);
    await slide('range', 12, 'watch');
    const lost = []; for (const d of [0, 25, 50, 75]) { await slide('dropout', d, 'watch'); const [a, n] = await came(); lost.push([d, a, n]); }
    check('of 120 beams about as many get lost as the slider says', lost.every(([d, a, n]) => n === 120 && near(a, n * (1 - d / 100), 3 * Math.sqrt(n * d / 100 * (1 - d / 100)) + 0.01)), lost);
    check('lost beams do not change what is lit as seen', (await of())['This scan shows'] === start['This scan shows'], await of());
    await slide('dropout', 0, 'watch');
    // the noise, read from the page's own row of numbers
    const row = async () => { await at('why'); return p.locator('#why .laser-row rect').evaluateAll((l) => l.map((r) => Number(r.getAttribute('height')) / 200 * 8)); };
    const clean = await row(); await at('watch'); await slide('noise', 30, 'watch'); const rough = await row();
    const d = clean.map((v, i) => rough[i] - v), sd = Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
    check('30 cm of error in each distance are 30 cm (one standard deviation)', clean.length === 120 && rough.length === 120 && near(sd, 0.3, 0.07), [clean.length, rough.length, sd]);
    await at('watch'); await slide('noise', 0, 'watch');
    const by = []; for (const h of [-180, -90, 0, 90]) { await slide('heading', h, 'watch'); by.push((await of())['This scan shows']); }
    check('turning COCO changes what it sees', new Set(by).size > 1, by);
    await at('why');
    const beams = []; for (const k of [0, 60, 119]) { await slide('beam', k); beams.push(await p.getByTestId('slider-beam').getAttribute('aria-valuetext')); }
    check('the beams go from 120 degrees right to 120 degrees left', /^Beam 1, 120 degrees to the right/.test(beams[0]) && /^Beam 120, 120 degrees to the left/.test(beams[2]), beams);
  }],
  'chicken-and-egg': [1, async ({ check, at, text, p }) => {
    await at('watch');
    const j = data('mapping'), truth = unpack(j.truth.place), most = (k) => Math.max(...unpack(j[k].place).map((q, i) => Math.hypot(q[0] - truth[i][0], q[1] - truth[i][1])));
    await p.locator('#watch').getByTestId('replay-line').press('End');
    const says = await text('#watch .race');
    check('how far off each way was at worst, from the poses', says.includes(`${most('wheels').toFixed(1)} m`) && says.includes(`${most('matched').toFixed(1)} m`), [most('wheels'), most('matched'), says.slice(0, 300)]);
    await at('why');
    const press = (n) => p.getByRole('button', { name: n }).click();
    let n = 0; const wrong = [];
    for (const k of 'EEPPPPPPPPPPPEEEEEEPE') { await press(k === 'E' ? 'A beam ends here' : 'A beam goes through'); n = Math.max(-4, Math.min(4, n + (k === 'E' ? 0.85 : -0.4))); const [pc, line] = [await text('#why .sure-square b'), await p.locator('#why .sure svg').getAttribute('aria-label')]; if (pc !== `${Math.round(100 / (1 + Math.exp(-n)))}%` || !line.includes(n.toFixed(2))) wrong.push([k, n, pc, line]); }
    check('a square after 21 beams, each time the odds added up here', !wrong.length, wrong);
    await at('explore');
    await p.getByRole('button', { name: 'Let COCO do it' }).click();
    await p.waitForFunction(() => /10 stops and 15 metres/.test(document.querySelector('[data-testid=map-says]').textContent), null, { timeout: 60000 });
    check('COCO’s own rule needs the ten stops that the task names', /needs 10 stops/.test(await text('#explore')), await text('[data-testid=map-says]'));
    await p.getByRole('button', { name: 'Map it yourself' }).click();
    await p.waitForFunction(() => document.querySelector('[data-testid=map-stops]').textContent === '0');
    check('and the reader starts again at none', true);
  }],
  'drift-and-kidnap': [1, async ({ check, at, slide, text, p }) => {
    await at('watch');
    const j = data('where'), line = p.locator('#watch').getByTestId('replay-line'), off = Object.fromEntries(Object.entries(j.runs).map(([k, r]) => [k, unpack(r.off).map((v) => v[0])])), last = j.time.rows - 1;
    const shown = async () => (await text('#watch .race')).match(/\d+\.\d m/g).slice(0, 2);
    const wrong = [];
    // (once the drive is there it stands at the moment when COCO is carried away; a line that is moved before that goes there too)
    await p.locator('#watch [data-ready]').first().waitFor({ timeout: 20000 }); await p.waitForTimeout(150);
    for (const t of [10, j.carried + 5, last]) {
      const right = (s) => s[0] === `${off.own[t].toFixed(1)} m` && s[1] === `${off.random[t].toFixed(1)} m`;
      let s = [];
      await line.fill(String(t));
      for (let k = 0; k < 40 && !right(s); k++) { await p.waitForTimeout(50); s = await shown(); }
      if (!right(s)) wrong.push([t, s, off.own[t], off.random[t], await line.inputValue()]);
    }
    check('how far off both are, at three moments', !wrong.length, wrong);
    await p.getByRole('button', { name: 'Show it on the left' }).click(); await line.fill(String(last)); await p.waitForTimeout(60);
    check('the button puts the single guess on the left', (await shown())[0] === `${off.kalman[last].toFixed(1)} m` && /One guess/.test(await text('#watch .race')), await shown());
    await at('find');
    const box = p.locator('#find .scene, #find canvas').first(), size = await box.boundingBox(), [x, y, a] = j.twins.pose;
    const put = async (u, v, deg) => { await slide('turn', deg); await p.mouse.click(size.x + (u / 12) * size.width, size.y + (1 - v / 8) * size.height); await p.waitForTimeout(80); };
    await p.locator('#find').evaluate((e) => e.scrollIntoView({ block: 'center' })); Object.assign(size, await box.boundingBox());
    const deg = (r) => { const d = Math.round(r * 90 / Math.PI) * 2; return ((d + 540) % 360) - 180; };
    await put(x, y, deg(a)); const one = await text('[data-testid=fits]'), first = await text('[data-testid=find-says]');
    await put(12 - x, 8 - y, deg(a + Math.PI)); const two = await text('[data-testid=fits]'), second = await text('[data-testid=find-says]');
    check('the scan fits at COCO’s place and at the same place at the other end, turned half round', number(one) >= 56 && number(two) >= 56 && /^It fits\./.test(first) && /two places/.test(second), [one, first, two, second]);
  }],
  'astar-vs-dijkstra': [2, async ({ check, at, slide, text, p }) => {
    await at('bolder');
    await p.waitForFunction(() => [...document.querySelectorAll('[data-testid=runs] tbody td')].some((d) => /\d/.test(d.textContent)), null, { timeout: 60000 });
    const rows = []; for (const w of [1, 1.5, 2, 3, 5]) { await slide('heuristic_weight', w); await p.waitForTimeout(60); rows.push([w, number(await p.locator('[data-testid=runs] tbody tr').last().locator('td').nth(2).textContent()), ...(await p.locator('[data-testid=runs] tbody tr').evaluateAll((l) => l.slice(0, 3).map((r) => parseFloat(r.querySelector('td').textContent))))]); }
    check('a larger w checks fewer squares, and no path is ever longer than w times plain A*’s', rows.every((r, i) => (!i || r[1] <= rows[i - 1][1]) && r.slice(2).every((m, k) => m <= r[0] * rows[0][2 + k] + 0.05)), rows);
    await at('draw');
    const table = () => p.locator('#draw table tbody tr').evaluateAll((l) => Object.fromEntries(l.map((r) => [r.querySelector('button').dataset.testid.slice(7), [...r.querySelectorAll('td')].map((d) => d.textContent)])));
    const t = await table(), m = (k) => parseFloat(t[k][1]);
    check('A* and Dijkstra find paths of one length, Theta* no longer one', m('astar') === m('dijkstra') && m('theta') <= m('astar'), t);
    const pressed = []; for (const k of ['bfs', 'dijkstra', 'astar', 'theta', 'rrt']) { await p.getByTestId('method-' + k).click(); pressed.push(await p.getByTestId('method-' + k).getAttribute('aria-pressed')); }
    check('each method can be shown', pressed.every((x) => x === 'true'), pressed);
    await at('hand');
    await p.getByTestId('hand-rest').click(); await p.waitForFunction(() => /There it is/.test(document.querySelector('[data-testid=hand-says]').textContent), null, { timeout: 30000 });
    check('A* does the rest by itself, and can be done again', /Do it again/.test(await text('[data-testid=hand-rest]')), await text('[data-testid=hand-says]'));
  }],
  'why-paths-keep-distance': [1, async ({ check, at, slide, text, figures, p }) => {
    await at('tune');
    const j = data('walls'), dirs = [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]], bad = [];
    const trips = (k, w) => j.runs[k][w].map(([, , mean, , , steps]) => ({ metres: [...steps].reduce((n, s) => n + 0.1 * Math.hypot(...dirs[+s]), 0), mean })), bare = trips(0, 0);
    for (const [k, w] of [[0, 0], [5, 4], [2, 8], [7, 1], [7, 8], [3, 5]]) {
      await slide('cost_scaling_factor', k); await slide('cost_weight', w); await p.waitForTimeout(60);
      const s = j.steep.length - 1 - k, now = trips(s, w), room = now.reduce((n, t) => n + t.mean, 0) / bare.reduce((n, t) => n + t.mean, 0) - 1, longer = Math.max(...now.map((t, i) => t.metres / bare[i].metres)) - 1, f = await figures('tune');
      const shown = [await text('[data-testid=value-cost_scaling_factor]'), await text('[data-testid=value-cost_weight]')];
      const ok = shown[0] === `${Math.round(100 * Math.LN2 / j.steep[s])} cm` && shown[1] === `${1 + j.weight[w]}×` && f['Room to the shelves'] === (room < 0.005 ? 'as before' : `+${Math.round(100 * room)}%`) && f['Longest detour'] === (longer < 0.005 ? 'none' : `+${Math.round(100 * longer)}%`);
      if (!ok) bad.push([k, w, shown, f, room, longer]);
    }
    check('both sliders: the distance in which the extra cost halves, the price, the room won and the detour, added up here', !bad.length, bad);
    await at('mud');
    const said = []; for (const f of ['two-fields', 'bog', 'mud-field']) { await p.getByTestId('field-' + f).click(); await p.waitForTimeout(300); said.push(await text('[data-testid=mud-says]')); }
    // a square's digit is its cost from 0 to 9; a step costs 1 + 2 times that share (coco_lab.play.parse_grid)
    check('what a step into each kind of mud costs', /deep mud costs 3 times .* shallow mud 1\.9 times/.test(said[0]) && /the mud costs 2\.6 times/.test(said[1]) && /the mud costs 3 times/.test(said[2]), said);
  }],
  'what-controllers-optimise': [1, async ({ check, at, slide, text, figures, p }) => {
    await at('aim');
    const j = data('follow'), bad = [];
    for (let k = 0; k < j.aims.length; k++) { await slide('ahead', k); const f = await figures('aim'), a = j.aims[k], T = (a.place.rows - 1) * j.step; if ((await text('[data-testid=value-ahead]')) !== `${a.ahead} m` || (a.arrived ? !near(number(f['Reaches the goal']), T, 1) : f['Reaches the goal'] !== 'never')) bad.push([k, a.ahead, T, f]); }
    check('the ten distances to aim at: when COCO arrives, or that it never does', !bad.length, bad);
    await at('dwa');
    const seen = []; for (const c of ['free', 'crate']) { await p.getByTestId('crate-' + c).click(); await p.waitForTimeout(150); await p.waitForFunction(() => document.querySelector('#dwa [data-model]').hasAttribute('data-ready')); const f = await figures('dwa'); seen.push([number(f['Moves tried']), number(f['Too close to something']), number(f['Still possible'])]); }
    check('all 231 moves are accounted for, and a crate leaves fewer', seen.every(([a, t, s]) => a === 231 && t + s === a) && seen[1][2] < seen[0][2], seen);
    await at('pid');
    const off = [];
    // the weight: u'' + (kd + 0.8) u' + kp u + ki (u added up) = 0, in steps of a tenth of a millisecond
    const solve = (kp, ki, kd) => { let x = 0, v = 0, i = 0, most = 0, still = null; const h = 1e-4; for (let n = 1; n <= 60000; n++) { const f = (y, w, z) => [w, kp * (1 - y) + ki * z - (kd + 0.8) * w, 1 - y], a = f(x, v, i), c = f(x + h / 2 * a[0], v + h / 2 * a[1], i + h / 2 * a[2]); x += h * c[0]; v += h * c[1]; i += h * c[2]; if (n % 200 === 0) { most = Math.max(most, x - 1); if (Math.abs(x - 1) > 0.02) still = null; else still ??= n * h; } } return { over: Math.round(100 * most), still }; };
    for (const [kp, ki, kd] of [[3, 0, 0], [8, 0, 5], [0.2, 0, 5], [6, 2, 1], [8, 0, 0], [5, 0, 3.5]]) {
      await slide('kp', kp); await slide('kd', kd); await slide('ki', ki); await p.waitForTimeout(80); await p.waitForFunction(() => document.querySelector('#pid [data-model]').hasAttribute('data-ready'));
      const f = await figures('pid'), s = solve(kp, ki, kd), rests = f['Comes to rest'];
      if (number(f['Too far']) !== s.over || (s.still === null ? rests !== 'not in 6 s' : !near(number(rests), s.still, 0.06))) off.push([kp, ki, kd, f, s]);
    }
    check('the weight: how far it goes and when it rests, for six settings, solved here', !off.length, off);
    await at('watch');
    await p.getByRole('button', { name: 'Show MPPI on the left' }).click(); const mppi = await text('#watch .race'); await p.getByRole('button', { name: 'Show aiming ahead again' }).click();
    check('the third method can be shown on the left, and the first again', /MPPI/.test(mppi) && /pure pursuit/.test(await text('#watch .race')), mppi.slice(0, 200));
  }],
  'replan-or-repair': [2, async ({ check, at, text, p }) => {
    await at('block');
    const plan = p.locator('#block .grid-touch'), figures = () => p.locator('#block dl').evaluate((d) => [...d.querySelectorAll('dd')].map((x) => x.textContent));
    const drop = async (c, r) => { const q = await plan.boundingBox(); await plan.click({ position: { x: (q.width * (c + 0.5)) / 32, y: (q.height * (19 - r + 0.5)) / 20 } }); await p.waitForTimeout(200); await p.waitForFunction(() => document.querySelector('#block [data-model]').hasAttribute('data-ready')); };
    await plan.evaluate((e) => e.scrollIntoView({ block: 'center' }));
    const tries = []; for (const [c, r] of [[8, 9], [15, 10], [20, 10], [27, 15], [0, 18]]) { await drop(c, r); const [a, s] = (await figures()).map(number), says = await text('[data-testid=block-says]'); tries.push([c, r, a, s, says]); }
    check('the sentence follows the two counts, wherever the crate lands', tries.every(([, , a, s, says]) => (s === 0 ? /nothing to repair/i.test(says) : s > a ? says.startsWith(`${(s / a).toFixed(1)} times the work.`) : /less than searching again|Only a little/.test(says))) && tries.some(([, , a, s]) => s > a), tries);
    const v = []; for (const k of ['again', 'repair']) { await p.getByTestId('search-' + k).click(); v.push(await text('#block figcaption')); }
    check('either search can be shown', /that A\* checks/.test(v[0]) && /that D\* Lite checks/.test(v[1]), v);
  }],
  'stop-wins': [2, async ({ check, at, slide, text, p }) => {
    await at('watch');
    const j = data('meet'), line = p.locator('#watch').getByTestId('replay-line'), shown = [];
    for (const place of ['head on', 'crossing']) for (const rule of ['nobody', 'forklift']) {
      await p.getByTestId('place-' + place).click(); await p.getByTestId('rule-' + rule).click(); await line.press('End'); await p.waitForTimeout(60);
      const s = (await text('#watch .race')).match(/\d+\.\d s/g).slice(0, 2), sum = (r) => `${([...j.runs.find((x) => x.scene === place && x.rule === r).state].filter((c) => +c & 1).length / 10).toFixed(1)} s`;
      shown.push([place, rule, s, sum(rule), sum('both')]);
    }
    check('how long they touch, for both meetings and rules, counted here', shown.every(([, , s, a, c]) => s[0] === a && s[1] === c), shown);
    await at('why');
    const sw = p.getByTestId('switch').getByRole('switch'), seen = [], set = async (want) => { for (let i = 0; i < 3; i++) if ((await sw.nth(i).getAttribute('aria-checked')) !== String(want[i])) await sw.nth(i).click(); return text('[data-testid=switch] [role=status]'); };
    for (const [stop, hand, self] of [[1, 1, 1], [1, 0, 0], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0]]) { const s = await set([!!stop, !!hand, !!self]), ok = stop ? /The wheels stand still\. Whatever/ : hand ? /^You steer\./ : self ? /drives by itself/ : /Nobody wants/; if (!ok.test(s)) seen.push([stop, hand, self, s]); }
    check('STOP before the hand, the hand before the plan', !seen.length, seen);
    await at('touch');
    const rows = unpack(j.touch.speed); await slide('tick', 100);
    check('COCO’s speed at a moment is the recorded one', (await text('#touch dl dd')) === `${rows[100][0].toFixed(2)} m/s`, [await text('#touch dl dd'), rows[100]]);
    await slide('tick', 73); await p.locator('#touch').getByTestId('check').click(); await p.waitForTimeout(100);
    check('the moment of the first touch is taken', /That is the moment/.test(await text('#touch [data-testid=verdict]')), await text('#touch [data-testid=verdict]'));
  }],
  'which-bay-first': [2, async ({ check, at, text, p }) => {
    await at('watch');
    const j = data('bays'), names = ['home', 'bay_1', 'bay_2', 'bay_3', 'bay_4'], len = (w) => w.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - w[i][0], q[1] - w[i][1]), 0), wrong = [];
    const leg = (a, c) => len(j.ways[`${a} ${c}`] ?? j.ways[`${c} ${a}`]);
    const orders = [[0, 1, 2, 3], [3, 2, 1, 0], [2, 1, 0, 3], [1, 3, 0, 2]];
    for (const l of j.levels) { await p.getByTestId('level-' + l.id).click(); const every = [];
      const average = (o) => { let at0 = 'home', missing = 1, sum = 0; for (const i of o) { sum += missing * (leg(at0, names[i + 1]) + j.look); missing -= l.prior[i] * l.sees; at0 = names[i + 1]; } return sum; };
      const all = [0, 1, 2, 3].flatMap((a) => [0, 1, 2, 3].flatMap((c) => [0, 1, 2, 3].flatMap((d) => [0, 1, 2, 3].map((e) => [a, c, d, e])))).filter((o) => new Set(o).size === 4), best = Math.min(...all.map(average));
      for (const o of orders) { for (const i of o) await p.getByTestId('bay-' + (i + 1)).click(); const says = await text('[data-testid=bays-says]'), mine = average(o); every.push(says);
        if (!near(number(says), mine, 0.06) || (mine - best < 0.02 ? !/No order is better/.test(says) : !near(number(says.match(/is (\d+)% longer/)?.[1] ?? '-9'), 100 * (mine / best - 1), 1.01))) wrong.push([l.id, o, says, mine, best]);
        await p.getByRole('button', { name: 'Try another order' }).click(); } }
    check('sixteen orders: the average way, and how much longer than the best of all 24, added up here', !wrong.length, wrong);
    await at('why');
    const looks = [0, 0, 0, 0], off = [], bars = () => p.locator('#why .miss li b').evaluateAll((l) => l.map((x) => parseInt(x.textContent, 10)));
    for (const i of [2, 2, 0, 3, 1, 0]) { await p.locator('#why .miss li button').nth(i).click(); looks[i]++; const w = looks.map((n) => 0.25 * 0.1 ** n), s = w.reduce((a, c) => a + c, 0), saw = await bars(); if (saw.some((v, k) => !near(v, 100 * w[k] / s, 0.51))) off.push([looks.join(''), saw, w.map((v) => 100 * v / s)]); }
    check('six looks in vain, by Bayes’ rule', !off.length, off);
  }],
  grasping: [1, async ({ check, at, slide, text, p }) => {
    await at('watch');
    const wrong = [];
    for (const [item, h, o, says] of [['canister', 0, 0, /in the right place/], ['canister', 0, 2, /in the right place/], ['canister', 0, 3, /wrong place/], ['canister', 0, -2, /in the right place/], ['canister', 0, -3, /wrong place/], ['canister', 10, 0, /can’t get its fingers there/], ['plastic_bottle', 0, 0, /doesn’t hold plastic/], ['paint_tin', 0, 0, /too wide/], ['low_tin', 0, 0, /can’t get its fingers there/], ['low_tin', 8, 0, /in the right place/]]) {
      await p.getByTestId('item-' + item).click(); await slide('height', h); await slide('offset', o); await p.waitForTimeout(80); await p.waitForFunction(() => document.querySelector('#watch [data-model]').hasAttribute('data-ready'), null, { timeout: 60000 });
      const s = await text('[data-testid=grasp-says]'), can = !(await p.getByTestId('grasp-go').getAttribute('aria-disabled'));
      if (!says.test(s) || can !== says.test('in the right place')) wrong.push([item, h, o, s, can]);
    }
    check('four things, two sliders: what fits the window of 5.5 mm, the magnet, the fingers and the arm’s reach can be picked up, and nothing else', !wrong.length, wrong);
    await p.getByTestId('grasp-go').click(); await p.waitForFunction(() => /Got it/.test(document.querySelector('[data-testid=grasp-says]').textContent), null, { timeout: 30000 });
    check('and it is picked up', true);
  }],
  fleet: [1, async ({ check, at, text, p }) => {
    await at('watch');
    const j = data('aisle'), line = p.locator('#watch').getByTestId('replay-line'), wrong = [];
    for (const n of ['2', '4']) for (const plan of ['prioritised', 'cbs']) { await p.getByTestId('robots-' + n).click(); await p.getByTestId('plan-' + plan).click(); await line.press('End'); await p.waitForTimeout(80); const s = await text('#watch .race'), T = (k) => Math.round((j.runs.find((r) => String(r.robots) === n && r.plan === k).rows.rows - 1) * j.step[n]);
      if (!s.includes(`${T('independent')} s until they got stuck`) || !s.includes(`${T(plan)} s until all had arrived`)) wrong.push([n, plan, T('independent'), T(plan), s.slice(0, 260)]); }
    check('two or four robots, planned in either way: when they got stuck and when all had arrived', !wrong.length, wrong);
  }],
  'read-a-recording': [1, async ({ check, at, text, p }) => {
    await at('watch');
    const j = data('stuck'), rows = unpack(j.rows), slider = p.locator('#watch').getByTestId('tick-slider'), wrong = [], gone = [0];
    for (let i = 1; i < rows.length; i++) gone.push(gone[i - 1] + Math.hypot(rows[i][0] - rows[i - 1][0], rows[i][1] - rows[i - 1][1]));
    for (const t of [0, 50, 113, rows.length - 1]) { await slider.fill(String(t)); await p.waitForTimeout(40); const s = await text('#watch .recorder-strips'); if (!s.includes(`Speed ${rows[t][3].toFixed(2)} m/s`) || !s.includes(`Driven so far ${gone[t].toFixed(2)} m`) || !s.includes(`Time ${((t + 1) / 10).toFixed(1)} s`)) wrong.push([t, s, rows[t][3], gone[t]]); }
    check('speed, distance and time at four moments', !wrong.length, wrong);
    await slider.fill('113'); await p.locator('#watch').getByTestId('check').click(); await p.waitForTimeout(150);
    const jump = []; for (const b0 of await p.locator('#watch .moments button').all()) { await b0.click(); jump.push([await b0.innerText(), await slider.inputValue()]); }
    check('the three moments lead to their places', jump.length === 3 && jump.every(([t, v]) => near(parseFloat(t) * 10, Number(v) + 1, 1)), jump);
    await at('cases');
    const c = data('cases').cases, solved = [];
    for (const id of ['kidnapped', 'told-wrong', 'kidnapped-far', 'kidnapped-again']) {
      const k = c.find((x) => x.id === id), when = unpack(k.at).map((v) => v[0]);
      await p.getByTestId('recording-' + id).click(); await p.getByTestId('slider-recording-time').fill('0'); await p.getByTestId('mark').click(); const early = await text('[data-testid=recording-says]');
      await p.getByTestId('slider-recording-time').fill(String(when.findIndex((t) => t >= k.moment))); await p.getByTestId('mark').click(); await p.getByTestId(id === 'told-wrong' ? 'reason-told' : 'reason-carried').click(); solved.push([id, early, await text('[data-testid=recording-says]')]);
    }
    check('all four recordings can be solved, and a wrong moment is told as one', solved.every(([, e, s]) => /too early/.test(e) && /^Right\./.test(s)), solved);
  }],
  'topics-and-frames': [1, async ({ check, at, text, p }) => {
    await at('watch');
    const j = data('one_scan'), ms = [];
    for (let k = 0; k < 6; k++) { ms.push(await text('#watch .talk-side h3')); await p.getByTestId('station-next').click(); }
    check('six stations, one after another, and the first again', ms.length === 6 && new Set(ms).size === 6 && (await text('#watch .talk-side h3')) === ms[0], ms);
    const line = await p.locator('#watch .talk-line small').allInnerTexts();
    check('the times are the recorded ones, and the last is the 74 ms of the page', line.map(number).every((v, i, l) => !i || v >= l[i - 1]) && number(line.at(-1)) === j.commands.at(-1).ms && /74 milliseconds/.test(await text('#watch')), line);
    await at('why');
    const { x, y, yaw } = j.amcl, [ox, oy, oa] = j.odom, wrong = [];   // AMCL says map -> COCO, the wheels odom -> COCO: j.odom is the correction between the two
    const wheels = [Math.cos(oa) * (x - ox) + Math.sin(oa) * (y - oy), -Math.sin(oa) * (x - ox) + Math.cos(oa) * (y - oy), yaw - oa];
    for (const [f, [px, py, a]] of [['base_link', [0, 0, 0]], ['odom', wheels], ['map', [x, y, yaw]]]) { await p.getByTestId('frame-' + f).click(); const s = (await text('[data-testid=ahead]')).replaceAll('−', '-').split(', ').map(Number); if (!near(s[0], px + Math.cos(a), 0.0051) || !near(s[1], py + Math.sin(a), 0.0051)) wrong.push([f, s, px + Math.cos(a), py + Math.sin(a)]); }
    check('one metre ahead of COCO, in all three frames', !wrong.length, wrong);
    const off = Math.hypot(wheels[0] - x, wheels[1] - y); check('the wheels were 2.8 m off by then', near(off, 2.8, 0.05) && /2\.8 metres off/.test(await (async () => { await p.getByTestId('frame-odom').click(); return text('#why'); })()), off);
  }],
};

const results = await Promise.all(Object.entries(CHAPTERS).filter(([id]) => !only || only.includes(id)).map(async ([id, [answer, work]], i) => {
  await new Promise((r) => setTimeout(r, 300 * i));
  let c; const t = Date.now();
  try { c = await open(id, answer); await work(c); } catch (e) { (c?.log ?? (c = { log: { id, checks: [], errors: [] } }).log).checks.push({ what: 'the check itself ran to its end', ok: false, saw: String(e).slice(0, 500) }); console.log(`FAIL ${id}: ${String(e).slice(0, 500)}`); }
  c.log.seconds = Number(((Date.now() - t) / 1000).toFixed(1)); await c.p?.context().close();
  console.log(`${c.log.checks.every((x) => x.ok) && !c.log.errors.length ? 'ok  ' : 'FAIL'} ${id}: ${c.log.checks.filter((x) => x.ok).length} of ${c.log.checks.length}${c.log.errors.length ? `, errors ${JSON.stringify(c.log.errors)}` : ''}, ${c.log.seconds} s`);
  return c.log;
}));
await b.close();
const ok = results.every((r) => r.checks.every((x) => x.ok) && !r.errors.length);
writeFileSync(out, JSON.stringify({ site, when: new Date().toISOString(), ok, results }, null, 1) + '\n');
console.log(`${results.flatMap((r) => r.checks).filter((x) => x.ok).length} of ${results.flatMap((r) => r.checks).length} right, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(ok ? 0 : 1);
