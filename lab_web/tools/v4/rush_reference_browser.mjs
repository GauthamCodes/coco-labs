// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// Replay the committed M6 reference inputs in the browser's "Dodge the forklifts" (Rush Hour until V9).
// --startup-only: a model that does not start offers Start again, and then the drive begins by itself.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { begin } from '../v10/begin.mjs';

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
    const retry = page.getByRole('button', { name: 'Start again' });
    await retry.waitFor({ timeout: 30000 });
    await page.evaluate(() => window.dispatchEvent(new Event('release-test-boot')));
    await retry.click();
  }
  if (startup) {
    await page.waitForFunction(() => window.__cocoGame?.tick?.game?.rush?.order?.length === 2, null, { timeout: 120000 });
    assert.deepEqual(errors, []);
    await writeFile(join(out, 'rush-startup.json'), JSON.stringify({ site, recoveredFromStall: true, errors }, null, 2) + '\n');
  } else {
    await verifyReference();
  }
} finally {
  await browser.close();
}

async function verifyReference() {
  await page.waitForFunction(() => !!window.__cocoGame?.session, null, { timeout: 120000 });   // before its first tick: the drive begins by itself
  await page.evaluate(inputs => {
    const session = window.__cocoGame.session;
    session.waits = false;   // (a round waits for its driver; the reference's first input comes at a tick of its own)
    session.presentHook = tick => {
      const next = inputs.filter(row => row.tick === tick.tick).map(({ tick: _, ...row }) => row);
      if (next.length) session.send(next);
    };
  }, reference.record.inputs);
  await begin(page);
  const over = page.getByTestId('round-over');
  await over.waitFor({ timeout: 420000 });
  const words = await over.getByRole('status').innerText();
  const card = reference.result.scorecard;
  assert.ok(words.includes(`Delivered in ${card.time.toFixed(0)} seconds.`), words);
  assert.ok(words.includes(card.contacts === 0 ? 'COCO did not bump into anything.' : `COCO bumped into something ${card.contacts === 1 ? 'once' : card.contacts === 2 ? 'twice' : `${card.contacts} times`}.`), words);
  assert.deepEqual(errors, []);
  const links = await over.locator('a').evaluateAll(elements => elements.map(a => a.getAttribute('href')));
  assert.ok(links.some(url => url.includes('lesson=replan-or-repair')));
  await page.screenshot({ path: join(out, 'rush-complete.jpg') });
  await writeFile(join(out, 'rush-complete.json'), `${JSON.stringify({ words, links, errors, reference: card }, null, 2)}\n`);
}
