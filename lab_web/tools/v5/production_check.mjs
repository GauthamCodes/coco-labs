// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/production_check.mjs SITE OUTPUT [chromium|firefox|webkit]
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import axe from 'axe-core';
import { chromium, firefox, webkit } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, output, only] = process.argv.slice(2);
const pages = JSON.parse(readFileSync(new URL('../../public_pages.json', import.meta.url), 'utf8'));
const report = { site, steps: [], accessibility: [] };
const record = (label, extra = {}) => {
  report.steps.push({ label, ...extra });
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  console.log(label);
};

async function metadata() {
  for (const entry of pages) {
    const url = new URL(entry.path ? entry.path + '/' : '', site);
    const response = await fetch(url);
    assert.ok(response.ok, url.href);
    const html = await response.text();
    assert.ok(html.includes('<meta property="og:title"'), url.href);
    assert.ok(html.includes('<meta property="og:description"'), url.href);
    assert.ok(html.includes('<link rel="canonical"'), url.href);
    const image = html.match(/property="og:image" content="[^"]+\/social\/([^"]+)"/)?.[1];
    assert.ok(image, url.href);
    assert.match((await fetch(new URL('social/' + image, site))).headers.get('content-type') ?? '', /image\/jpeg/);
  }
  assert.match(await (await fetch(new URL('sitemap.xml', site))).text(), /<urlset/);
  const missing = new URL(site).hostname === 'gauthamcodes.github.io' ? 'missing-page-check-30891' : '404.html';
  const response = await fetch(new URL(missing, site));
  if (missing !== '404.html') assert.equal(response.status, 404);
  assert.match(await response.text(), /Return to COCO Lab/);
  record('Metadata, share images, sitemap and missing-page recovery', { pages: pages.length });
}

async function runOffline(browser) {
  const context = await browser.newContext({ ...nothingPhone1(true) });
  const page = await context.newPage();
  try {
    await page.goto(site);
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 120000 });
    const cdp = await context.newCDPSession(page);
    const install = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(install.installabilityErrors, []);
    await context.setOffline(true);
    await page.goto(new URL('concepts/motion/', site).href);
    await page.locator('[data-model-ready="true"]').waitFor({ timeout: 90000 });
    await page.getByRole('slider', { name: 'Right wheel speed' }).press('Home');
    await page.getByText(/the robot turns right/).waitFor();
    await page.goto(site + '?view=learn&lesson=astar-vs-dijkstra');
    await page.getByRole('radio', { name: /Neither/i }).click();
    assert.match(await page.getByTestId('verdict').innerText(), /Yes/);
    await page.goto(site + '?view=play&game=free&world=depot&tier=low');
    await page.locator('[data-testid=g1-play]:enabled').click({ timeout: 90000 });
    await page.getByTestId('objective').waitFor();
    await page.waitForFunction(() => window.__cocoGame?.tick?.pose);
    record('Installable in Chromium and Play, Concepts and Learn work offline after one visit');
  } finally {
    await context.close();
  }
}

async function recovery(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: undefined }); });
    await page.goto(new URL('concepts/motion/', site).href);
    await page.getByText(/This browser cannot run the model/).waitFor();
    await page.getByRole('link', { name: /Open the lesson/ }).click();
    await page.getByRole('heading', { name: /drift/i }).first().waitFor();
    record('A missing Worker falls back to Learn');
  } finally {
    await context.close();
  }
  const noWasm = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await noWasm.newPage();
    await page.addInitScript(() => { Object.defineProperty(window, 'WebAssembly', { value: undefined }); });
    await page.goto(site + '?view=play&game=free&world=depot');
    await page.getByRole('link', { name: 'Open Learn' }).waitFor();
    record('A missing WebAssembly runtime offers Learn and Help');
  } finally {
    await noWasm.close();
  }
  const no3d = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await no3d.newPage();
    await page.addInitScript(() => {
      const canvasContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (type === 'webgl' || type === 'webgl2') return null;
        return canvasContext.call(this, type, options);
      };
    });
    await page.goto(site + '?view=play&game=free&world=depot');
    await page.getByTestId('page-error').getByRole('link', { name: 'Lost & Found' }).waitFor({ timeout: 90000 });
    record('The 3D fallback links to the 2D challenge');
  } finally {
    await no3d.close();
  }
}

async function browserCheck(name, engine) {
  const browser = await engine.launch(name === 'chromium' ? { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] } : {});
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 840 }, serviceWorkers: 'block' });
    await context.addInitScript({ content: axe.source });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const routes = ['', 'play/', 'concepts/motion/', 'learn/', 'research/', 'connect/', 'help/', 'about/', 'privacy/', 'licences/'];
    for (const route of routes) {
      await page.goto(new URL(route, site).href);
      await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 60000 });
      if (route === 'learn/') await page.getByTestId('course-modules').waitFor();
      if (route === 'concepts/motion/') await page.locator('[data-model-ready=true]').waitFor({ timeout: 90000 });
      if (name === 'chromium') {
        const result = await page.evaluate(async () => window.axe.run({
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        }));
        report.accessibility.push({ route, rulesPassed: result.passes.length,
          violations: result.violations.map(v => ({ id: v.id, impact: v.impact, selectors: v.nodes.map(n => n.target) })) });
      }
    }
    await page.goto(new URL('concepts/motion/', site).href);
    await page.locator('[data-model-ready=true]').waitFor({ timeout: 90000 });
    await page.getByRole('slider', { name: 'Right wheel speed' }).press('Home');
    await page.getByText(/the robot turns right/).waitFor();
    await page.keyboard.press('Tab');
    await page.getByRole('button', { name: 'Report a problem' }).click();
    const modal = page.getByRole('dialog', { name: 'Report a problem' });
    await modal.getByRole('textbox').fill('Example edited message');
    assert.equal(new URL(await modal.getByRole('link', { name: /new GitHub issue/ }).getAttribute('href')).searchParams.get('body'),
      'Example edited message');
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, []);
    record('Routes and interaction', { browser: name, version: browser.version(), routes: routes.length });
    await context.close();
    if (name === 'chromium') {
      await runOffline(browser);
      await recovery(browser);
    }
  } finally {
    await browser.close();
  }
}

try {
  await metadata();
  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    if (!only || name === only) await browserCheck(name, engine);
  }
  assert.ok(report.accessibility.every(page => page.violations.length === 0), 'Automated WCAG violations remain');
  report.pass = true;
} catch (error) {
  report.error = String(error);
  report.pass = false;
  process.exitCode = 1;
} finally {
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
}
