// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/offline_download_check.mjs SITE OUTPUT
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [site, out] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const report = { site, pass: false };
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const holdWasm = [];
  await page.route('**/generated/pyodide/pyodide.asm.wasm', route =>
    new Promise(resolve => holdWasm.push(() => { void route.abort().catch(() => {}); resolve(); })));
  let workerScriptRequested = false;
  context.on('request', request => {
    if (new URL(request.url()).pathname.endsWith('/sw.js')) workerScriptRequested = true;
  });
  await page.goto(site);
  await page.getByTestId('intent-play').click();
  await page.getByTestId('g1-loading').waitFor({ timeout: 60000 });
  await page.waitForTimeout(17000);
  assert.ok(holdWasm.length > 0, 'The boot must be waiting for WebAssembly');
  assert.equal(workerScriptRequested, false);
  assert.equal(await page.evaluate(async () => !!await navigator.serviceWorker.getRegistration()), false);

  await page.goBack();
  await page.getByTestId('intent-concepts').waitFor();
  holdWasm.forEach(release => release());
  await page.unroute('**/generated/pyodide/pyodide.asm.wasm');
  await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 120000 });
  assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state), 'activated');
  report.pass = true;
} finally {
  writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
  await browser.close();
}
