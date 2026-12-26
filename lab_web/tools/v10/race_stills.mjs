// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: how the two recorded searches of chapter 5 end, as pictures: the page shows them where the recording does not load. They are the page's own
 * canvases, at the two sizes it draws them in.
 *
 *   node tools/v10/race_stills.mjs SITE      -> public/learn/race_{astar,dijkstra}{,_phone}.webp
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const site = process.argv[2] ?? 'http://127.0.0.1:5199/coco-labs/', browser = await chromium.launch();
for (const [name, width, height, deviceScaleFactor] of [['', 1440, 900, 1.5], ['_phone', 412, 915, 2]]) {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion: 'reduce', ignoreHTTPSErrors: true })).newPage();
  await page.goto(`${site}?view=learn&lesson=astar-vs-dijkstra#watch`);
  await page.locator('#watch .race-pair').scrollIntoViewIfNeeded();
  await page.locator('#watch .race-pair > div:nth-child(2)[data-found]').waitFor({ timeout: 30000 }); await page.waitForTimeout(800);
  const pictures = await page.evaluate(() => Promise.all([...document.querySelectorAll('#watch .race-pair canvas')].map(async (c) => { const b = await new Promise((ok) => c.toBlob(ok, 'image/webp', 0.86)); return [c.width, c.height, btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer())))]; })));
  for (const [i, id] of ['astar', 'dijkstra'].entries()) { const [w, h, data] = pictures[i], out = Buffer.from(data, 'base64'); writeFileSync(new URL(`../../public/learn/race_${id}${name}.webp`, import.meta.url), out); console.log(`race_${id}${name}`, w, 'x', h, Math.round(out.length / 1024), 'KB'); }
}
await browser.close();
