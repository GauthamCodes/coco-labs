// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v9/learn_check.mjs SITE OUTPUT [--only two-wheels,write,…] [--jobs N]
/**
 * Learn, read as a reader reads it: every chapter on a desktop, on the emulated phone held sideways (by touch) and
 * upright. The question first, with the rest of the page behind it; then the thing each part asks the reader to do,
 * and what the page says to that. What a chapter needs is on its own page: the course's download is kept away from all
 * of them. Then one exercise in Python, old links, the contents page's memory, and the pages about the book.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { answerLesson } from './answer_lesson.mjs';
import { CHAPTERS, moved } from '../../src/lesson/chapters.ts';   // plain types only: Node reads it as it is

const [site, output, ...rest] = process.argv.slice(2);
const option = (name) => { const i = rest.indexOf('--' + name); return i < 0 ? null : rest[i + 1]; };
const only = option('only')?.split(',') ?? null, jobs = Number(option('jobs') ?? 4);
const SIZES = { desktop: { viewport: { width: 1280, height: 840 } }, landscape: nothingPhone1(true), portrait: nothingPhone1() };

const slide = (id, value) => (p) => p.getByTestId('slider-' + id).fill(String(value));
const press = (id) => (p) => p.getByTestId(id).click();
/** From the start of a recording to its end. Whoever asked for less motion sees the end at once, so the words may be the same after it. */
const end = (part) => Object.assign(async (p) => { const line = p.locator(`#${part}`).getByTestId('replay-line'); await line.press('Home'); await line.press('End'); }, { same: true });
/** Tested on trips the reader can't see: ten seconds of Python, and the same on every size, so it is done on one. */
const onTrips = (part, set) => Object.assign(async (p) => { await set(p); const here = p.locator('#' + part); await here.getByTestId('check').click(); await here.getByTestId('check-result').waitFor({ timeout: 120000 }); }, { once: true });
/** A square of a grid, counted from the left and from the bottom. */
const square = (part, columns, rows, column, row) => async (p) => {
  const plan = p.locator(`#${part} .grid-touch`), box = await plan.boundingBox();
  await plan.click({ position: { x: (box.width * (column + 0.5)) / columns, y: (box.height * (rows - row - 0.5)) / rows } });
};

/**
 * V10: a thumb that scrolls the page and happens to land on a slider moves the page, not the slider. With a real touch, which only Chromium's own protocol can make:
 * a browser moves the slider at once, and takes it back only because the page asks for that (src/design/sliders.ts).
 */
const past = (id) => async (p) => {
  const slider = p.getByTestId('slider-' + id), at = () => slider.evaluate((e) => ({ value: e.value, top: Math.round(e.getBoundingClientRect().top) })), cdp = await p.context().newCDPSession(p);
  await slider.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  const box = await slider.boundingBox(), x = box.x + box.width * 0.2, y = box.y + box.height / 2, before = await at(), touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  await touch('touchStart', [{ x, y }]);
  for (let k = 1; k <= 12; k++) { await touch('touchMove', [{ x: x + k / 4, y: y - k * 10 }]); await p.waitForTimeout(16); }
  await touch('touchEnd', []);
  await p.waitForFunction(([id, top]) => Math.abs(document.querySelector(`[data-testid=slider-${id}]`).getBoundingClientRect().top - top) > 40, [id, before.top], { timeout: 5000 });
  assert.equal((await at()).value, before.value, `scrolling past the slider ${id} moved it`);
};

/** For each chapter: the right answer to its question, and what to do in which part, with what the page then says. */
const READ = {
  'two-wheels': { answer: 1, do: [
    ['watch', 'the right wheels slowest', slide('right', -10), /turns right/], ['watch', 'both the same', async (p) => { await slide('left', 20)(p); await slide('right', 20)(p); }, /straight ahead/],
    ['park', 'the first mark', async (p) => { await slide('park-left', 30)(p); await slide('park-right', 18)(p); await press('park-go')(p); }, /cm/]] },
  laser: { answer: 0, do: [
    ['watch', 'turn COCO', slide('heading', 90), /90°/], ['watch', 'lose beams', slide('dropout', 75), /75%/], ['why', 'the last beam', (p) => p.locator('#why').getByTestId('slider-beam').press('End'), /lost|m\b/]] },
  'chicken-and-egg': { answer: 1, do: [
    ['watch', 'to the end', end('watch'), /You were right/], ['why', 'a beam ends here', (p) => p.getByRole('button', { name: 'A beam ends here' }).click(), /70%/],
    ['explore', 'COCO’s own rule', (p) => p.getByRole('button', { name: 'Let COCO do it' }).click(), /100%/]] },
  'drift-and-kidnap': { answer: 1, do: [
    ['watch', 'to the end', end('watch'), /You were right/], ['find', 'turn the scan', slide('turn', 90), /90°/]] },
  'astar-vs-dijkstra': { choose: /Neither/i, do: [
    ['hand', 'the wrong square, and then the rest', async (p) => { await p.getByTestId('by-hand').waitFor(); await p.locator('#hand .grid-touch button').nth(3 * 9).click(); await p.getByText('Not that one.').waitFor(); await press('hand-rest')(p); }, /There it is\.\s+The cheapest path: 7\.8 steps\. It took 13 squares/],
    ['bolder', 'a guess three times too large', onTrips('bolder', slide('heuristic_weight', 3)), /does not pass|passes/],
    ['draw', 'a wall', square('draw', 16, 10, 8, 2), /RRT/], ['draw', 'another method', press('method-rrt'), /chosen: RRT/]] },
  'why-paths-keep-distance': { answer: 1, do: [
    ['watch', 'to the end', end('watch'), /You were right/], ['tune', 'three more trips', onTrips('tune', slide('cost_weight', 3)), /It (passes|does not pass)/],
    ['mud', 'straight through', square('mud', 16, 10, 12, 1), /52% more than needed/], ['mud', 'the cheapest', press('mud-best'), /chosen: Hide the cheapest/]] },
  'what-controllers-optimise': { answer: 1, do: [
    ['aim', 'far ahead', (p) => p.getByTestId('slider-ahead').press('End'), /1\.5|2/], ['dwa', 'a crate', press('crate-crate'), /crate/i], ['watch', 'another method', (p) => p.getByRole('button', { name: 'Show MPPI on the left' }).click(), /MPPI/],
    ['pid', 'brake', async (p) => { await slide('kp', 8)(p); await slide('kd', 5)(p); }, /Done|s\b/]] },
  'replan-or-repair': { answer: 2, do: [
    ['watch', 'to the end', end('watch'), /You were right/], ['block', 'a crate on the path', square('block', 32, 20, 27, 15), /times the work|squares/], ['block', 'the repair', press('search-again'), /chosen: Search again/]] },
  'stop-wins': { answer: 2, do: [
    ['watch', 'only the forklift gives way', press('rule-forklift'), /forklift/i], ['why', 'STOP', (p) => p.getByTestId('switch').getByRole('switch').last().click(), /STOP/],
    ['touch', 'the first touch', async (p) => { await slide('tick', 80)(p); await p.locator('#touch').getByTestId('check').click(); }, /That is the moment/]] },
  'which-bay-first': { answer: 2, do: [
    ['watch', 'an order', async (p) => { for (const bay of [3, 2, 1, 4]) await press('bay-' + bay)(p); }, /on average/], ['why', 'a look in vain', (p) => p.locator('#why .miss li button').nth(2).click(), /After 1 look in vain/]] },
  grasping: { answer: 1, do: [
    ['watch', 'a bottle', press('item-plastic_bottle'), /magnet/], ['watch', 'too far by 4 mm', async (p) => { await press('item-canister')(p); await slide('offset', 4)(p); }, /mm/], ['watch', 'in the right place', async (p) => { await slide('offset', 0)(p); await p.locator('[data-testid=grasp-go]:not([aria-disabled])').click(); }, /Pick(ing)? it up/]] },
  fleet: { answer: 1, do: [
    ['watch', 'to the end', end('watch'), /You were right/], ['watch', 'four robots, planned together', async (p) => { await press('robots-4')(p); await press('plan-cbs')(p); }, /chosen: Four\b[^]*chosen: All together/]] },
  'read-a-recording': { answer: 1, do: [
    ['watch', 'the moment', async (p) => { await p.locator('#watch').getByTestId('tick-slider').fill('113'); await p.locator('#watch').getByTestId('check').click(); }, /That is the moment/],
    ['cases', 'carried away', async (p) => { await slide('recording-time', 19)(p); await press('mark')(p); await press('reason-carried')(p); }, /had been put down/]] },
  'topics-and-frames': { answer: 1, do: [
    ['watch', 'the next program', press('station-next'), /AMCL/], ['why', 'another frame', press('frame-odom'), /odom/], ['again', 'one more question', press('again-1'), /That’s the one/]] },
};
assert.deepEqual(Object.keys(READ), CHAPTERS.map((c) => c.id), 'every chapter is read');

const browser = await chromium.launch(launchOptions());
const report = { site, results: [] };
/** What a part of the page says, to the eye and to a screen reader, and which of its buttons are pressed. */
const READER = () => { window.__said = (part) => { const all = (what) => [...document.getElementById(part).querySelectorAll(what)]; return [document.getElementById(part).innerText, ...all('[aria-label], [aria-valuetext]').map((e) => e.getAttribute('aria-valuetext') ?? e.getAttribute('aria-label')), ...all('[aria-pressed=true]').map((e) => 'chosen: ' + e.innerText)].join('\n'); }; };
const said = (page, part) => page.evaluate((id) => window.__said(id), part);
const ready = (page, part) => page.waitForFunction((id) => ![...document.getElementById(id).querySelectorAll('[data-model]')].some((e) => !e.hasAttribute('data-ready')), part, { timeout: 90000 });

/** One page in a browser of its own; what went wrong is in the report. */
async function visit(name, size, work, more = {}) {
  const context = await browser.newContext({ ...SIZES[size], reducedMotion: 'reduce', serviceWorkers: 'block', ...more }), page = await context.newPage();
  const errors = [], result = { name, size, done: [] }, started = performance.now();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(READER);
  try {
    await work(page, result);
    // not innerWidth: on a phone it grows with a page that is too wide
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), 0, 'wider than the screen');
    assert.deepEqual(errors, []);
    result.pass = true;
  } catch (error) {
    Object.assign(result, { pass: false, error: String(error).slice(0, 900), errors });
    console.error('FAIL', name, size, 'after:', result.done.at(-1) ?? 'opening it', '\n', String(error).slice(0, 900));
  } finally {
    await context.close().catch(() => {});   // the browser may be gone already
    result.seconds = Math.round((performance.now() - started) / 100) / 10;
    report.results.push(result);
    writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  }
  if (result.pass) console.log('ok  ', name, size, `${result.seconds} s:`, result.done.map((d) => d.what ?? d).join('; '));
}

const chapter = (info) => async (page, result) => {
  const { answer, choose, do: steps } = READ[info.id];
  await page.route('**/generated/course.json', (route) => { result.course = true; return route.abort(); });
  await page.goto(`${site}?view=learn&lesson=${info.id}`);
  await page.getByRole('heading', { level: 1, name: info.title }).waitFor();
  assert.equal(await page.getByTestId('lesson-step').count(), 1, 'the question comes first, and the rest after it');
  if (choose) assert.match(await answerLesson(page, choose), /You were right/);
  else {
    await page.getByTestId('option-' + answer).click();
    assert.equal(await page.getByTestId('verdict').filter({ hasText: 'You were right' }).count(), 0, 'the answer comes when it has been seen');
    await page.locator('#question').getByRole('link').click();
  }
  assert.deepEqual(await page.locator('.lesson section[id]').evaluateAll((els) => els.map((e) => e.id)), info.parts.map((p) => p.id), 'every part is on the page, in its order');
  result.done.push('the question');
  for (const [part, what, act, says] of steps) {
    if (act.once && result.size !== 'desktop') continue;
    await page.locator(`#${part}`).scrollIntoViewIfNeeded();
    await ready(page, part);
    const before = await said(page, part);
    await act(page);
    if (!act.same) await page.waitForFunction(({ id, old }) => window.__said(id) !== old, { id: part, old: before }, { timeout: 60000 });
    await ready(page, part);
    await page.waitForFunction(({ id, source, flags }) => new RegExp(source, flags).test(window.__said(id)), { id: part, source: says.source, flags: says.flags }, { timeout: 60000 })
      .catch(async () => { throw new Error(`${part}, ${what}: ${says} is not in “${(await said(page, part)).replace(/\s+/g, ' ').slice(0, 700)}”`); });
    result.done.push(rest.includes('--say') ? { what, says: (await said(page, part)).replace(/\s+/g, ' ') } : what);
  }
  if (info.id === 'two-wheels' && result.size !== 'desktop') { await past('right')(page); result.done.push('a thumb scrolls past a slider'); }
  assert.equal(result.course, undefined, 'a chapter does not wait for the course’s download');
};

const tasks = [];
for (const info of CHAPTERS) for (const size of Object.keys(SIZES)) tasks.push([info.id, size, chapter(info)]);

/** Every older address opens a chapter at its part, with the rest of the page open. */
tasks.push(['old links', 'desktop', async (page, result) => {
  for (const old of ['?view=concepts&topic=planning', '?view=algorithms&step=controller', '?view=learn&module=costmaps', '?view=learn&lesson=read-a-recording&step=explain', '?view=concepts']) {
    await page.goto(site + old);
    const want = new URLSearchParams((moved(new URLSearchParams(old)) ?? old).replace(/#.*/, '')), id = want.get('lesson');
    if (id) await page.getByTestId('lesson').and(page.locator(`[data-lesson=${id}]`)).waitFor(); else await page.getByRole('heading', { level: 1, name: 'How a robot finds its way' }).waitFor();
    const { hash, pathname } = new URL(page.url()), part = old.includes('step=explain') ? 'why' : hash.slice(1);
    if (!old.includes('step=explain')) assert.ok(pathname.endsWith(id ? `/learn/${id}/` : '/learn/'), `${old} shows ${pathname}, not the address worth copying`);
    if (part) await page.waitForFunction((at) => document.activeElement?.id === `lesson-${at}`, part);
    result.done.push(`${old} → ${id ?? 'the contents'}${part ? ` #${part}` : ''}`);
  }
  // an old puzzle, with the answer somebody sent along (docs/v2/data/m3/m36/links.json)
  const sent = JSON.parse(readFileSync(new URL('../../../docs/v2/data/m3/m36/links.json', import.meta.url), 'utf8')).rows.find((r) => r.challenge === 'next-node' && r.level === 'u-trap');
  await page.goto(site + sent.link.slice(sent.link.indexOf('?')));
  await page.locator('#hand').getByText(`They named the next ten squares of a longer search, and ${sent.score.value} were right.`).waitFor({ timeout: 60000 });
  result.done.push('an old puzzle’s answer');
}]);

tasks.push(['contents', 'landscape', async (page, result) => {
  await page.goto(`${site}?view=learn`);
  assert.equal(await page.getByTestId(/^lesson-/).count() >= CHAPTERS.length, true);
  await page.getByRole('link', { name: 'Start with chapter 1' }).click();
  await page.getByTestId('option-0').click();
  await page.goto(`${site}?view=learn`);
  await page.getByRole('link', { name: 'Carry on with chapter 1' }).waitFor();
  result.done.push('it remembers where the reader is');
  await page.goto(`${site}?view=learn&page=glossary`);
  assert.ok(await page.locator('[data-testid=glossary] dt').count() || await page.locator('[data-testid=glossary] dt').first().waitFor().then(() => true));
  result.done.push('the glossary');
}]);

/** V10: the model does not load. The words about that stand where the floor was, and the methods beside them can still be pressed. */
tasks.push(['no model', 'desktop', async (page, result) => {
  await page.route(/pyodide/, (route) => route.abort());
  await page.goto(`${site}learn/astar-vs-dijkstra/#draw`);
  await page.getByTestId('own-walls').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => { const f = document.querySelector('[data-testid=own-walls]').parentElement.querySelector('figure'); return f && !f.querySelector('canvas'); }, null, { timeout: 60000 });
  await page.getByTestId('method-dijkstra').click();
  await page.waitForTimeout(500);
  await page.getByRole('heading', { level: 1, name: 'Two ways to find a path' }).waitFor({ timeout: 3000 });
  result.done.push('another method can be chosen while the model is not there');
}]);

/** V10: a second link in the same tab, which a browser does not load again: it differs only behind the # */
tasks.push(['two links', 'desktop', async (page, result) => {
  const link = async (name) => {
    await page.goto(`${site}?view=learn&page=teacher`);
    await page.locator('input[placeholder=Robots]').fill(name);
    await page.locator('[data-testid^=pick-]').first().check();
    await page.getByTestId('make-assignment').click();
    return page.waitForFunction(() => [...document.querySelectorAll('input, textarea, a, code')].map((e) => e.value ?? e.href ?? e.textContent).find((t) => /#assign=/.test(t ?? ''))).then((h) => h.jsonValue());
  };
  const [monday, friday] = [await link('Monday class'), await link('Friday class')];
  await page.goto(site + monday.slice(monday.indexOf('?')));
  await page.getByRole('heading', { level: 1, name: 'Monday class' }).waitFor();
  await page.evaluate((hash) => { window.location.hash = hash; }, friday.slice(friday.indexOf('#')));
  await page.getByRole('heading', { level: 1, name: 'Friday class' }).waitFor({ timeout: 5000 });
  result.done.push('the second assignment shows itself');
}]);

/** V10: in the tool for one's own method every checked square has the colour its legend gives it, also when the second method took longer than the first */
tasks.push(['colours of a run', 'desktop', async (page, result) => {
  await page.goto(`${site}?view=workbench&tab=studio`);
  await page.getByTestId('studio-run').waitFor({ timeout: 60000 });
  const rival = page.getByTestId('studio-rival'); if (await rival.inputValue().catch(() => '') !== 'dijkstra') await rival.selectOption('dijkstra');
  await page.getByTestId('studio-run').click();
  await page.waitForFunction(() => document.querySelectorAll('.st-view canvas').length > 1 && document.querySelector('.st-view .race-bar button')?.textContent === 'Play again', null, { timeout: 120000 });
  await page.waitForTimeout(700);
  const floors = () => page.evaluate(() => [...document.querySelectorAll('.st-view canvas')].map((c) => c.toDataURL())), end = await floors();
  await page.locator('.st-view input[type=range]').focus(); await page.keyboard.press('Home'); await page.waitForTimeout(250); await page.keyboard.press('End'); await page.waitForTimeout(500);
  assert.deepEqual((await floors()).map((c, i) => c === end[i]), end.map(() => true), 'the same moment, drawn anew, has other colours');
  result.done.push('both methods are on the scale of the legend');
}]);

/** One exercise in Python: the file it starts with does not pass, the course's own answer does, and both are kept. */
tasks.push(['write', 'desktop', async (page, result) => {
  const id = 'goal-tolerance', course = await (await fetch(new URL('generated/course.json', site))).json();
  const answer = course.exercises[course.modules.flatMap((m) => m.lessons).find((l) => l.id === id).try].solution_code;
  await page.goto(`${site}?view=learn&lesson=${id}`);
  const code = page.locator('.cm-content'), verdict = page.getByTestId('check-result').getByTestId('verdict');
  await code.waitFor({ timeout: 60000 });
  await page.getByTestId('check').click();
  await verdict.waitFor({ timeout: 120000 });
  assert.equal(await verdict.getAttribute('data-passed'), 'false');
  result.done.push('the starting file does not pass');
  await code.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Delete');
  await page.keyboard.insertText(answer);
  await page.getByTestId('check').click();
  await page.locator('[data-testid=check-result] [data-testid=verdict][data-passed=true]').waitFor({ timeout: 120000 });
  result.done.push('the course’s own answer passes');
  await page.reload();
  await code.waitFor({ timeout: 60000 });
  assert.ok((await code.innerText()).includes(answer.trim().split('\n').at(-1).trim()), 'the code is still there after a reload');
  result.done.push('the code is still there after a reload');
}]);

try {
  const queue = tasks.filter(([name]) => !only || only.includes(name));
  assert.ok(queue.length, 'nothing to do');
  await Promise.all(Array.from({ length: jobs }, async () => { for (let task; (task = queue.shift());) await visit(...task); }));
} finally {
  await browser.close();
}
const failed = report.results.filter((r) => !r.pass);
console.log(`${report.results.length - failed.length} of ${report.results.length} pass`);
if (failed.length) process.exitCode = 1;
