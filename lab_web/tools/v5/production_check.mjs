// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v5/production_check.mjs SITE OUTPUT [chromium|firefox|webkit]
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import axe from 'axe-core';
import { chromium, firefox, webkit } from 'playwright';
import { nothingPhone1 } from '../phone/nothing-phone-1.mjs';
import { answerLesson } from '../v9/answer_lesson.mjs';
import { begin } from '../v10/begin.mjs';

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
  assert.match(await response.text(), /<title>There is no page here · COCO Lab<\/title>[\s\S]*<meta name="robots" content="noindex">/);
  record('Metadata, share images, sitemap and missing-page recovery', { pages: pages.length });
}

/** An old address of a playground: it opens chapter 1 of Learn at its model, which then does what the sliders say. */
async function turnRight(page) {
  await page.goto(new URL('concepts/motion/', site).href);
  await page.getByRole('heading', { level: 1, name: 'Steering without a steering wheel' }).waitFor();
  const watch = page.locator('#watch');
  await watch.locator('[data-model][data-ready]').waitFor({ timeout: 90000 });
  await watch.getByRole('slider', { name: 'Right wheels' }).press('Home');
  await watch.getByText(/COCO turns right/).waitFor();
}

async function runOffline(browser) {
  const context = await browser.newContext({ ...nothingPhone1(true) });
  const page = await context.newPage();
  try {
    await page.goto(site);
    await page.getByTestId('title').waitFor();
    const cdp = await context.newCDPSession(page);
    const install = await cdp.send('Page.getInstallabilityErrors');
    assert.deepEqual(install.installabilityErrors, []);
    // V9: whoever only reads gets no copy of the site; it is fetched once somebody drives
    assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
    await page.goto(site + '?view=play&game=free&world=proving&tier=low');
    await begin(page);
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 120000 });
    // V10: and nothing these pages ask for is missing in the copy
    const missing = [];
    page.on('requestfailed', (r) => { if (r.failure()?.errorText !== 'net::ERR_ABORTED') missing.push(r.url().replace(site, '')); });
    await context.setOffline(true);
    await page.goto(site);
    await page.getByTestId('title').waitFor();
    await turnRight(page);
    await page.goto(site + '?view=learn&lesson=astar-vs-dijkstra');
    assert.match(await answerLesson(page, /Neither/i), /You were right/);
    await page.goto(site + '?view=play&game=free&world=depot&tier=low');
    await begin(page);
    await page.getByTestId('objective').waitFor();
    await page.waitForFunction(() => window.__cocoGame?.tick?.pose);
    await page.goto(site + 'build/');
    await page.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.links.length === 16, null, { timeout: 60000 });
    assert.deepEqual([...new Set(missing)], [], 'asked for offline, and not in the copy');
    record('Installable in Chromium. A reader gets no copy of the site; after a drive, Home, Drive, Learn and Build work offline');
  } finally {
    await context.close();
  }
}

async function recovery(browser) {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => { Object.defineProperty(window, 'Worker', { value: undefined }); });
    await page.goto(site + '?view=learn&lesson=two-wheels#watch');
    await page.locator('#watch').getByRole('alert').getByText('This browser cannot run COCO’s model.').waitFor();
    await page.locator('#why').getByRole('heading').waitFor();
    record('Without a Worker a chapter says so where its model would be, and the rest can be read');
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
    const error = page.getByTestId('page-error');
    await error.getByTestId('no-webgl-links').getByRole('link', { name: /^Learn/ }).waitFor({ timeout: 90000 });
    // V10: reporting is on Help, and Help is at the end of every page
    await page.getByRole('contentinfo').getByRole('link', { name: 'Help' }).click();
    await page.getByRole('main').getByRole('button', { name: 'Report a problem' }).waitFor();
    record('Without 3D, Drive says what to try and what works without it, and a problem can be reported');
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
    // WebKit calls it an error of the page when going on breaks a request off ("… due to access control checks"); to the page's own address nothing else can cause that
    const brokenOff = new RegExp(`${new URL(site).host.replace(/[.]/g, '\\.')}\\S* due to access control checks\\.$`);
    page.on('pageerror', error => { if (name !== 'webkit' || !brokenOff.test(error.message)) errors.push(error.message); });
    const routes = ['', 'play/', 'concepts/motion/', 'learn/', '?view=learn&lesson=goal-tolerance', '?view=learn&page=glossary', '?view=learn&page=teacher', 'research/', 'connect/', 'help/', 'about/', 'privacy/', 'licences/'];
    for (const route of routes) {
      await page.goto(new URL(route, site).href);
      await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 60000 });
      if (route === 'learn/') await page.getByTestId('carry-on').waitFor();
      // what a page still fetches is broken off by going on, and WebKit calls that an error of the page
      if (route === '' || route === 'research/') await page.locator('[data-testid=search-hall][data-ready]').waitFor({ timeout: 60000 });
      if (route === 'concepts/motion/') await page.locator('#watch [data-model][data-ready]').waitFor({ timeout: 90000 });
      if (route.includes('goal-tolerance')) await page.locator('.cm-content').waitFor({ timeout: 60000 });
      if (route.includes('glossary')) await page.getByTestId('glossary').locator('dt').first().waitFor({ timeout: 60000 });
      if (route.includes('teacher')) await page.getByTestId('check-class').waitFor({ timeout: 60000 });
      if (name === 'chromium') {
        const result = await page.evaluate(async () => window.axe.run({
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        }));
        report.accessibility.push({ route, rulesPassed: result.passes.length,
          violations: result.violations.map(v => ({ id: v.id, impact: v.impact, selectors: v.nodes.map(n => n.target) })) });
      }
    }
    await turnRight(page);
    await page.goto(new URL('help/', site).href);
    await page.keyboard.press('Tab');
    await page.getByRole('main').getByRole('button', { name: 'Report a problem' }).click();
    const modal = page.getByRole('dialog', { name: 'Report a problem' });
    await modal.getByRole('textbox').fill('Example edited message');
    assert.equal(new URL(await modal.getByRole('link', { name: 'Go on to GitHub' }).getAttribute('href')).searchParams.get('body'),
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
  console.error(report.error);
  report.pass = false;
  process.exitCode = 1;
} finally {
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
}
