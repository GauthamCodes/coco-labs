// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * R2.3-R2.8: the Algorithm Studio end to end in a real browser, and its screenshots.
 *
 *   node tools/r2/studio_check.mjs SITE OUT_DIR [--screens-only]
 *
 * Desktop (1440x900): the A* starter on one Depot route (status, the same result twice, the search drawn, how the
 * code behaved), RViz's colours; beside the built-in A*; the pure-pursuit starter; "Get it as a ROS 2 package" (a zip
 * with the user's file unchanged); a link opened in a fresh context (the code shown, nothing run before consent); the
 * Leaderboard; a Learn lesson's link. Then the emulated Nothing Phone (1) in landscape and portrait: no sideways
 * scroll, Run reachable, the starter runs. Screenshots in OUT_DIR.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
const screensOnly = rest.includes('--screens-only');
const T = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'coco_lab', 'coco_lab', 'templates');
mkdirSync(out, { recursive: true });
const report = { site, when: new Date().toISOString(), steps: [], pass: false };
let failed = 0;
const step = (name, ok, extra = {}) => { report.steps.push({ name, ok, ...extra }); console.log(ok ? 'ok  ' : 'FAIL', name, JSON.stringify(extra).slice(0, 220)); if (!ok) failed += 1; };
const browser = await chromium.launch();

async function waitRun(page, timeout = 300000) {
  const t0 = Date.now();
  for (;;) {
    if (Date.now() - t0 > timeout) return 'hung';
    const all = await page.locator('[data-testid^=studio-status-]').evaluateAll((cells) => cells.map((c) => c.dataset.status));
    if (!all.length) { if (await page.locator('[data-testid=studio-guard]').count()) return `guard: ${await page.locator('[data-testid=studio-guard]').innerText()}`; }
    else if (!all.includes('running') && await page.locator('[data-testid=studio-run]').innerText() !== 'Running…') return all.join(' | ');
    await page.waitForTimeout(300);
  }
}
async function upload(page, file, text) {
  await page.locator('.studio-upload input').setInputFiles({ name: file, mimeType: 'text/x-python', buffer: Buffer.from(text) });
  await page.waitForTimeout(300);
}

try {
  const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 }, acceptDownloads: true,
    permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${site}?view=workbench&tab=studio`);
  await page.locator('[data-testid=studio-editor] .cm-content').waitFor({ timeout: 120000 });
  await page.screenshot({ path: join(out, 'desktop-studio-start.png') });
  if (!screensOnly) {
    // a Depot scenario with the A* starter
    await upload(page, 'planner_astar.py', readFileSync(join(T, 'planner_astar.py'), 'utf8'));
    await page.locator('[data-testid=studio-suite]').selectOption('depot-nav-100');
    await page.waitForFunction(() => !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 120000 });
    await page.locator('[data-testid=studio-run]').click();
    let st = await waitRun(page);
    const same = await page.locator('[data-testid=studio-det-0]').getAttribute('data-same');
    const says = await page.locator('[data-testid=studio-says-0]').innerText();
    const drawn = Number(await page.locator('.race-bar input').getAttribute('max'));
    step('A* starter on depot-nav-100, route 1: found, the same twice, its search drawn', st === 'found' && same === 'true' && /It checked [1-9][\d,]* squares/.test(says) && drawn > 1000, { st, same, says, drawn });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: join(out, 'desktop-studio-planner.png') });
    await page.getByRole('button', { name: 'RViz’s colours' }).click();
    await page.waitForTimeout(800);
    await page.screenshot({ path: join(out, 'desktop-studio-planner-rviz.png') });
    await page.getByRole('button', { name: 'COCO Lab’s colours' }).click();
    await page.locator('[data-testid=studio-validation] > summary').click();
    const val = await page.locator('[data-testid=studio-validation]').innerText();
    step('how the code behaved: rules broken, speeds cut, calls and their time with the device', /broke the rules\s+0/.test(val) && /ms each/.test(val) && /Measured on/.test(val), { val: val.slice(0, 200) });
    // beside the built-in A*
    await page.locator('[data-testid=studio-rival]').selectOption('astar');
    await page.locator('[data-testid=studio-run]').click();
    st = await waitRun(page);
    step('yours beside the built-in A* on the same route', st === 'found | found', { st });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: join(out, 'desktop-studio-compare.png') });
    // a controller: frames and candidates drawn
    await upload(page, 'controller_pure_pursuit.py', readFileSync(join(T, 'controller_pure_pursuit.py'), 'utf8'));
    await page.waitForFunction(() => document.querySelector('[data-testid=studio-kind]')?.dataset.kind === 'controller' && !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 120000 });
    await page.locator('[data-testid=studio-run]').click();
    st = await waitRun(page, 600000);
    step('pure pursuit on a route: an outcome, drawn step by step', /^(succeeded|failed_to_make_progress|no_valid_control|timeout)$/.test(st) && Number(await page.locator('.race-bar input').getAttribute('max')) > 10, { st });
    await page.screenshot({ path: join(out, 'desktop-studio-controller.png') });
    // ROS 2 export
    const dl = page.waitForEvent('download');
    await page.locator('[data-testid=studio-ros2]').click();
    const file = await dl;
    const zp = join(out, 'export.zip');
    await file.saveAs(zp);
    const zip = readFileSync(zp);
    step('Get it as a ROS 2 package: a zip holding the user file unchanged', file.suggestedFilename() === 'coco_user_controller_pure_pursuit.zip'
      && zip.includes(Buffer.from('coco_user_controller_pure_pursuit/coco_user_controller_pure_pursuit/algorithm.py')), { name: file.suggestedFilename(), bytes: zip.length });
    // a share link, opened elsewhere: shown, not run
    await page.locator('[data-testid=studio-share]').click();
    const link = await page.locator('[data-testid=studio-link]').inputValue();
    const ctx2 = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });
    const p2 = await ctx2.newPage();
    const requests = [];
    p2.on('request', (r) => requests.push(r.url()));
    await p2.goto(link);
    await p2.locator('[data-testid=studio-consent]').waitFor({ timeout: 60000 });
    await p2.locator('[data-testid=studio-editor] .cm-content').waitFor();
    let shown = '';   // the editor draws only the lines in view: read on, as a visitor would
    for (let page = 0; page < 8 && !/def control/.test(shown); page++) {
      shown += await p2.locator('[data-testid=studio-editor] .cm-content').innerText();
      await p2.locator('[data-testid=studio-editor] .cm-scroller').evaluate((e) => e.scrollBy(0, e.clientHeight)); await p2.waitForTimeout(150);
    }
    const runButtons = await p2.locator('[data-testid=studio-run]').count();
    const sandboxBooted = requests.some((u) => /sandbox\.worker/.test(u));
    step('a code link: the code is shown, there is no Run button, nothing ran before consent', /def control/.test(shown) && runButtons === 0 && !sandboxBooted, { chars: link.length, runButtons, sandboxBooted });
    await p2.screenshot({ path: join(out, 'desktop-studio-link-consent.png') });
    await p2.locator('[data-testid=studio-consent-run]').click();
    st = await waitRun(p2, 600000);
    step('after "Run this code": it runs, and the notice is gone', /^(succeeded|failed_to_make_progress|no_valid_control|timeout)$/.test(st) && await p2.locator('[data-testid=studio-consent]').count() === 0, { st });
    await ctx2.close();
    step('no page errors', errors.length === 0, { errors: errors.slice(0, 3) });
  }
  for (const [tab, name] of [['leaderboard', 'leaderboard'], ['studio&template=teach_heuristic', 'studio-teach']]) {
    await page.goto(`${site}?view=workbench&tab=${tab}`);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: join(out, `desktop-${name}.png`), fullPage: tab === 'leaderboard' });
  }
  // V9: what passes in Learn goes on to the Studio, with the reader's own code
  await page.goto(`${site}?view=learn&lesson=write-the-heuristic`);
  await page.locator('.cm-content').waitFor({ timeout: 60000 });
  await page.screenshot({ path: join(out, 'desktop-learn.png'), fullPage: true });
  const course = await (await fetch(new URL('generated/course.json', site))).json();
  await page.locator('.cm-content').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(course.exercises[course.modules.flatMap((m) => m.lessons).find((l) => l.id === 'write-the-heuristic').try].solution_code);
  await page.getByTestId('check').click();
  await page.getByTestId('write-to-research').click({ timeout: 120000 });
  await page.locator('[data-testid=studio-editor] .cm-content').waitFor({ timeout: 60000 });
  step('Learn: the code of a lesson opens in the Studio', /def heuristic|def h\b|heuristic/.test(await page.locator('[data-testid=studio-editor] .cm-content').innerText()));
  await ctx.close();
  // the emulated Nothing Phone (1): landscape and portrait
  for (const landscape of [true, false]) {
    const pc = await browser.newContext({ ...nothingPhone1(landscape), serviceWorkers: 'block' });
    const pp = await pc.newPage();
    await pp.goto(`${site}?view=workbench&tab=studio`);
    await pp.locator('[data-testid=studio-editor] .cm-content').waitFor({ timeout: 120000 });
    const tag = landscape ? 'phone-landscape' : 'phone-portrait';
    const runBox = await pp.locator('[data-testid=studio-run]').boundingBox();
    const width = await pp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    step(`${tag} (emulated): Run in the first screen, no sideways scroll`, !!runBox && runBox.y + runBox.height <= await pp.evaluate(() => window.innerHeight) && width <= 1, { runBox, overflow: width });
    await pp.screenshot({ path: join(out, `${tag}-studio.png`) });
    if (landscape && !screensOnly) {
      await pp.locator('[data-testid=studio-run]').click();
      const st = await waitRun(pp);
      // after Run the reader is taken to the floor (Gautham, 2026-11-06: the view comes first)
      const view = await pp.locator('.st-view').boundingBox(), inner = await pp.evaluate(() => window.innerHeight);
      step('phone landscape (emulated): the A* starter runs, and the floor is on the screen', st === 'found' && !!view && view.y > -view.height && view.y < inner * .6, { st, view, inner });
      await pp.screenshot({ path: join(out, `${tag}-studio-run.png`) });
    }
    await pp.goto(`${site}?view=workbench&tab=leaderboard`);
    await pp.waitForTimeout(2500);
    await pp.screenshot({ path: join(out, `${tag}-leaderboard.png`) });
    await pp.goto(`${site}?view=learn`);
    await pp.waitForTimeout(2500);
    await pp.screenshot({ path: join(out, `${tag}-learn.png`) });
    await pc.close();
  }
} finally {
  await browser.close();
}
report.pass = failed === 0;
writeFileSync(join(out, 'studio_check.json'), JSON.stringify(report, null, 1) + '\n');
console.log(report.pass ? 'STUDIO CHECK PASS' : `STUDIO CHECK: ${failed} problem(s)`);
process.exit(report.pass ? 0 : 1);
