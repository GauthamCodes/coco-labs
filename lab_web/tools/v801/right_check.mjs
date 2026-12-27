// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: what "Test your own method" and Build say is so, in a real browser and through the pages' own controls.
 *
 *   node tools/v801/right_check.mjs SITE OUT.json [--shots DIR]
 *
 * Test your own method: a file that empties its map runs first, then COCO's Lazy Theta* on the same route: it must find its path (it "ran into
 * something" until v8.0.1). The number in the table is the number under the picture. The starter A* beside COCO's own says why the two numbers differ.
 * A file can calculate: log10(1000) is 3. Build: what is said about a change goes with the next one, whoever makes it; another robot has its own name;
 * a joint that follows a missing one is a warning, and the robot is drawn; numbers that are none are a mistake on their line.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchOptions } from '../g1/gpu.mjs';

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

const IN = '<inertial><mass value="1"/><inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>';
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
  const heavy = await put(OTHER.replace('ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"', 'ixx="1" iyy="2" izz="2" ixy="0" ixz="0" iyz="1"'));
  check('an inertia no body has is said, and the robot stays in sight', heavy.shown === 3 && JSON.stringify(heavy.found) === '[["error",3]]' && /simulator could not take/.test(await says()), [heavy, await says()]);
  const follower = await put(OTHER.replace('</joint>\n</robot>', '<mimic joint="nobody"/></joint>\n</robot>'));
  // the right finger of the Robotiq 85, as its makers wrote it: it follows the left one the other way, past its own limits
  const pair = OTHER.replace('</joint>\n</robot>', '<mimic joint="j1" multiplier="-1"/></joint>\n</robot>');
  const both = await put(pair), at = await p.evaluate(() => { window.__cocoUrdf.setJoint('j1', 1.2); const q = window.__cocoUrdf.poses().c.slice(3); return 2 * Math.atan2(q[2], q[3]); });
  check('a joint that follows another moves with it, past its own limits, and that is said', Math.abs(at) < 1e-6 && both.shown === 3 && /beyond its own limits/.test(await p.evaluate(() => window.__cocoUrdf.findings.map((f) => f.message).join())), [at, both]);
  await p.getByTestId('urdf-file').setInputFiles({ name: 'gltf.urdf', mimeType: 'application/xml', buffer: Buffer.from(`<robot name="gltf"><link name="a">${IN}<visual><geometry><mesh filename="package://r/a.gltf"/></geometry></visual><collision><geometry><sphere radius="0.1"/></geometry></collision></link></robot>`) });
  await p.waitForFunction(() => window.__cocoUrdf.links.length === 1, null, { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(400);
  check('shapes of a kind that is not read are named', /Its shapes are \.gltf files, and this page reads \.stl, \.dae and \.obj/.test(await says()), await says());
  check('a joint that follows a missing one is a warning, and the robot is drawn', follower.shown === 3 && JSON.stringify(follower.found) === '[["warning",7]]' && !/could not be drawn/.test(await says()), [follower, await says()]);
}

await Promise.all([method(), build()].map((x) => x.catch((e) => check('the check itself ran to its end', false, String(e).slice(0, 400)))));
check('no error on the pages', !errors.length, errors);
await b.close();
const ok = found.every((f) => f.ok);
writeFileSync(out, JSON.stringify({ site, when: new Date().toISOString(), ok, found }, null, 1));
console.log(`${found.filter((f) => f.ok).length} of ${found.length} right, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
process.exit(ok ? 0 : 1);
