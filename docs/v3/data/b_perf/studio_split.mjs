// one Studio A* run: wall time (incl. the sandbox's first boot) and the validation report's per-call line
import { chromium } from '/home/gautham/coco_labs_ws/worktrees/r6/lab_web/node_modules/playwright/index.mjs';
const site = process.argv[2];
const b = await chromium.launch({ headless: true });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto(`${site}?view=workbench&tab=studio`);
await p.waitForSelector('[data-testid="studio-run"]:not([disabled])', { timeout: 180000 });
const t0 = Date.now();
await p.getByTestId('studio-run').click();
await p.waitForFunction(() => { const e = document.querySelector('[data-testid=studio-status-0]'); return e && e.textContent && !/running/.test(e.textContent); }, null, { timeout: 600000 });
const wall = (Date.now() - t0) / 1000;
const t1 = Date.now();
await p.getByTestId('studio-run').click();
await p.waitForTimeout(300);
await p.waitForFunction(() => { const e = document.querySelector('[data-testid=studio-status-0]'); return e && e.textContent && !/running/.test(e.textContent); }, null, { timeout: 600000 });
const wall2 = (Date.now() - t1) / 1000;
const calls = await p.evaluate(() => [...document.querySelectorAll('li')].map((l) => l.textContent).find((t) => /^Calls:/.test(t ?? '')) ?? '');
console.log(JSON.stringify({ first_run_s: wall, second_run_s: wall2, calls: calls.slice(0, 120) }));
await b.close();
