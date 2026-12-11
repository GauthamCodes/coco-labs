import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('playwright');
const { nothingPhone1 } = await import(process.cwd() + '/tools/phone/nothing-phone-1.mjs');
const { launchAudit } = await import(process.cwd() + '/tools/v5/audit_browser.mjs');
const sites = { v4: 'https://gauthamcodes.github.io/coco-labs-staging/pr-78/', v5: 'https://gauthamcodes.github.io/coco-labs/' };
const { browser } = await launchAudit(chromium);
for (let round = 0; round < 2; round++) for (const goal of ['learn', 'develop']) for (const prof of ['desktop', 'portrait']) for (const v of ['v4', 'v5']) {
  const ctx = await browser.newContext(prof === 'desktop' ? { viewport: { width: 1280, height: 900 } } : nothingPhone1(false));
  const p = await ctx.newPage(); const t0 = performance.now(); const s = {}; const mark = k => { s[k] = Math.round(performance.now() - t0); };
  await p.goto(sites[v], { waitUntil: 'domcontentloaded' });
  await p.getByTestId('intent-' + goal).click(); mark('clicked');
  const target = goal === 'learn' ? p.getByRole('radio', { name: /Neither/i }) : p.getByTestId('studio-ros2');
  const nav = p.getByRole('navigation').getByText(/You are here/).first();
  await Promise.all([target.waitFor().then(() => mark('goalReady')), nav.waitFor().then(() => mark('youAreHere'))]);
  const navText = await nav.innerText().catch(() => '');
  console.log(v, goal, prof, JSON.stringify(s), JSON.stringify(navText.slice(0, 60)));
  await ctx.close();
}
await browser.close();
