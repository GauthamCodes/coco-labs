// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: a planner, a controller and a localiser as ROS 2 packages, from the page's own "Get it as a ROS 2 package".
 *
 *   node tools/v801/ros_packages.mjs SITE OUTDIR mine=planner.py …
 *
 * Each file is loaded, run once on the first route, and downloaded as a .zip into OUTDIR/NAME.zip. They are built and driven in COCO's real stack as
 * docs/v8.0.1/data/ros2_packages.txt says.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';

const [site, out, ...files] = process.argv.slice(2), b = await chromium.launch(launchOptions());
mkdirSync(out, { recursive: true });
for (const f of files) {
  const [name, path] = f.split('='), p = await (await b.newContext({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block', acceptDownloads: true })).newPage();
  await p.goto(`${site}?view=workbench&tab=studio`);
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-scenario] b')?.textContent.includes('of'), null, { timeout: 60000 });
  await p.locator('.studio-upload input').setInputFiles({ name: `${name}.py`, mimeType: 'text/x-python', buffer: readFileSync(path) });
  await p.waitForFunction(() => document.querySelector('[data-testid=studio-kind]')?.dataset.kind && !document.querySelector('[data-testid=studio-run]').disabled, null, { timeout: 60000 });
  await p.getByTestId('studio-run').click();
  await p.waitForFunction(() => { const s = document.querySelector('[data-testid=studio-status-0]')?.dataset.status; return s && s !== 'running'; }, null, { timeout: 180000 });
  const cells = await p.locator('[data-testid=studio-results] tbody tr').evaluateAll((l) => l.map((r) => `${r.querySelector('th').textContent}: ${r.querySelector('td').textContent}`));
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 60000 }), p.getByTestId('studio-ros2').click()]);
  await d.saveAs(`${out}/${name}.zip`);
  console.log(`${name} (${await p.getByTestId('studio-kind').getAttribute('data-kind')}): ${cells.join('; ')} -> ${d.suggestedFilename()}`);
  await p.context().close();
}
await b.close();
