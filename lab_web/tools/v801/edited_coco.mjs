// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: COCO's file as a visitor gets it after "Bigger wheels" and "Longer arm": the page's own controls, then "Download the file". For
 * docs/v8.0.1/checks/gazebo_edits.py, which puts each into Gazebo.        node tools/v801/edited_coco.mjs SITE OUTDIR
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';

const [site, out] = process.argv.slice(2), b = await chromium.launch(launchOptions());
mkdirSync(out, { recursive: true });
const FILES = { original: [], wheels_85mm: [['wheel', 0.085]], wheels_50mm: [['wheel', 0.05]], arm_once: [['arm']], arm_twice: [['arm'], ['arm']], wheels_and_arm: [['wheel', 0.085], ['arm']] };
await Promise.all(Object.entries(FILES).map(async ([name, steps]) => {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true })).newPage();
  await p.goto(`${site}?view=urdf`);
  await p.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.shownLinks > 0, null, { timeout: 60000 });
  const part = async (link) => { if (!await p.getByTestId('urdf-tree').isVisible()) await p.getByTestId('urdf-parts').click(); const row = p.getByTestId(`urdf-link-${link}`); if (await row.getAttribute('aria-expanded') !== 'true') await row.click(); };
  for (const [what, value] of steps) {
    if (what === 'wheel') { await part('wheel1'); await p.getByTestId('urdf-wheel').first().fill(String(value)); } else { await part('m_link2'); await p.getByTestId('urdf-extend-arm').click(); }
    await p.waitForTimeout(400);
  }
  if (!await p.getByTestId('urdf-download').isVisible()) await p.getByTestId('urdf-file-sheet').click().catch(() => {});
  const text = await p.evaluate(() => window.__cocoUrdf.text), found = await p.evaluate(() => window.__cocoUrdf.findings.length);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(`${out}/${name}.urdf`, text);
  console.log(name, text.length, 'characters,', found, 'findings');
}));
await b.close();
