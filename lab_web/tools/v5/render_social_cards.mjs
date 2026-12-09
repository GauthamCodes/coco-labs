// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// Regenerate the public share cards from COCO Lab’s own live recording.
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { imageFor } from '../build_public_pages.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const pages = JSON.parse(readFileSync(join(root, 'public_pages.json'), 'utf8'));
const poster = 'data:image/webp;base64,' + readFileSync(join(root, 'public/hero/robot.webp')).toString('base64');
const target = join(root, 'public/social');
mkdirSync(target, { recursive: true });
const escape = value => value.replace(/[&<>"']/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[char]);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const entry of pages) {
    await page.setContent(`<!doctype html><style>
      *{box-sizing:border-box}body{margin:0;width:1200px;height:630px;background:#111a24;color:#f7f1e5;
        font-family:system-ui,sans-serif;display:grid;grid-template-columns:1.13fr 1fr;align-items:center;padding:60px;gap:36px}
      h1{font-size:${entry.title.length > 49 ? 51 : 63}px;line-height:1.06;letter-spacing:-.045em;margin:20px 0}
      .brand{color:#fad6a0;font-size:24px;font-weight:750}.description{max-width:34ch;color:#c7d4e3;font-size:25px;line-height:1.45}
      figure{margin:0;overflow:hidden;border:1px solid #425363;border-radius:18px;background:#1b2835}
      img{display:block;width:100%;height:295px;object-fit:cover}figcaption{padding:15px 20px;color:#ebd4b2;font-size:19px}
    </style><main><p class="brand">COCO Lab</p><h1>${escape(entry.title)}</h1><p class="description">${escape(entry.description)}</p></main>
    <figure><img src="${poster}" alt=""><figcaption>MODEL · COCO driving in the Depot</figcaption></figure>`);
    await page.screenshot({ type:'jpeg', quality:81, path:join(target, imageFor(entry)) });
  }
} finally {
  await browser.close();
}
