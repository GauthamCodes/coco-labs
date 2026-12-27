// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: "Test it on all 50 routes" gives what one run at a time gives, twice the same, in any order of the methods and in every browser.
 *
 *   node tools/v801/fifty_check.mjs SITE OUT.json [chromium|firefox|webkit] [--webkit-exe PATH] [--once]
 *
 * Through the page's own controls: a visitor's file against A* and Dijkstra on every route, the same again, and once more with the methods ticked the other
 * way round; then four single routes by themselves. Every run's check code (its chain of hashes) goes into OUT.json, by method and route. The code also covers
 * the experiment it belongs to, so in the other order the outcome and every number are compared, and not the code. docs/v8.0.1/checks/fifty.py runs the same
 * in Python on this computer and compares.      --once: only the first round (for a second browser)
 */
import * as pw from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const [site, out, ...rest] = process.argv.slice(2), name = ['firefox', 'webkit'].find((n) => rest.includes(n)) ?? 'chromium', exe = rest.includes('--webkit-exe') ? rest[rest.indexOf('--webkit-exe') + 1] : undefined;
/** What a visitor does first: the starter A* with a bolder guess, a map made a little dearer near walls, and chance between equal squares. */
const starter = readFileSync(fileURLToPath(new URL('../../../coco_lab/coco_lab/templates/planner_astar.py', import.meta.url)), 'utf-8'), changed = [
  ["    return max(dx, dy) + (math.sqrt(2.0) - 1.0) * min(dx, dy)", "    return 1.3 * math.hypot(dx, dy)"],
  ["    weight = ctx.params.get('cost_weight', 2.0)\n", "    weight = ctx.params.get('cost_weight', 2.0)\n    data = [min(252, int(c * math.sqrt(1.1))) if 100 <= c < INSCRIBED_INFLATED_OBSTACLE else c for c in costmap.data]\n    wide = costmap.metadata.size_x\n"],
  ["new_g = gc + length * (1.0 + weight * cost / 252.0)", "new_g = gc + length * (1.0 + weight * data[nxt[1] * wide + nxt[0]] / 252.0)"],
  ["(new_g + heuristic(nxt, g), new_g, nxt)", "(new_g + heuristic(nxt, g) + 1e-6 * ctx.rng.random(), new_g, nxt)"]];
const CODE = changed.reduce((c, [from, to]) => { if (!c.includes(from)) throw new Error(`the starter has changed: ${from}`); return c.replace(from, to); }, starter);
const b = await pw[name].launch(name === 'webkit' && exe ? { executablePath: exe } : {}), t0 = Date.now(), seconds = () => Number(((Date.now() - t0) / 1000).toFixed(1));
const p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, ...(name === 'webkit' ? {} : { serviceWorkers: 'block' }) })).newPage(), errors = [];
p.on('pageerror', (e) => errors.push(String(e)));
await p.goto(`${site}?view=workbench&tab=studio`);
await p.waitForFunction(() => document.querySelector('[data-testid=studio-scenario] b')?.textContent.includes('of'), null, { timeout: 120000 });
await p.locator('.studio-upload input').setInputFiles({ name: 'mine.py', mimeType: 'text/x-python', buffer: Buffer.from(CODE) });
await p.waitForFunction(() => document.querySelector('[data-testid=studio-kind]')?.dataset.kind && !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 120000 });
const tick = (label) => p.locator('.tl-checks label', { hasText: new RegExp(`^${label.replace('*', '\\*')}$`) }).locator('input');
for (const box of await p.locator('.tl-checks input').all()) if (await box.isChecked()) await box.uncheck();
async function round(order) {
  for (const m of order) await tick(m).uncheck();
  for (const m of order) await tick(m).check();   // the methods run in the order in which they were ticked
  await p.getByTestId('studio-experiment').click();
  await p.waitForFunction(() => document.querySelector('[data-testid=wb-summary]') && !document.querySelector('.rs-bar') && !document.querySelector('[data-testid=studio-experiment]').disabled, null, { timeout: 600000 });
  const runs = p.getByTestId('wb-every-run');
  if (!(await runs.evaluate((d) => d.open))) await runs.locator('summary').click();
  const rows = {}, first = [], back = p.getByRole('button', { name: 'Previous', exact: true });
  while ((await back.count()) && !(await back.isDisabled())) await back.click();   // the table stays on the page it was on
  for (;;) {
    for (const r of await p.locator('[data-testid=wb-runs] tbody tr').evaluateAll((l) => l.map((x) => [x.dataset.chain, ...[...x.querySelectorAll('td')].map((d) => d.textContent)]))) { rows[`${r[2]} ${r[3]}`] = { chain: r[0], outcome: r[4], shown: r.slice(5, -1) }; first.push(r[2]); }
    const next = p.getByRole('button', { name: 'Next', exact: true });
    if (!(await next.count()) || (await next.isDisabled())) break;
    await next.click();
  }
  console.log(`${name}: ${Object.keys(rows).length} runs, in the order ${[...new Set(first)].join(', ')}, ${seconds()} s`);
  return { order: [...new Set(first)], rows, summary: await p.getByTestId('wb-summary').innerText() };
}
const rounds = [await round(['A*', 'Dijkstra'])];
if (!rest.includes('--once')) { rounds.push(await round(['A*', 'Dijkstra']), await round(['Dijkstra', 'A*'])); }
// four routes by themselves, with the page's own "Run both"
const single = [];
if (!rest.includes('--once')) {
  await p.getByTestId('studio-rival').selectOption('astar');
  for (const at of [1, 8, 23, 50]) {
    for (;;) { const now = Number((await p.locator('[data-testid=studio-scenario] b').innerText()).match(/\d+/)[0]); if (now === at) break; await p.getByRole('button', { name: now < at ? 'The next route' : 'The route before' }).click(); }
    await p.getByTestId('studio-run').click();
    await p.waitForFunction(() => { const s = document.querySelector('[data-testid=studio-status-1]')?.dataset.status; return s && s !== 'running'; }, null, { timeout: 120000 });
    await p.waitForTimeout(400);
    single.push({ route: at, cells: await p.locator('[data-testid=studio-results] tbody tr').evaluateAll((l) => Object.fromEntries(l.map((r) => [r.querySelector('th').textContent, [...r.querySelectorAll('td')].map((d) => d.textContent)]))), chain: await p.locator('[data-testid=studio-results] [data-chain]').evaluateAll((l) => l.map((x) => x.dataset.chain)) });
  }
}
await b.close();
/** the outcome and the numbers without the time they took */
const numbers = (r) => [r.outcome, r.shown], differ = (a, c, of) => Object.keys(a.rows).filter((k) => JSON.stringify(of(a.rows[k])) !== JSON.stringify(of(c.rows[k])));
const found = { again: rounds[1] && differ(rounds[0], rounds[1], (r) => r), otherOrder: rounds[2] && differ(rounds[0], rounds[2], numbers), stopped: Object.values(rounds[0].rows).filter((r) => r.outcome === 'error').length };
writeFileSync(out, JSON.stringify({ site, browser: name, when: new Date().toISOString(), seconds: seconds(), found, errors, code: CODE, rounds, single }));
console.log(`${name}: different the second time ${found.again?.length ?? '-'}, in the other order ${found.otherOrder?.length ?? '-'}, stopped with an error ${found.stopped}, errors ${errors.length}, ${seconds()} s`);
process.exit(errors.length || found.again?.length || found.otherOrder?.length || found.stopped ? 1 : 0);
