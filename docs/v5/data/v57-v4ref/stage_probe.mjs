// Stage timings for the Develop and Learn first goals on V4 (pr-78) vs V5 (live), interleaved.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(process.cwd() + '/package.json');
const { chromium } = require('playwright');
const { nothingPhone1 } = await import(process.cwd() + '/tools/phone/nothing-phone-1.mjs');
const { launchAudit } = await import(process.cwd() + '/tools/v5/audit_browser.mjs');
const sites = { v4: 'https://gauthamcodes.github.io/coco-labs-staging/pr-78/', v5: 'https://gauthamcodes.github.io/coco-labs/' };
const out = process.argv[2];
const { browser } = await launchAudit(chromium);
const res = [];
for (let round = 0; round < 3; round++) for (const goal of ['develop', 'learn']) for (const prof of ['desktop', 'portrait']) for (const v of round % 2 ? ['v5', 'v4'] : ['v4', 'v5']) {
  const ctx = await browser.newContext(prof === 'desktop' ? { viewport: { width: 1280, height: 900 } } : nothingPhone1(false));
  const p = await ctx.newPage();
  const reqs = [];
  p.on('request', r => reqs.push({ t: performance.now(), u: r.url().split('/').pop().slice(0, 40), type: r.resourceType() }));
  const t0 = performance.now(); const s = {};
  const mark = k => { s[k] = Math.round(performance.now() - t0); };
  await p.goto(sites[v], { waitUntil: 'domcontentloaded' }); mark('dcl');
  await p.getByTestId('intent-' + goal).waitFor(); mark('homeClickable');
  await p.getByTestId('intent-' + goal).click(); mark('clicked');
  if (goal === 'develop') { await p.getByTestId('studio-ros2').waitFor(); mark('exportVisible');
    const dl = p.waitForEvent('download'); await p.getByTestId('studio-ros2').click(); await dl; mark('downloaded'); }
  else { await p.getByRole('radio', { name: /Neither/i }).waitFor(); mark('predictVisible');
    await p.getByRole('radio', { name: /Neither/i }).click(); await p.getByTestId('verdict').waitFor(); mark('graded'); }
  const after = reqs.filter(r => r.t - t0 > s.clicked).map(r => `${Math.round(r.t - t0)} ${r.type} ${r.u}`);
  res.push({ v, goal, prof, round, stages: s, requestsAfterClick: after.slice(0, 25), nRequestsBeforeClick: reqs.filter(r => r.t - t0 <= s.clicked).length });
  console.log(v, goal, prof, JSON.stringify(s));
  await ctx.close();
}
await browser.close();
writeFileSync(out, JSON.stringify(res, null, 1) + '\n');
