// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/studio_starter.mjs SITE OUT_JSON
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { unzipSync } from 'fflate';

const [site, output] = process.argv.slice(2);
const browser = await chromium.launch();
const errors = [];
async function downloadStarter(fallback) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    let requested = false;
    let sandboxStarted = false;
    page.on('worker', worker => { if (worker.url().startsWith('blob:')) sandboxStarted = true; });
    if (fallback) await page.route('**/generated/studio-starter.json', route => route.abort());
    page.on('request', request => { if (request.url().endsWith('/generated/studio-starter.json')) requested = true; });
    await page.goto(new URL('?view=workbench&tab=studio&intent=develop', site).href);
    const download = page.waitForEvent('download', { timeout: 120000 });
    await page.getByTestId('studio-ros2').click();
    const zip = await download;
    assert.equal(zip.suggestedFilename(), 'coco_user_planner_astar.zip');
    assert.equal(await zip.failure(), null);
    assert.equal(requested, true);
    assert.equal(sandboxStarted, fallback);
    return await readFile(await zip.path());
  } finally {
    await context.close();
  }
}

try {
  const starter = await downloadStarter(false);
  const rebuilt = await downloadStarter(true);
  const files = unzipSync(starter);
  assert.deepEqual(files, unzipSync(rebuilt));
  const source = await readFile(new URL('../../../coco_lab/coco_lab/templates/planner_astar.py', import.meta.url));
  assert.deepEqual(Buffer.from(files['coco_user_planner_astar/coco_user_planner_astar/algorithm.py']), source);
  assert.deepEqual(errors, []);
  const fileHashes = Object.fromEntries(Object.entries(files).map(([name, bytes]) =>
    [name, createHash('sha256').update(bytes).digest('hex')]));
  await writeFile(output, JSON.stringify({ site, bytes: starter.length, fileHashes,
    samePackage: true, fallbackVerified: true, errors }, null, 2) + '\n');
} finally {
  await browser.close();
}
