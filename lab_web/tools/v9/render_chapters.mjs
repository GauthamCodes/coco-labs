// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: the picture at the top of each chapter of Learn, which is also its picture in the list of chapters. The Drive
 * screen's own renderer draws them ('day' look, high tier) from the World Spec files; what is in each is in
 * chapter_shots.js. Chapter 5's own picture is made by render_lesson.mjs.
 *
 *   npx vite --port 5199 --host 127.0.0.1          (once, in lab_web/)
 *   node tools/v9/render_chapters.mjs [--only a,b] [--out DIR] [--scale N] [http://127.0.0.1:5199/coco-labs/]   -> public/learn/<chapter>.webp, and public/drive/rods.webp
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { launchOptions } from '../g1/gpu.mjs';

const args = process.argv.slice(2), opt = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args.splice(i, 2)[1]; };
const only = opt('only')?.split(','), out = opt('out'), here = join(dirname(fileURLToPath(import.meta.url)), '../../public'), scale = Number(opt('scale') ?? 3), site = args[0] ?? 'http://127.0.0.1:5199/coco-labs/';
const SIZE = [372, 480], AT_ONCE = 3;
const browser = await chromium.launch(launchOptions());
try {
  if (out) mkdirSync(out, { recursive: true });
  const open = async () => { const p = await browser.newPage({ viewport: { width: 500, height: 600 }, deviceScaleFactor: 2 * scale }); await p.goto(site + '?view=about'); return p; };
  const base = new URL(site).pathname, first = await open(), list = () => first.evaluate(async (b) => Object.entries((await import(/* @vite-ignore */ b + 'tools/v9/chapter_shots.js')).SHOTS).map(([id, { size, dir }]) => ({ id, size, dir })), base);
  // Vite loads the page again when one of these files has just been changed
  const names = await list().catch(async () => { await first.waitForTimeout(1500); return list(); });
  const todo = names.filter((n) => !only || only.includes(n.id)), pages = [first, ...await Promise.all(Array.from({ length: Math.min(AT_ONCE, todo.length) - 1 }, open))];
  await Promise.all(pages.map(async (page) => {
    for (let shot; (shot = todo.shift());) {
      const { id, size = SIZE, dir = 'learn' } = shot;
      const url = await page.evaluate(async ({ id, base, size, scale }) => (await import(/* @vite-ignore */ base + 'tools/v9/chapter_shots.js')).take(id, { base, size, scale }), { id, base, size, scale });
      const bytes = Buffer.from(url.split(',')[1], 'base64');
      writeFileSync(join(out ?? join(here, dir), `${id}.webp`), bytes);
      console.log(id, bytes.length);
    }
  }));
} finally { await browser.close(); }
