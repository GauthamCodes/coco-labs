// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// Replay the committed M6 reference inputs in the browser's Rush Hour game.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, mode] = process.argv.slice(2);
const startup = mode === '--startup-only';
await mkdir(out, { recursive: true });
const fixture = new URL('../../../docs/v2/m6/data/games_reference.json', import.meta.url);
const reference = JSON.parse(await readFile(fixture, 'utf8')).runs.find(row => row.name === 'rush_hour_aisle_to_dispatch');
const browser = await chromium.launch({ args: startup
  ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
  : ['--enable-gpu', '--use-angle=gl', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(startup ? nothingPhone1(true) : { viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
try {
  await page.addInitScript(() => localStorage.setItem('coco.prefs.v1.tutorial', 'true'));
  if (startup) await page.addInitScript(() => {
    const ModelWorker = window.Worker;
    let stalled = true;
    window.addEventListener('release-test-boot', () => { stalled = false; });
    window.Worker = class extends ModelWorker {
      postMessage(message, ...args) {
        if (stalled && (message.type === 'boot' || message.type === 'warm')) return;
        super.postMessage(message, ...args);
      }
    };
  });
  await page.goto(`${site}?view=play&game=rush_hour&tier=low`);
  if (startup) {
    const retry = page.getByRole('button', { name: 'Try again' });
    await retry.waitFor({ timeout: 30000 });
    await page.evaluate(() => window.dispatchEvent(new Event('release-test-boot')));
    await retry.click();
  }
  const play = page.locator('[data-testid=g1-play]:not([disabled])');
  await play.waitFor({ timeout: 120000 });
  if (startup) {
    await play.click();
    await page.waitForFunction(() => window.__cocoGame?.tick?.game?.rush?.order?.length === 2);
    assert.deepEqual(errors, []);
    await writeFile(join(out, 'rush-startup.json'), JSON.stringify({ site, recoveredFromStall: true, errors }, null, 2) + '\n');
  } else {
    await verifyReference();
  }
} finally {
  await browser.close();
}

async function verifyReference() {
  const play = page.locator('[data-testid=g1-play]:not([disabled])');
  await page.evaluate(inputs => {
    const session = window.__cocoGame.session;
    session.presentHook = tick => {
      const next = inputs.filter(row => row.tick === tick.tick).map(({ tick: _, ...row }) => row);
      if (next.length) session.send(next);
    };
  }, reference.record.inputs);
  await play.click();
  await page.getByRole('heading', { name: 'What you just saw' }).waitFor({ timeout: 420000 });
  const words = await page.getByText(/You delivered the cargo/).innerText();
  const card = reference.result.scorecard;
  assert.ok(words.includes(`${card.contacts} recorded contacts`));
  assert.ok(words.includes(`${card.time.toFixed(1)} simulated seconds`));
  assert.deepEqual(errors, []);
  const links = await page.locator('.game-debrief a').evaluateAll(elements => elements.map(a => a.getAttribute('href')));
  assert.ok(links.some(url => url.includes('lesson=replan-or-repair')));
  assert.ok(links.some(url => url.includes('question=forklift-contacts')));
  await page.screenshot({ path: join(out, 'rush-complete.jpg') });
  await writeFile(join(out, 'rush-complete.json'), `${JSON.stringify({ words, links, errors, reference: card }, null, 2)}\n`);
}
