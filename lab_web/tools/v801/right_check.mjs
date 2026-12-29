// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: what "Test your own method" and Build say is so, in a real browser and through the pages' own controls.
 *
 *   node tools/v801/right_check.mjs SITE OUT.json [--shots DIR] [--only method,build,student,trial,stops,second,robots]
 *
 * Test your own method: a file that empties its map runs first, then COCO's Lazy Theta* on the same route: it must find its path (it "ran into
 * something" until v8.0.1). The number in the table is the number under the picture. The starter A* beside COCO's own says why the two numbers differ.
 * A file can calculate: log10(1000) is 3. Build: what is said about a change goes with the next one, whoever makes it; another robot has its own name;
 * a joint that follows a missing one is a warning, and the robot is drawn; numbers that are none are a mistake on their line.
 * And what a student without history ran into in the first hour (docs/v8.0.1/STUDENTS.md): changing the route during a run, a refused answer without a
 * reason, the last search under a new file, a link without the method it is compared with.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchOptions } from '../g1/gpu.mjs';
import { zipSync } from 'three/examples/jsm/libs/fflate.module.js';

const [site, out, ...rest] = process.argv.slice(2), shots = rest.includes('--shots') ? rest[rest.indexOf('--shots') + 1] : null;
if (shots) mkdirSync(shots, { recursive: true });
const b = await chromium.launch(launchOptions()), found = [], errors = [], t0 = Date.now();
const check = (what, ok, saw) => { found.push({ what, ok: !!ok, saw, s: Number(((Date.now() - t0) / 1000).toFixed(1)) }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}${ok ? '' : `: ${JSON.stringify(saw)}`}`); };
const page = async () => { const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' })).newPage(); p.on('pageerror', (e) => errors.push(String(e))); return p; };
const snap = async (p, name) => { if (shots) await p.screenshot({ path: `${shots}/${name}.png` }); };

async function method() {
  const p = await page(), ROUTE = 8;   // a short one: a few hundred squares
  await p.goto(`${site}?view=workbench&tab=studio`);
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-scenario] b')?.textContent.includes('of'), null, { timeout: 60000 });
  for (let k = 1; k < ROUTE; k++) await p.getByRole('button', { name: 'The next route' }).click();
  const run = async (name, code, rival) => {
    await p.locator('.studio-upload input').setInputFiles({ name, mimeType: 'text/x-python', buffer: Buffer.from(code) });
    await p.getByTestId('studio-rival').selectOption(rival);
    await p.waitForFunction(() => !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 60000 });
    await p.getByTestId('studio-run').click();
    await p.waitForFunction((n) => { const s = document.querySelector(`[data-testid=studio-status-${n}]`)?.dataset.status; return s && s !== 'running'; }, rival ? 1 : 0, { timeout: 120000 });
    await p.waitForTimeout(300);
    const cells = await p.locator('[data-testid=studio-results] tbody tr').evaluateAll((rows) => Object.fromEntries(rows.map((r) => [r.querySelector('th').textContent, [...r.querySelectorAll('td')].map((d) => d.textContent)])));
    return { cells, scale: await p.locator('.st-under').innerText(), ties: await p.getByTestId('studio-ties').innerText().catch(() => null), text: await p.locator('main').innerText() };
  };
  const EMPTIES = 'import math\ndef plan(costmap, start, goal, ctx):\n    costmap.data = [0] * len(costmap.data)\n    costmap.metadata.resolution = 1.0\n    print(int(math.log10(1000)), 2 ** 5000 % 1000, (-2.0) ** 65)\n    return None\n';
  const a = await run('empties.py', EMPTIES, 'theta_star'), n = Number(a.cells['Squares checked'][1].replaceAll(',', ''));
  check('Lazy Theta* finds its path after a file that emptied its own map', a.cells['How it ended'][1] === 'Found a path', a.cells['How it ended']);
  check('the scale under the picture ends at the number in the table', a.scale.includes(`\n${n.toLocaleString('en-US')}\n`) && n > 0, [n, a.scale]);
  const printed = await p.getByTestId('studio-console').textContent({ timeout: 2000 }).catch(() => 'nothing');
  check('Python calculates as Python does', printed.startsWith(`3 ${2n ** 5000n % 1000n} -3.6893488147419103e+19`), printed);
  await snap(p, 'method');
  const starter = readFileSync(fileURLToPath(new URL('../../../coco_lab/coco_lab/templates/planner_astar.py', import.meta.url)), 'utf-8');
  const c = await run('planner_astar.py', starter, 'astar');
  check('the starter A* and COCO’s own find a path of the same cost', c.cells['Cost of the path'][0] === c.cells['Cost of the path'][1] && c.cells['How it ended'].every((x) => x === 'Found a path'), c.cells);
  check('and the page says why their squares differ', c.cells['Squares checked'][0] !== c.cells['Squares checked'][1] && /nearer the goal/.test(c.ties ?? ''), [c.cells['Squares checked'], c.ties]);
  check('the room is beside COCO’s body', 'Least room beside COCO’s body' in c.cells, Object.keys(c.cells));
  await snap(p, 'starter');
}

/** What a student without history ran into in the first hour. */
async function student() {
  const p = await page();
  await p.goto(`${site}?view=workbench&tab=studio`);
  const ready = () => p.waitForFunction(() => !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 120000 });
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-scenario] b')?.textContent.includes('of'), null, { timeout: 60000 });
  for (let k = 1; k < 8; k++) await p.getByRole('button', { name: 'The next route' }).click();
  const bring = (name, code) => p.locator('.studio-upload input').setInputFiles({ name, mimeType: 'text/x-python', buffer: Buffer.from(code) });
  const run = async (name, code) => { await bring(name, code); await ready(); await p.getByTestId('studio-run').click(); await p.waitForFunction(() => { const s = document.querySelector('[data-testid=studio-status-0]')?.dataset.status; return s && s !== 'running'; }, null, { timeout: 120000 }); await ready(); };
  // how many points of the floor's picture are not as they were after a file that looks at nothing (the map comes with the first run)
  const floor = () => p.evaluate(() => { const c = document.querySelector('.fl-maps canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; window.floorWas ??= d; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== window.floorWas[i] || d[i + 1] !== window.floorWas[i + 1] || d[i + 2] !== window.floorWas[i + 2]) n++; return n; });
  await run('nothing.py', 'def plan(costmap, start, goal, ctx):\n    return None\n'); await p.waitForTimeout(600); await floor();
  const starter = readFileSync(fileURLToPath(new URL('../../../coco_lab/coco_lab/templates/planner_astar.py', import.meta.url)), 'utf-8'), ends = starter.lastIndexOf('    return ');

  await bring('slow.py', starter.replace(/^def plan\(.*$/m, (d) => `${d}\n    n = 0\n    for _ in range(12_000_000):\n        n += 1`));
  await ready(); await p.getByTestId('studio-run').click();
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-run]').textContent === 'Running…', null, { timeout: 60000 });
  const open = await p.evaluate(() => [...document.querySelectorAll('[data-testid=studio-scenario] button, .studio-upload input, #st-form select')].filter((x) => !x.disabled).length);
  check('while a run goes on, neither the route nor the file can change', open === 0, open);
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-status-0]')?.dataset.status === 'found', null, { timeout: 120000 }); await ready();
  await p.getByRole('button', { name: 'Play again' }).waitFor({ timeout: 30000 }).catch(() => {});   // the search has been played to its end
  const lit = await floor();
  await bring('named_otherwise.py', 'def my_planner(costmap, start, goal, ctx):\n    return None\n'); await p.waitForTimeout(400);
  const dark = await floor();
  check('another file starts with an empty floor', lit > 100 && dark === 0, [lit, dark]);

  await run('tuples.py', 'def plan(costmap, start, goal, ctx):\n    return [(start.x, start.y), (goal.x, goal.y)]\n');
  const why = await p.getByTestId('studio-guard').innerText().catch(() => '');
  check('an answer that cannot be used says why, where one looks', /path\[0\] is tuple, not a Pose2D/.test(why) && !(await p.getByRole('button', { name: 'Why did it fail?' }).count()), why);
  await run('forgets.py', starter.slice(0, ends) + starter.slice(ends).replace('    return ', '    path = '));
  const note = await p.getByTestId('studio-note').innerText().catch(() => '');
  check('a missing return is named', /gave back None.*missing return/s.test(note), note);
  await bring('three.py', 'import math\n\n\ndef plan(costmap, start, goal):\n    return None\n'); await ready(); await p.getByTestId('studio-run').click();
  await p.getByTestId('studio-guard').waitFor({ timeout: 60000 }).catch(() => {});
  const short = await p.getByTestId('studio-guard').innerText().catch(() => '');
  check('a function with a value too few is told at its line', /^Line 4: .*plan\(costmap, start, goal, ctx\)/s.test(short), short);
  await bring('indent.py', 'def plan(costmap, start, goal, ctx):\n    a = 1\n      return None\n'); await ready();
  await p.getByTestId('studio-ros2').click(); await p.waitForFunction(() => /Line 3/.test(document.querySelector('[data-testid=studio-guard]')?.textContent ?? ''), null, { timeout: 60000 }).catch(() => {});
  const told = await p.getByTestId('studio-guard').innerText().catch(() => '');
  check('the ROS 2 package tells a mistake in the same short words', /^Line 3: SyntaxError/.test(told) && !/Traceback/.test(told), told);

  await bring('mine.py', starter); await ready(); await p.getByTestId('studio-rival').selectOption('greedy');
  await p.getByTestId('studio-share').click(); const link = await p.getByTestId('studio-link').inputValue();
  const q = await page(); await q.goto(link); await q.waitForFunction(() => document.querySelector('[data-testid=studio-rival]')?.value, null, { timeout: 30000 }).catch(() => {});
  check('a link brings back what the file is compared with', (await q.getByTestId('studio-rival').inputValue()) === 'greedy' && /^8 of/.test(await q.locator('[data-testid=studio-scenario] b').innerText()), await q.getByTestId('studio-rival').inputValue());
}

/** The big test on every route, and what can happen beside it: another file, a single run that is still going when the test ends, other routes. */
async function trial() {
  const p = await page(), read = (name) => readFileSync(fileURLToPath(new URL(`../../../coco_lab/coco_lab/templates/${name}.py`, import.meta.url)), 'utf-8');
  await p.goto(`${site}?view=workbench&tab=studio&template=planner_astar`);
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-scenario] b')?.textContent.includes('of'), null, { timeout: 60000 });
  const says = () => p.locator('.rs-buttons [role=status]').first().innerText({ timeout: 200 }).catch(() => ''), done = (s) => Number(/^(\d+) of/.exec(s)?.[1] ?? -1);
  const until = async (n, ms = 90000) => { const seen = [], end = Date.now() + ms; for (;;) { const s = await says(); seen.push(s); if (done(s) >= n || Date.now() > end) return seen; await p.waitForTimeout(60); } };
  const start = p.getByTestId('studio-experiment'), ready = () => p.waitForFunction(() => !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 120000 });
  await start.click(); await until(5);
  await p.getByTestId('studio-template').selectOption('planner_greedy'); await p.waitForTimeout(400);
  check('another file ends the big test of the last one', !(await says()) && await start.isEnabled(), [await says(), await start.isEnabled()]);
  await start.click().catch(() => {}); const seen = (await until(14)).filter(Boolean);
  check('and nothing of it comes into the next one', seen.length > 0 && !seen.some((s) => /stopped/.test(s)) && seen.every((s, i) => !i || done(s) >= done(seen[i - 1])), seen.filter((s, i) => s !== seen[i - 1]).slice(0, 12));

  // a single run beside it, with a method that takes long; then the big test ends. (Which of the two ends first is up to the computer: once more if the run was quicker)
  let going = '', free = 0;
  await p.getByTestId('studio-rival').selectOption('rrt_star');
  for (let k = 0; k < 4 && going !== 'running'; k++) {
    if (k) { await ready(); await start.click(); await until(5); }
    await p.getByTestId('studio-run').click();
    await p.waitForFunction(() => document.querySelector('[data-testid=studio-status-0]')?.dataset.status, null, { timeout: 60000 }).catch(() => {});
    await p.evaluate(() => { window.free = 0; const at = (n) => document.querySelector(`[data-testid=studio-status-${n}]`)?.dataset.status; window.looks = setInterval(() => { if ((at(0) === 'running' || at(1) === 'running') && !document.querySelector('[data-testid=studio-run]').disabled) window.free += 1; }, 15); });
    await p.getByRole('button', { name: 'Stop', exact: true }).click(); await p.getByTestId('wb-summary').waitFor({ timeout: 90000 }).catch(() => {});
    going = await p.evaluate(() => ['0', '1'].map((n) => document.querySelector(`[data-testid=studio-status-${n}]`)?.dataset.status).includes('running') || document.querySelector('[data-testid=studio-run]').textContent === 'Running…' ? 'running' : 'over');
    await p.waitForFunction(() => { const s = document.querySelector('[data-testid=studio-status-1]')?.dataset.status; return s && s !== 'running'; }, null, { timeout: 180000 }).catch(() => {});
    free += await p.evaluate(() => { clearInterval(window.looks); return window.free; });
  }
  check('the end of the big test does not open the page while a run goes on', going === 'running' && free === 0, [going, free]);

  // other routes: the table says whose it is, and its rows still lead to what they show
  await ready(); await p.getByTestId('studio-suite').selectOption('depot-narrow-30'); await p.waitForTimeout(300);
  const whose = await p.getByTestId('wb-whose').innerText().catch(() => '');
  await p.getByTestId('wb-every-run').locator('summary').click();
  const row = p.getByTestId('wb-runs').locator('tbody tr', { hasText: 's004' }).first(), long = Number((await row.locator('td').nth(6).innerText()).replace(',', '')).toFixed(2);
  await row.getByRole('button', { name: 'Watch it' }).click(); await p.waitForFunction(() => { const s = document.querySelector('[data-testid=studio-status-0]')?.dataset.status; return s && s !== 'running'; }, null, { timeout: 120000 }).catch(() => {});
  const shown = [await p.locator('[data-testid=studio-scenario] b').innerText(), await p.getByTestId('studio-suite').inputValue(), await p.locator('[data-testid=studio-results] tbody tr', { hasText: 'Length of the path' }).locator('td').first().innerText().catch(() => '')];
  check('a row of the big test leads to the run it shows, whatever routes are chosen now', /The Proving Ground/.test(whose) && shown[0] === '4 of 50' && shown[1] === 'arena-nav-50' && shown[2] === `${long} m`, [whose, shown, long]);

  // a planner of the reader's own that shows its frontier and no more
  const bring = (name, code) => p.locator('.studio-upload input').setInputFiles({ name, mimeType: 'text/x-python', buffer: Buffer.from(code) });
  const run = async (name, code) => { await ready(); await bring(name, code); await p.waitForTimeout(200); await p.getByTestId('studio-rival').selectOption(''); await ready(); await p.getByTestId('studio-run').click(); await p.waitForFunction(() => { const s = document.querySelector('[data-testid=studio-status-0]')?.dataset.status; return s && s !== 'running'; }, null, { timeout: 120000 }); await ready(); };
  await run('wave.py', "def plan(costmap, start, goal, ctx):\n    for i in range(40):\n        ctx.emit('frontier', x=start.x + .05 * i, y=start.y)\n    return None\n");
  const key = await p.locator('.race-key').innerText();
  check('a frontier is not called a tree', /next to check/.test(key) && !/tree/.test(key), key);
  await run('falls.py', 'def plan(costmap, start, goal, ctx):\n    return 1 / 0\n');
  await bring('large.py', `${read('planner_astar')}\n# ${'x'.repeat(300000)}\n`); await p.waitForTimeout(400);
  const large = await p.getByTestId('studio-guard').innerText().catch(() => '');
  check('a file that is too large is refused aloud, also after a run that failed', /large\.py is over 256 KB/.test(large), large);
  // a controller that finds no safe way for a moment, goes on, and gets stuck much later
  await run('moment.py', 'from coco_lab.api import NoValidControl, Twist\ndef control(state, scan, path, ctx):\n    if 1.0 <= ctx.time < 1.15:\n        raise NoValidControl("too close")\n    return Twist.of(0.0, 0.3)\n');
  const told = await p.getByTestId('studio-guard').innerText({ timeout: 500 }).catch(() => ''), end = await p.getByTestId('studio-status-0').innerText();
  check('a moment without a safe way is not the reason of an end much later', !told && /stuck/i.test(end) && await p.getByRole('button', { name: 'Why did it fail?' }).count() === 1, [told, end]);
}

/** What does not go on: Python does not load, one sandbox of the big test does not, and a loop hides in what the file gives back. */
async function stops() {
  const p = await page(), start = p.getByTestId('studio-experiment'), run = p.getByTestId('studio-run'), guard = () => p.getByTestId('studio-guard').innerText({ timeout: 500 }).catch(() => '');
  let which = () => true, asked = 0;   // which of the loads of Python fail
  await p.route('**/pyodide.mjs*', (r) => { asked += 1; return which(asked) ? r.abort() : r.continue(); });
  await p.goto(`${site}?view=workbench&tab=studio&template=planner_astar`);
  const ready = () => p.waitForFunction(() => document.querySelector('[data-testid=studio-run]')?.disabled === false, null, { timeout: 120000 }).then(() => true, () => false);
  await ready(); await start.click(); await p.getByTestId('studio-guard').waitFor({ timeout: 60000 }).catch(() => {});
  check('without a connection the page says that Python did not start, and can be used again', /Python did not start. Look at your connection/.test(await guard()) && await run.isEnabled() && await start.isEnabled(), [await guard(), await run.isEnabled(), await start.isEnabled()]);
  which = (n) => n === first + 3;   // the page's own, the big test's first, and then one of its others
  const first = asked; await start.click();
  const done = () => p.locator('.rs-buttons [role=status]').first().innerText({ timeout: 200 }).then((t) => Number(/^(\d+) of/.exec(t)?.[1] ?? -1), () => -1);
  const end = Date.now() + 120000; while (await done() < 10 && Date.now() < end) await p.waitForTimeout(100);
  const far = await done(), told = await guard();
  await p.getByRole('button', { name: 'Stop', exact: true }).click(); await p.getByTestId('wb-summary').waitFor({ timeout: 90000 }).catch(() => {});
  check('it starts once the connection is back, and one sandbox that does not is no matter', far >= 10 && !told && await start.isEnabled() && !/stopped/.test(await p.locator('.rs-buttons').first().innerText()), [far, told, asked - first, await start.isEnabled()]);
  which = () => false;
  await p.locator('.studio-upload input').setInputFiles({ name: 'hides.py', mimeType: 'text/x-python', buffer: Buffer.from('class T:\n    @property\n    def linear(self):\n        while True:\n            pass\ndef control(state, scan, path, ctx):\n    return T()\n') });
  await p.waitForTimeout(300); await ready(); await run.click();
  const over = await p.waitForFunction(() => /longer than 5 s/.test(document.querySelector('main').innerText), null, { timeout: 60000 }).then(() => true, () => false);
  check('a loop in what the file gives back is stopped after 5 s, too', over && await ready(), await p.getByTestId('studio-status-0').innerText().catch(() => 'nothing'));
}

const IN = '<inertial><mass value="1"/><inertia ixx="0.001" iyy="0.001" izz="0.001" ixy="0" ixz="0" iyz="0"/></inertial>';
const part = (name, more = '') => `<link name="${name}">${IN}<visual><geometry><box size="0.2 0.1 0.05"/></geometry>${more}</visual></link>`;
const joint = (name, a, c, more = '') => `<joint name="${name}" type="revolute"><origin xyz="0 0 0.1"/><parent link="${a}"/><child link="${c}"/><axis xyz="0 0 1"/><limit lower="0.5" upper="1.5" effort="1" velocity="1"/>${more}</joint>`;
const OTHER = ['<?xml version="1.0"?>', '<robot name="other">', part('a', '<material name="red"><color rgba="0.8 0.1 0.1 1"/></material>'), part('b', '<material name="red"/>'), part('c'), joint('j1', 'a', 'b'), joint('j2', 'b', 'c'), '</robot>'].join('\n');

async function build() {
  const p = await page();
  await p.goto(`${site}?view=urdf`);
  await p.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.shownLinks > 0, null, { timeout: 60000 });
  const says = () => p.locator('.ur-says').innerText(), state = () => p.evaluate(() => ({ shown: window.__cocoUrdf.shownLinks, found: window.__cocoUrdf.findings.map((f) => [f.level, f.line]), colours: window.__cocoUrdf.materials() }));
  await p.getByTestId('urdf-try-wheels').click(); await p.waitForTimeout(500);
  check('bigger wheels say that the controller has to know', /7\.5 cm.*wheel_radius.*1\.28 times as far/s.test(await says()), await says());
  await p.getByTestId('urdf-try-arm').click(); await p.waitForTimeout(500);
  check('a longer arm says what was done', /5 cm further out/.test(await says()), await says());
  await snap(p, 'arm');
  // another robot, put over COCO's in the file itself
  await p.locator('[data-testid=urdf-editor] .cm-content').click(); await p.keyboard.press('ControlOrMeta+a');
  await p.evaluate((t) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('[data-testid=urdf-editor] .cm-content').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, OTHER);
  await p.waitForFunction(() => window.__cocoUrdf.shownLinks === 3, null, { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(300);
  const put = async (text) => { await p.evaluate((t) => window.__cocoUrdf.setText(t), text); await p.waitForTimeout(500); return state(); }, s = await state();
  check('the sentence about the arm is gone with the arm', !/elbow/.test(await says()), await says());
  check('the other robot has its own name', (await p.getByTestId('urdf-name').innerText()) === 'other, part by part', await p.getByTestId('urdf-name').innerText());
  check('a colour that one part defines colours the others too', Object.entries(s.colours).some(([k, n]) => /cc1a1a/.test(k) && n === 2), s.colours);
  await snap(p, 'other');
  const letters = await put(OTHER.replace('<visual>', '<visual><origin xyz="a b c"/>'));
  check('letters where numbers belong are a mistake on their line', JSON.stringify(letters.found) === '[["error",3]]' && /mistake on line 3/.test(await says()), [letters, await says()]);
  const heavy = await put(OTHER.replace('ixx="0.001" iyy="0.001" izz="0.001" ixy="0" ixz="0" iyz="0"', 'ixx="1" iyy="2" izz="2" ixy="0" ixz="0" iyz="1"'));
  check('an inertia no body has is said, and the robot stays in sight', heavy.shown === 3 && JSON.stringify(heavy.found) === '[["error",3]]' && /simulator could not take/.test(await says()), [heavy, await says()]);
  const follower = await put(OTHER.replace('</joint>\n</robot>', '<mimic joint="nobody"/></joint>\n</robot>'));
  // the right finger of the Robotiq 85, as its makers wrote it: it follows the left one the other way, past its own limits
  const pair = OTHER.replace('</joint>\n</robot>', '<mimic joint="j1" multiplier="-1"/></joint>\n</robot>');
  const both = await put(pair), at = await p.evaluate(() => { window.__cocoUrdf.setJoint('j1', 1.2); const q = window.__cocoUrdf.poses().c.slice(3); return 2 * Math.atan2(q[2], q[3]); });
  check('a joint that follows another moves with it, past its own limits, and that is said', Math.abs(at) < 1e-6 && both.shown === 3 && /beyond its own limits/.test(await p.evaluate(() => window.__cocoUrdf.findings.map((f) => f.message).join())), [at, both]);
  await p.getByTestId('urdf-file').setInputFiles({ name: 'gltf.urdf', mimeType: 'application/xml', buffer: Buffer.from(`<robot name="gltf"><link name="a">${IN}<visual><geometry><mesh filename="package://r/a.gltf"/></geometry></visual><collision><geometry><sphere radius="0.1"/></geometry></collision></link></robot>`) });
  await p.waitForFunction(() => /Its shapes are/.test(document.querySelector('.ur-says')?.textContent ?? ''), null, { timeout: 8000 }).catch(() => {});
  check('shapes of a kind that is not read are named', /Its shapes are \.gltf files, and this page reads \.stl, \.dae and \.obj/.test(await says()), await says());
  check('a joint that follows a missing one is a warning, and the robot is drawn', follower.shown === 3 && JSON.stringify(follower.found) === '[["warning",7]]' && !/could not be drawn/.test(await says()), [follower, await says()]);
}

/** The robots of the student: what cannot be drawn or read is said, and the rest is drawn where ROS has it. */
async function robots() {
  const p = await page(), bot = (joint, more = '', b = IN) => `<?xml version="1.0"?>\n<robot name="my bot">\n<link name="a">${IN}</link>\n<link name="b">${b}</link>\n<joint name="j" type="revolute"><parent link="a"/><child link="b"/><axis xyz="0 0 1"/>${joint}</joint>\n${more}</robot>\n`;
  const LIM = '<limit lower="-3.14" upper="3.14" effort="1" velocity="1"/>', AT = '<origin xyz="0.25 0 0"/>', text = (s) => new TextEncoder().encode(s), zip = (files) => Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === 'string' ? text(v) : v]))));
  await p.goto(`${site}?view=urdf`);
  await p.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.shownLinks > 0, null, { timeout: 60000 });
  const open = async (name, what) => { const before = await p.evaluate(() => window.__cocoUrdf.text); await p.getByTestId('urdf-file').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: typeof what === 'string' ? Buffer.from(what) : what }); await p.waitForFunction((b) => window.__cocoUrdf.text !== b, before, { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(350); };
  /** asks until it is so, for a while: on a busy computer a file takes longer to be opened */
  const soon = async (ask, ok) => { for (let k = 0; ; k++) { const v = await ask(); if (ok(v) || k > 40) return v; await p.waitForTimeout(150); } };
  const says = () => p.locator('.ur-says').innerText(), found = () => p.getByTestId('urdf-findings').innerText({ timeout: 500 }).catch(() => ''), at = () => p.evaluate(() => window.__cocoUrdf.poses()?.b ?? null), shown = () => p.evaluate(() => window.__cocoUrdf.shownLinks);
  const stands = (q, x) => !!q && Math.abs(q[0] - x) < 1e-6 && q.every(Number.isFinite);

  await p.getByTestId('urdf-try-wheels').click(); await p.waitForTimeout(400);
  const wide = await p.evaluate(() => window.__cocoUrdf.text);
  await open('floating.urdf', bot(`${AT}`).replace('revolute', 'floating'));
  check('a floating joint: the robot is drawn, and it says what Gazebo does with it', stands(await at(), .25) && /Gazebo cannot read a floating joint/.test(await found()), [await at(), await found()]);
  await open('two.urdf', bot(`${AT}<origin xyz="0.5 0 0"/>${LIM}`));
  check('of two origins the first counts, as in ROS', stands(await at(), .25) && /two <origin>/.test(await found()), [await at(), await found()]);
  await open('capital.urdf', bot(`<Origin xyz="0.5 0 0"/>${LIM}`));
  check('an <Origin> with a capital letter moves nothing, as in ROS', stands(await at(), 0) && /<Origin> is not read/.test(await found()), [await at(), await found()]);
  await open('itself.urdf', bot(`${AT}${LIM}<mimic joint="j"/>`));
  check('a joint that follows itself is drawn', stands(await at(), .25) && (await shown()) === 2 && /follows itself/.test(await found()), [await at(), await says(), await found()]);
  await open('blank.urdf', `\n${bot(`${AT}${LIM}`)}`);
  check('an empty first line: drawn, and said', stands(await at(), .25) && /nothing may stand before/.test(await found()), [await at(), await says(), await found()]);

  const mesh = (f) => `${IN}<visual><geometry><mesh filename="${f}"/></geometry></visual>`, three = bot(`${AT}${LIM}`, `<link name="c">${mesh('package://other/meshes/b.obj')}</link>\n<joint name="k" type="fixed"><parent link="a"/><child link="c"/></joint>\n`, mesh('package://other/meshes/a.stl'));
  await open('broken.zip', zip({ 'r/package.xml': '<package><name>my_robot</name></package>', 'r/meshes/a.stl': new Uint8Array(300).fill(7), 'r/meshes/b.obj': 'not a mesh', 'r/urdf/r.urdf': three, 'r/urdf/s.urdf': three }));
  const z = await soon(found, (x) => /another robot/.test(x));
  check('shape files that are here and cannot be read are not called missing', /2 shapes are not drawn, because their files cannot be read: a\.stl, b\.obj/.test(z) && !/not here/.test(z), z);
  check('the package has another name, and the .zip another robot', /in the package "other", and package\.xml calls this one "my_robot"/.test(z) && /another robot, which is not shown: s\.urdf/.test(z), [z, await says()]);
  await open('wrong.urdf', bot('<origin xyz="0 0"/>'));
  check('what was wrong with one robot is not said about the next', !/shape/.test(await soon(found, (x) => /three numbers/.test(x))), await found());

  await open('turns.urdf', bot(`${AT}${LIM}`)); await p.locator('[data-testid=urdf-sliders] summary').click(); await p.getByTestId('urdf-all-j').focus(); await p.keyboard.press('End'); await p.waitForTimeout(200);
  const end = await at();
  check('a slider reaches the end of its joint', !!end && Math.abs(2 * Math.atan2(end[5], end[6]) - 3.14) < 1e-3, end);
  await p.getByTestId('urdf-tab-gazebo').click(); await p.waitForTimeout(200);
  check('the command for Gazebo takes a name with a space', /-file "\$PWD\/my_bot\.gazebo\.urdf"/.test(await p.getByTestId('urdf-gazebo').innerText()), await p.getByTestId('urdf-gazebo').innerText());
  for (const [name, what, re] of [['r.xacro', '<robot/>', /xacro r\.xacro > r\.urdf/], ['r.sdf', '<sdf/>', /Gazebo's own format/], ['r.urdf', Buffer.from([0xff, 0xfe, 60, 0]), /UTF-16.*UTF-8/]]) { await open(name, what); check(`${name === 'r.urdf' ? 'a file in UTF-16' : `a ${name.slice(1)}`} says why it is not read`, re.test(await says()), await says()); }
  await p.getByTestId('urdf-reset').click(); await p.waitForTimeout(400);
  check('back to COCO is back to COCO as it was left', (await p.evaluate(() => window.__cocoUrdf.text)) === wide && /as you left it/.test(await says()), await says());
}

/** The second look at Build: what an engineer and the reviewers ran into on the repaired page. */
async function second() {
  const p = await page();
  await p.goto(`${site}?view=urdf`);
  await p.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.shownLinks > 0, null, { timeout: 60000 });
  const says = () => p.locator('.ur-says').innerText(), text = () => p.evaluate(() => window.__cocoUrdf.text), poses = () => p.evaluate(() => window.__cocoUrdf.poses()), put = async (t) => { await p.evaluate((x) => window.__cocoUrdf.setText(x), t); await p.waitForTimeout(500); };
  const open = async (name, what) => { const before = await text(); await p.getByTestId('urdf-file').setInputFiles({ name, mimeType: 'application/xml', buffer: Buffer.from(what) }); await p.waitForFunction((b) => window.__cocoUrdf.text !== b, before, { timeout: 4000 }).catch(() => {}); await p.waitForTimeout(500); };
  /** points of the picture in the green of collision shapes */
  const green = () => p.evaluate(async () => { const img = new Image(); img.src = window.__cocoUrdf.png(); await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > d[i] + 40 && d[i + 2] > d[i] + 40) n++; return n; });
  const wheels = async () => { const t = await text(), q = await poses(), r = [...t.matchAll(/<cylinder[^>]*radius="([\d.]+)"/g)].slice(0, 4).map((m) => Number(m[1])); return ['wheel1', 'wheel2', 'wheel3', 'wheel4'].map((w, i) => [r[i], +(q[w][2] - q.base_footprint[2] - r[i]).toFixed(5)]); };
  const coco = await text();
  await put(coco.replaceAll('radius="0.0585"', 'radius="0.03"')); await p.getByTestId('urdf-try-wheels').click(); await p.waitForTimeout(500);
  let w = await wheels();
  check('bigger wheels after a change by hand: all four are as large as the page says, and touch the floor', w.every(([r, b]) => r === .075 && Math.abs(b) < 1e-4) && /still stand on the floor/.test(await says()), [w, await says()]);
  await put(coco.replace('radius="0.0585"', 'radius="0.07"')); await p.getByTestId('urdf-try-wheels').click(); await p.waitForTimeout(500);
  w = await wheels(); check('and when only one was changed', w.every(([r, b]) => r === .075 && Math.abs(b) < 1e-4), w);
  await put(coco); await p.getByTestId('urdf-try-arm').click(); await p.waitForTimeout(400);
  check('COCO’s longer arm: a piece of 26 g', /piece of 26 g/.test(await says()), await says());
  await put(coco.replace(/(<link name="m_link2">[\s\S]*?<mass value=")[\d.]+/, '$11')); await p.getByTestId('urdf-try-arm').click(); await p.waitForTimeout(400);
  check('the piece in a heavier arm is heavier, and that is said', /piece of 3[23]0 g/.test(await says()), await says());
  await put(coco); const plain = await green();
  const bare = `<robot name="bare"><link name="a">${IN}<collision><geometry><box size="0.3 0.3 0.3"/></geometry></collision></link></robot>`;
  await put(bare); const box = p.getByTestId('urdf-layer-collision'), on = [await box.isChecked(), await green()];
  await p.getByTestId('urdf-reset').click(); await p.waitForTimeout(600);
  check('collision shapes that stand in for a robot are gone with it', on[0] && on[1] > 500 && !(await box.isChecked()) && Math.abs((await green()) - plain) < 200, [plain, on, await box.isChecked(), await green()]);
  await open('wrong.urdf', '<robot name="wrong"><link name="a"><visual><geometry><box size="1 1"/></geometry></visual></link></robot>');
  check('a file with a mistake: COCO does not stand in for that robot', Object.keys(await poses()).length === 0 && /mistake on line 1/.test(await says()) && !/as it was before/.test(await says()), [Object.keys(await poses()).length, await says()]);
  const two = (axis) => `<robot name="two"><link name="a">${IN}</link><link name="b">${IN}<visual><geometry><box size="0.3 0.3 0.3"/></geometry></visual></link><joint name="j" type="revolute"><origin xyz="0.25 0 0"/><parent link="a"/><child link="b"/>${axis}<limit lower="-1" upper="1" effort="1" velocity="1"/></joint></robot>`;
  await open('space.urdf', two('<axis xyz=" 0 0 1"/>')); await p.evaluate(() => window.__cocoUrdf.setJoint('j', .5));
  const q = (await poses()).b;
  check('a space before an axis: the part turns where ROS has it', !!q && q.every(Number.isFinite) && Math.abs(q[0] - .25) < 1e-6 && Math.abs(2 * Math.atan2(q[5], q[6]) - .5) < 1e-6, q);
  await open('prefix.urdf', two('<axis xyz="0 0 1"/>').replace('</robot>', '<my:note/></robot>'));
  check('a prefix that nobody declared: the robot is drawn, and it is said', (await poses()).b?.[0] === .25 && /my:note/.test(await p.getByTestId('urdf-findings').innerText().catch(() => '')), [await poses(), await says()]);
  await open('names.urdf', two('<axis xyz="0 0 1"/>').replace('joint name="j"', 'joint name="b"'));
  await p.getByTestId('urdf-tab-gazebo').click(); await p.waitForTimeout(200);
  const gz = await p.getByTestId('urdf-gazebo').innerText();
  check('no copy for a robot that Gazebo refuses', /Gazebo refuses this robot as it is: see line 1/.test(gz) && !/Download/.test(gz), gz);
}

const parts = { method, build, student, trial, stops, second, robots }, only = rest.includes('--only') ? rest[rest.indexOf('--only') + 1].split(',') : Object.keys(parts);
// three pages at a time: more would only wait for each other, on a small computer above all
const queue = [...only], lane = async () => { for (let k; (k = queue.shift());) await parts[k]().catch((e) => check(`the check of "${k}" itself ran to its end`, false, String(e).slice(0, 400))); };
await Promise.all([lane(), lane(), lane()]);
check('no error on the pages', !errors.length, errors);
await b.close();
const ok = found.every((f) => f.ok);
writeFileSync(out, JSON.stringify({ site, when: new Date().toISOString(), ok, found }, null, 1));
console.log(`${found.filter((f) => f.ok).length} of ${found.length} right, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(ok ? 0 : 1);
