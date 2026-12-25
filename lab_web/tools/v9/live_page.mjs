// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9: how the tools that connect Drive to ROS 2 read the page and find their way in it. Shared, so a change of the page is one change here. */

/** What the page's one label stands for: MODEL ("Browser model"), or LIVE ("Live ROS 2") once COCO's ROS 2 software is what moves. Empty before the drive has begun. */
export const label = (page) => page.evaluate(() => document.querySelector('[data-testid="evidence-badge"]')?.dataset.evidence ?? '');
export const waitForLabel = (page, word, timeout) =>
  page.waitForFunction((w) => document.querySelector('[data-testid="evidence-badge"]')?.dataset.evidence === w, word, { timeout }).then(() => true, () => false);

/** What the page last said to the visitor: the passing message under the picture. */
export const message = (page) => page.evaluate(() => document.querySelector('[data-testid="play-message"]')?.textContent?.trim() ?? '');

/** Pause, then the page that connects to ROS 2; while LIVE it disconnects and puts robots into Gazebo. */
export async function openConnection(page) {
  if (await page.getByTestId('r5-live-sheet').isVisible()) return;   // it opens by itself when a connection fails, and from an &live=1 link
  if (!await page.getByTestId('g1-pause-menu').isVisible()) await page.getByTestId('g1-pause').click();
  await page.getByTestId('r5-menu-live').click();
  await page.getByTestId('r5-live-sheet').waitFor();
}

/** On that page: a stack on this computer. Its part is folded away unless the link asked for it (&live=1). */
export async function connectOwn(page, code, url) {
  await openConnection(page);
  if (!await page.getByTestId('r5-live-code').isVisible()) await page.getByTestId('r5-live-docker').click();
  if (url) await page.getByTestId('r5-live-url').fill(url);
  await page.getByTestId('r5-live-code').fill(code);
  await page.getByTestId('r5-live-connect').click();
}

/** How far down the picture (at its middle) the floor `metres` ahead of COCO is. Asked of the page, because where the camera stands is its business. */
export async function floorAhead(page, [x, y], metres) {
  const at = await page.evaluate(([cx, cy, far]) => {
    for (let py = innerHeight - 20; py > 0; py -= 5) { const q = window.__cocoGame.renderer.pick(innerWidth / 2, py); if (q && Math.hypot(q[0] - cx, q[1] - cy) > far) return py; }
    return null;
  }, [x, y, metres]);
  if (at === null) throw new Error(`no floor ${metres} m ahead of COCO in the picture`);
  return at;
}

/** The line at the top while a Codespace starts, in the page's words (test/v9_tools.test.ts holds them to the page's own). */
export const STAGES = {
  'GitHub gets the computer ready': 'creating', 'COCO’s software starts': 'container', 'Gazebo, the simulator, starts': 'gazebo', 'Nav2, which finds the way, starts': 'nav2', 'Connected': 'connected',
};
export const stageOf = (page) => page.evaluate((stages) => stages[document.querySelector('[data-testid="v8-wait-note"] b')?.textContent ?? ''] ?? null, STAGES);
