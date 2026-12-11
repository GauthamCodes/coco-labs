import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('playwright');
const { launchAudit } = await import(process.cwd() + '/tools/v5/audit_browser.mjs');
const sites = { v4: 'https://gauthamcodes.github.io/coco-labs-staging/pr-78/', v58: 'https://gauthamcodes.github.io/coco-labs-staging/pr-79/' };
const { browser } = await launchAudit(chromium);
for (let i = 0; i < 2; i++) for (const k of ['v4', 'v58']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); const p = await ctx.newPage();
  await p.goto(sites[k], { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelector('[data-testid=intent-develop]'), null, { polling: 'raf' });
  const t0 = await p.evaluate(() => performance.now());
  await p.getByTestId('intent-develop').click();
  await p.waitForFunction(() => { const b = document.querySelector('[data-testid=studio-ros2]'); return b && b.getClientRects().length && !b.disabled; }, null, { polling: 'raf' });
  const t1 = await p.evaluate(() => performance.now());
  const res = await p.evaluate(t0 => performance.getEntriesByType('resource').filter(e => e.startTime >= t0 - 5).map(e => ({ n: e.name.split('/').pop().replace(/-[A-Za-z0-9_-]{8}\./, '.'), s: Math.round(e.startTime - t0), e: Math.round(e.responseEnd - t0), kb: Math.round((e.transferSize || 0) / 1024) })), t0);
  const sum = res.reduce((a, r) => a + r.kb, 0); const last = Math.max(...res.map(r => r.e));
  console.log(`${k} run${i}: export ready ${Math.round(t1 - t0)} ms after click; ${res.length} requests, ${sum} KB, last response ${last} ms`);
  if (i === 1) console.log('   ' + res.sort((a, b) => a.s - b.s).map(r => `${r.n}@${r.s}-${r.e}(${r.kb}KB)`).join(' '));
  await ctx.close();
}
await browser.close();
