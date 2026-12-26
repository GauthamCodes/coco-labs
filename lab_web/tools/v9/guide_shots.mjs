// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * The pictures in docs/guide and in the README, 1280 x 800, from a site that runs (V10: laser on from the start, colours from the data).
 *
 *   node tools/v9/guide_shots.mjs SITE [--only drive,studio]     writes docs/guide/img/*.jpg
 *
 * img/live.jpg is public/guide/codespace/drive.webp as a JPEG (tools/v9/live_shots.mjs, from COCO's real stack).
 */
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';
import { answerLesson } from './answer_lesson.mjs';
import { begin } from '../v10/begin.mjs';

const site = process.argv[2], only = process.argv.includes('--only') ? process.argv.at(-1).split(',') : null;
const out = fileURLToPath(new URL('../../../docs/guide/img/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch(launchOptions()); let failed = 0;
async function shot(name, open) {
  if (only && !only.includes(name)) return;
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 160)));
  try { await open(page); await page.mouse.move(2, 2); await page.evaluate(() => document.activeElement?.blur()); await page.waitForTimeout(400); await page.screenshot({ path: `${out}${name}.jpg`, type: 'jpeg', quality: 82 }); if (errors.length) throw new Error(errors.join('; ')); console.log(name, 'ok'); } catch (e) { failed++; console.log(name, 'FAILED', String(e).split('\n')[0]); }
  await context.close();
}
const drive = async (p) => {
  await p.goto(`${site}?view=play&game=free&world=depot&seed=1`);
  await begin(p);
  await p.waitForFunction(() => (window.__cocoGame?.tick?.tick ?? 0) > 8, null, { timeout: 60000 });
};
/** Sends COCO to a place ahead and to the left of where it stands, as a visitor does. */
const send = async (p, ahead, left) => {
  await p.getByTestId('hud-primary').click(); await p.getByTestId('tactical-map').waitFor();
  const [x, y] = await p.evaluate(([ahead, left]) => {
    const { session: { client: { world: w } }, tick: { pose: [px, py, th] } } = window.__cocoGame, c = document.querySelector('[data-testid=tactical-map] canvas').getBoundingClientRect();
    const mpp = Math.max(w.width * w.resolution / c.width, w.height * w.resolution / c.height), gx = px + ahead * Math.cos(th) - left * Math.sin(th), gy = py + ahead * Math.sin(th) + left * Math.cos(th);
    return [c.x + c.width / 2 + (gx - w.origin[0] - w.width * w.resolution / 2) / mpp, c.y + c.height / 2 - (gy - w.origin[1] - w.height * w.resolution / 2) / mpp];
  }, [ahead, left]);
  await p.mouse.click(x, y); await p.getByTestId('tactical-map').waitFor({ state: 'detached' }); await p.getByTestId('hud-primary').click();
  await p.waitForFunction(() => window.__cocoGame.tick.v > 0.1, null, { timeout: 30000 });
};
await shot('drive', async (p) => { await drive(p); await send(p, 6, 3); await p.waitForTimeout(2500); });
await shot('nodes', async (p) => { await drive(p); await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.press('KeyP'); await p.getByTestId('g2-graph').waitFor(); await p.waitForTimeout(1200); await p.keyboard.up('KeyW'); });
await shot('searches', async (p) => {   // Research's first screen: the two searches over the cut-open hall, at their end
  await p.emulateMedia({ reducedMotion: 'reduce' }); await p.goto(`${site}research/`); await p.locator('[data-testid=search-hall][data-ready]').waitFor({ timeout: 60000 });
  await p.evaluate(() => { const b = document.querySelector('[data-testid=search-hall]').getBoundingClientRect(); window.scrollTo(0, b.top + scrollY + b.height / 2 - innerHeight / 2); }); await p.waitForTimeout(600);
});
await shot('laser', async (p) => { await p.goto(`${site}learn/laser/`); await p.waitForFunction(() => { const i = document.querySelector('.lesson-open img'); return i?.complete && i.naturalWidth > 0; }, null, { timeout: 30000 }); await p.waitForTimeout(600); });
await shot('chapter', async (p) => {
  await p.goto(`${site}learn/astar-vs-dijkstra/`); await p.getByTestId('option-0').waitFor(); await answerLesson(p, /^Neither/); await p.locator('#watch').evaluate((e) => e.scrollIntoView());
  await p.locator('#watch').getByRole('slider').first().waitFor({ timeout: 60000 }); await p.waitForTimeout(6000);
});
await shot('experiment', async (p) => {
  await p.goto(`${site}?view=workbench&tab=experiments`); await p.locator('.wb-runbar button[type=submit]').click(); await p.getByTestId('wb-digest').waitFor({ timeout: 240000 });
  await p.locator('.wb-results').evaluate((e) => e.scrollIntoView());
});
await shot('studio', async (p) => {
  await p.goto(`${site}?view=workbench&tab=studio`); await p.locator('[data-testid="studio-run"]:not([disabled])').click({ timeout: 120000 });
  await p.waitForFunction(() => document.querySelector('.st-view .race-bar button')?.textContent === 'Play again', null, { timeout: 120000 });
});
await shot('world', async (p) => {
  await p.goto(`${site}?view=workbench&tab=editor`); await p.waitForSelector('[data-testid=r5-check][data-ok]', { timeout: 120000 });
  await p.getByRole('button', { name: /warehouse aisle/ }).click().catch(() => {}); await p.waitForTimeout(1500);
});
await browser.close(); process.exit(failed ? 1 : 0);
