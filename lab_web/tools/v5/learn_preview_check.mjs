// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/learn_preview_check.mjs SITE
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
    console.log('The prediction works before the course download. The full lesson and glossary work after it.');
  } finally {
    allowCourse();
  }
} finally {
  await browser.close();
}
