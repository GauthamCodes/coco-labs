// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/learn_preview_check.mjs SITE
// Learn on a slow connection: while course.json is on its way, the first lesson is there from top to bottom (V9), and in
// the next one the question can be answered (V5). The rest waits, says so, and keeps the answer.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const [site] = process.argv.slice(2);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let allowCourse;
  const courseGate = new Promise(resolve => { allowCourse = resolve; });
  await page.route('**/generated/course.json', async route => {
    await courseGate;
    await route.continue();
  });
  try {
    await page.goto(site + '?view=learn&lesson=astar-vs-dijkstra&intent=learn');
    await page.getByRole('radio', { name: /Neither/i }).click();
    assert.match(await page.getByTestId('verdict').innerText(), /Yes/);
    for (const step of ['observe', 'explain', 'try', 'ros2']) await page.locator(`[data-testid=lesson-step][data-step=${step}]`).waitFor();
    await page.getByTestId('next').click();
    await page.getByRole('heading', { name: 'Write A*\'s heuristic' }).waitFor();
    await page.getByRole('radio', { name: 'Dijkstra\'s algorithm' }).click();
    const verdict = await page.getByTestId('verdict').innerText();
    assert.match(verdict, /Yes/);
    await page.getByTestId('next').click();
    await page.getByRole('status').getByText('Loading the course…').waitFor();
    allowCourse();
    await page.getByTestId('lesson-step').getByRole('heading', { name: 'Observe' }).waitFor();
    await page.getByTestId('step-predict').click();
    assert.equal(await page.getByTestId('verdict').innerText(), verdict);
    await page.getByRole('link', { name: 'Glossary' }).click();
    await page.getByTestId('glossary').waitFor();
    assert.deepEqual(errors, []);
    console.log('The first lesson and the next one\'s question work before the course download. The rest and the glossary work after it.');
  } finally {
    allowCourse();
  }
} finally {
  await browser.close();
}
