import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '../../v5-home/lab_web/node_modules/playwright/index.mjs';
import { nothingPhone1 } from '../../v5-home/lab_web/tools/phone/nothing-phone-1.mjs';
// V5.5: G1_GPU is required; each persona record names and checks its renderer.
import { checkedRenderer, launchAudit, machine } from '../../v5-home/lab_web/tools/v5/audit_browser.mjs';

const site = 'https://gauthamcodes.github.io/coco-labs/';
const out = new URL('./personas/', import.meta.url).pathname;
const [selected = '', chosen = ''] = process.argv.slice(2);
const profiles = { desktop: { viewport: { width: 1280, height: 900 } }, landscape: nothingPhone1(true), portrait: nothingPhone1(false) };
const all = ['play', 'explorer', 'builder', 'starter', 'world', 'research', 'quick'];
const { browser, audit } = await launchAudit(chromium);
mkdirSync(out, { recursive: true });

for (const [size, opts] of Object.entries(profiles)) {
  if (chosen && chosen !== size) continue;
  for (const task of all) {
    if (selected && !selected.split(',').includes(task)) continue;
    if (task === 'quick' && size === 'desktop') continue;
    const c = await browser.newContext(opts);
    const p = await c.newPage();
    // V5.5: record every large Pyodide/runtime download, to separate the CDN's share from the app's (as intent_paths.mjs)
    const downloads = [];
    c.on('request', q => { if (/pyodide\.asm\.wasm|python_stdlib\.zip|\.whl$/.test(q.url())) downloads.push({ url: q.url().split('/').pop(), start: performance.now() }); });
    c.on('requestfinished', q => { const d = downloads.find(x => x.end === undefined && q.url().endsWith(x.url)); if (d) d.end = performance.now(); });
    p.setDefaultTimeout(15000);
    const prefix = size + '-' + task;
    const r = { site, size, task, browser: browser.version(), gpu: audit.gpu, profile: opts, started: new Date().toISOString(), actions: [], errors: [], failures: [] };
    p.on('pageerror', e => r.errors.push(e.message));
    p.on('response', response => { if (response.status() >= 400) r.failures.push([response.status(), response.url()]); });
    const test = id => p.getByTestId(id);
    const start = performance.now();
    const elapsed = () => +((performance.now() - start) / 1000).toFixed(3);
    const mark = action => r.actions.push({ action, seconds: elapsed() });
    const waypoint = (key) => { r[key] = elapsed(); console.log(prefix, key, r[key]); };
    const click = async (item, action) => { await item.click(); mark(action); };
    const shot = (label = 'result') => p.screenshot({ path: join(out, prefix + '-' + label + '.jpg'), quality: 75, timeout: 5000 });
    const download = async (button, label) => {
      const event = p.waitForEvent('download', { timeout: 120000 });
      await click(button, label);
      const file = await event;
      const fileName = file.suggestedFilename();
      assert.equal(await file.failure(), null);
      waypoint('downloadCompleteSeconds');
      await file.saveAs(join(out, prefix + '-' + fileName));
      return fileName;
    };
    const state = () => p.evaluate(() => {
      const t = window.__cocoGame?.tick;
      return t ? { pose: t.pose, speed: t.v, source: t.source, tick: t.tick } : null;
    });
    try {
      await p.goto(site, { waitUntil: 'domcontentloaded' });
      r.build = await p.locator('meta[name=coco-build]').getAttribute('content');
      assert.equal(r.build, readFileSync(new URL('./exact-build', import.meta.url), 'utf8').trim(), 'Live build changed during the audit');
      if (task === 'play') {
        await click(test('intent-play'), 'Drive COCO');
        await p.locator('[data-testid=g1-play]:not([disabled])').waitFor({ timeout: 120000 });
        waypoint('playEnabledSeconds');
        await click(test(size === 'portrait' ? 'g1-rotate-portrait' : 'g1-play'), size === 'portrait' ? 'Play in portrait' : 'PLAY');
        await test('objective').waitFor();
        waypoint('firstGoalSeconds');
        await p.waitForFunction(() => !!window.__cocoGame?.tick?.pose);
        r.beforeDrive = await state();
        r.tutorialBefore = (await test('g1-tutorial').innerText().catch(() => '')).trim();
        let stop;
        if (size === 'desktop') {
          await p.keyboard.down('KeyW');
          stop = () => p.keyboard.up('KeyW');
          mark('Hold W');
        } else {
          const cdp = await c.newCDPSession(p);
          const { width, height } = p.viewportSize();
          const x = Math.round(width * 0.25);
          const y = Math.round(height * 0.68);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 52 }] });
          stop = () => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          mark('Drag left-side joystick forward');
        }
        await p.waitForFunction(([x, y]) => {
          const t = window.__cocoGame?.tick;
          return t?.pose && Math.hypot(t.pose[0] - x, t.pose[1] - y) > 0.05 && Math.abs(t.v) > 0.05;
        }, r.beforeDrive.pose);
        waypoint('movingSeconds');
        r.moving = await state();
        r.movingTelemetry = await test('g2-telemetry').innerText();
        r.stopBox = await test('hud-stop').boundingBox();
        r.stopHit = await test('hud-stop').evaluate(el => {
          const b = el.getBoundingClientRect();
          return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2));
        });
        await click(test('hud-stop'), 'Press visible STOP while drive input held');
        await p.waitForFunction(() => {
          const t = window.__cocoGame?.tick;
          return t?.source === 'stop' && Math.abs(t.v) <= 0.005;
        });
        waypoint('stoppedSeconds');
        r.stopped = await state();
        await stop();
        await p.waitForTimeout(2000);
        r.after2s = await state();
        r.stopDriftM = Math.hypot(r.stopped.pose[0] - r.after2s.pose[0], r.stopped.pose[1] - r.after2s.pose[1]);
        r.stopLabel = await test('hud-release').getAttribute('aria-label');
        r.hud = await p.evaluate(() => {
          const entries = {};
          for (const id of ['objective', 'g1-pause', 'r5-live-button', 'g2-panels-button', 'speed', 'mode-chip', 'hud-autonomy', 'hud-camera', 'g2-telemetry', 'g2-rosout']) {
            const e = document.querySelector('[data-testid="' + id + '"]');
            if (!e) continue;
            const b = e.getBoundingClientRect();
            entries[id] = { x: b.x, y: b.y, w: b.width, h: b.height, cw: e.clientWidth, sw: e.scrollWidth, text: e.textContent.trim(), display: getComputedStyle(e).display, overflow: getComputedStyle(e).overflow, visibility: getComputedStyle(e).visibility };
          }
          return entries;
        });
        assert.ok(r.stopHit && r.stopDriftM < 0.02);
        await shot('stopped');
        if (size === 'portrait') {
          await click(test('r5-evidence-chip'), 'Open Play evidence explanation');
          r.playEvidence = await p.locator('.r5-evidence').count() ? await p.locator('.r5-evidence').innerText() : null;
        }
        if (size === 'desktop') {
          await p.waitForTimeout(4500);
          r.tutorialAfter7s = await test('g1-tutorial').innerText().catch(() => '');
          r.tutorialPointerEvents = await test('g1-tutorial').locator('.g1-tut-card').evaluate(el => getComputedStyle(el).pointerEvents).catch(() => null);
          if (await test('g1-tut-next').isVisible()) {
            await click(test('g1-tut-next'), 'Manually advance tutorial');
            r.tutorialAfterNext = await test('g1-tutorial').innerText();
          }
        }
      } else if (task === 'explorer') {
        await click(test('intent-learn'), 'Learn how AI works');
        await click(p.getByRole('radio', { name: /Neither/i }), 'Predict Neither');
        r.prediction = await test('verdict').innerText();
        assert.match(r.prediction, /Yes/);
        waypoint('firstGoalSeconds');
        for (const step of ['Observe', 'Explain', 'Try']) await click(test('next'), step);
        await p.locator('input[type=range]').first().fill('3');
        mark('Set weight to 3');
        await click(test('check'), 'Check my values');
        const verdict = p.locator('[data-testid=verdict][data-passed=true]');
        r.grade = await verdict.innerText({ timeout: 120000 });
        waypoint('gradeSeconds');
        await click(test('next'), 'In real ROS 2');
        r.ros2 = await p.locator('main').innerText().catch(() => p.locator('body').innerText());
        await click(p.getByRole('link', { name: 'My progress', exact: true }), 'My progress');
        const row = test('progress').getByRole('row').filter({ hasText: 'A* against Dijkstra' });
        await row.getByLabel(/^3 of 3 stars/).waitFor();
        r.progress = await row.innerText();
        waypoint('progressSeconds');
        await click(p.getByRole('link', { name: 'Course', exact: true }), 'Course');
        await p.getByText('1 of 20 lessons passed.', { exact: true }).waitFor();
        waypoint('courseSeconds');
        await shot('progress');
        assert.match(r.grade, /16 of 16/);
      } else if (task === 'builder') {
        await click(test('intent-learn'), 'Learn how AI works');
        await click(p.getByRole('link', { name: 'Course', exact: true }), 'Course');
        await click(test('lesson-write-the-heuristic'), "Write A*'s heuristic");
        for (const step of ['Observe', 'Explain', 'Try']) await click(test('next'), step);
        const editable = test('editor').locator('[contenteditable=true]');
        await editable.waitFor();
        const documentedStarter = await editable.innerText();
        assert.match(documentedStarter, /def heuristic\(cell, goal\)/);
        const starter = readFileSync(new URL('../../v5-home/coco_lab/coco_lab/course/files/m1_heuristic_starter.py', import.meta.url), 'utf8');
        const submission = starter.replace(/    return 0(?:\.0)?(?=\n)/, '    return max(dx, dy) + (2 ** 0.5 - 1) * min(dx, dy)');
        assert.notEqual(submission, starter);
        await editable.click();
        await p.keyboard.press('Control+a');
        await p.keyboard.insertText(submission);
        mark('Enter octile distance in heuristic');
        await click(test('check'), 'Check my code');
        r.grade = await p.locator('[data-testid=verdict][data-passed=true]').innerText({ timeout: 120000 });
        waypoint('gradeSeconds');
        r.solution = submission.split('\n').filter(line => /dx, dy =|return max/.test(line)).join('\n');
        assert.match(r.grade, /12 of 12/);
        await shot('grade');
      } else if (task === 'starter') {
        await click(test('intent-develop'), 'Develop with ROS 2');
        r.download = await download(test('studio-ros2'), 'Export as ROS 2 package');
        assert.equal(r.download, 'coco_user_planner_astar.zip');
        await shot('studio');
      } else if (task === 'world') {
        await click(p.getByRole('link', { name: 'Skip to everything' }), 'Skip to everything');
        await click(p.getByRole('link', { name: 'World editor', exact: true }).first(), 'World editor');
        const canvas = test('r5-canvas');
        await canvas.scrollIntoViewIfNeeded();
        await click(test('r5-tool-wall'), 'Select Wall');
        const drag = async (a, b) => {
          await canvas.scrollIntoViewIfNeeded();
          const box = await canvas.boundingBox();
          const startPoint = { x: Math.round(box.x + box.width * a[0]), y: Math.round(box.y + box.height * a[1]) };
          const endPoint = { x: Math.round(box.x + box.width * b[0]), y: Math.round(box.y + box.height * b[1]) };
          if (size === 'desktop') {
            await p.mouse.move(startPoint.x, startPoint.y);
            await p.mouse.down();
            await p.mouse.move(endPoint.x, endPoint.y, { steps: 4 });
            await p.mouse.up();
          } else {
            const cdp = await c.newCDPSession(p);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [startPoint] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [endPoint] });
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
          }
          return { startPoint, endPoint };
        };
        r.wallDrag = await drag([0.32, 0.42], [0.54, 0.42]);
        mark('Draw wall on the map');
        await p.locator('.r5-ed-list li').first().waitFor();
        await click(test('r5-tool-goal'), 'Select Goal');
        await canvas.scrollIntoViewIfNeeded();
        const bounds = await canvas.boundingBox();
        const point = { x: Math.round(bounds.x + bounds.width * 0.65), y: Math.round(bounds.y + bounds.height * 0.67) };
        if (size === 'desktop') await p.mouse.click(point.x, point.y);
        else await p.touchscreen.tap(point.x, point.y);
        mark('Place a goal');
        await test('r5-check').getByText(/every goal is reachable/).waitFor({ timeout: 120000 });
        r.check = await test('r5-check').innerText();
        r.goal = await test('r5-goals').innerText();
        r.download = await download(test('r5-package'), 'Download as ROS 2 package');
        assert.equal(r.download, 'coco_level_editor_my_level.zip');
        await shot('checked');
      } else {
        await click(test('intent-research'), 'Run an experiment');
        const quick = p.getByRole('button', { name: 'Quick · 20 runs', exact: true });
        const benchmark = p.getByRole('button', { name: 'Recorded benchmark · 200 runs', exact: true });
        r.defaultQuick = (await quick.getAttribute('aria-pressed')) === 'true';
        if (task === 'quick') assert.ok(r.defaultQuick);
        else if ((await benchmark.getAttribute('aria-pressed')) !== 'true') await click(benchmark, 'Select Recorded benchmark · 200 runs');
        await click(p.getByRole('button', { name: 'Run this experiment', exact: true }), 'Run A* and Dijkstra');
        r.digest = await test('wb-digest').innerText({ timeout: 600000 });
        waypoint('runCompleteSeconds');
        const digest = /Digest ([0-9a-f]{16})/.exec(r.digest)?.[1];
        assert.ok(digest);
        if (task === 'research') assert.equal(digest, '637199ac68f3e433');
        const response = p.getByTestId('research-answer');
        const expectedRuns = task === 'quick' ? 20 : 200;
        r.counts = await response.getByText(new RegExp('^MODEL · ' + expectedRuns + ' runs')).first().innerText();
        assert.match(r.counts, new RegExp('^MODEL · ' + expectedRuns + ' runs'));
        r.answer = await response.innerText();
        if (task === 'research') {
          await click(p.getByRole('button', { name: 'Copy link', exact: true }), 'Copy link');
          const link = await test('wb-link').inputValue();
          waypoint('linkSeconds');
          r.copyLabel = await p.locator('.wb-copied').innerText();
          try {
            await c.grantPermissions(['clipboard-read'], { origin: new URL(site).origin });
            r.clipboardMatches = await p.evaluate(expected => navigator.clipboard.readText().then(actual => actual === expected), link);
          } catch (error) {
            r.clipboardCheckError = String(error).slice(0, 200);
          }
          r.reproductionLink = new URL(link, site).href;
          r.download = await download(p.getByRole('button', { name: 'Export results (zip)', exact: true }), 'Export results (ZIP)');
          const fresh = await browser.newContext(opts);
          try {
            const rp = await fresh.newPage();
            rp.on('pageerror', e => r.errors.push('Reproduction: ' + e.message));
            await rp.goto(r.reproductionLink, { waitUntil: 'domcontentloaded' });
            mark('Open copied link in a fresh Chromium context');
            r.reproductionBuild = await rp.locator('meta[name=coco-build]').getAttribute('content');
            assert.equal(r.reproductionBuild, r.build, 'Live build changed before reproduction');
            r.reproduction = await rp.getByTestId('wb-link-check').innerText({ timeout: 600000 });
            waypoint('reproductionSeconds');
            assert.match(r.reproduction, new RegExp('Reproduced exactly.*' + digest));
            await rp.screenshot({ path: join(out, prefix + '-reproduced.jpg'), quality: 75, timeout: 5000 });
          } finally { await fresh.close(); }
        }
        await shot('results');
      }
      r.pass = true;
    } catch (error) {
      r.pass = false;
      r.error = String(error).slice(0, 1100);
      r.visibleText = await p.locator('body').innerText({ timeout: 1000 }).then(s => s.slice(0, 3800)).catch(() => null);
      await shot('failed').catch(() => {});
      process.exitCode = 1;
    } finally {
      r.renderer = await checkedRenderer(p).catch(e => 'renderer check failed: ' + String(e).slice(0, 200));
      if (!String(r.renderer).startsWith('ANGLE') || String(r.renderer).includes('SwiftShader') !== (audit.gpu === 'software')) { r.pass = false; process.exitCode = 1; }
      r.machine = machine();
      r.downloads = downloads.map(d => ({ url: d.url, start_s: +((d.start - start) / 1000).toFixed(3), seconds: d.end === undefined ? null : +((d.end - d.start) / 1000).toFixed(3) }));
      r.url = p.url();
      r.ended = new Date().toISOString();
      writeFileSync(join(out, prefix + '.json'), JSON.stringify(r, null, 2) + '\n');
      console.log(prefix, r.pass, r.error ?? elapsed());
      await c.close();
    }
  }
}
await browser.close();
