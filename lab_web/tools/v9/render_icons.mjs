// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9.4: the app icon's PNG files, for browsers and home screens that do not take the SVG: node tools/v9/render_icons.mjs */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const icons = fileURLToPath(new URL('../../public/icons/', import.meta.url)), svg = readFileSync(icons + 'coco.svg', 'utf8').replace(/<!--[\s\S]*?-->/, '').replace(/ width="512" height="512"/, ' width="100%" height="100%"');
const browser = await chromium.launch();
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>* { margin: 0; } svg { display: block; }</style>${svg}`);
  await page.screenshot({ path: `${icons}coco-${size}.png` }); await page.close();
}
await browser.close();
