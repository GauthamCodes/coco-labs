// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V10: two builds against each other, turn by turn, so that whatever else the computer does meets both alike: how long a link straight into a drive takes
 * until its live world is on the screen, first visit, without a graphics chip, on a line of 10 Mbit/s with 60 ms of delay.
 *
 *   node tools/v10/ab.mjs SITE_A SITE_B [times]
 */
import { chromium } from 'playwright';
import { lineArgs, startLine, trust } from './line.mjs';

const [a, b, n = 6] = process.argv.slice(2), got = { A: [], B: [] };
async function once(site) {
  const line = await startLine({ mbit: 10, delay: 60 }), browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', ...lineArgs(line.port), ...trust()] });
  try {
    const p = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage();
    await p.addInitScript(() => { const look = () => { if (document.querySelector('canvas[data-live]')) window.v10at = performance.now(); else requestAnimationFrame(look); }; look(); });
    await p.goto(site + '?view=play&game=free&world=depot', { waitUntil: 'commit' }); await p.waitForFunction(() => window.v10at, null, { polling: 50, timeout: 20000 });
    return await p.evaluate(() => window.v10at);
  } finally { await browser.close(); line.close(); }
}
await once(a); await once(b);   // (the first ones warm the servers)
for (let k = 0; k < Number(n); k++) for (const [name, site] of k % 2 ? [['B', b], ['A', a]] : [['A', a], ['B', b]]) got[name].push(Math.round(await once(site)));
const mid = (v) => { const s = [...v].sort((x, y) => x - y); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
for (const [k, v] of Object.entries(got)) console.log(k, v.join(' '), 'middle', mid(v));
console.log('A less B, pair by pair', got.A.map((v, i) => v - got.B[i]).join(' '), 'middle', mid(got.A.map((v, i) => v - got.B[i])));
