// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * v8.0.1: other people's robots in Build, as a visitor brings them: the file alone, then a ZIP with its shapes.
 *
 *   node tools/v801/robots_check.mjs SITE DIR OUT.json [--shots DIR] [--only a,b]
 *
 * DIR holds NAME.urdf, NAME.zip and NAME.json for each robot, made by docs/v8.0.1/checks/robots.py from public descriptions (they are not ours and not
 * committed). NAME.json is what the file says, read without our code: where every link stands for twelve settings of all joints, and the joints' limits.
 */
import { chromium } from 'playwright';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { launchOptions } from '../g1/gpu.mjs';

const [site, dir, out, ...rest] = process.argv.slice(2), opt = (k) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : null), shots = opt('--shots'), only = opt('--only')?.split(',');
if (shots) mkdirSync(shots, { recursive: true });
const names = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).filter((n) => !only || only.includes(n)), b = await chromium.launch(launchOptions()), results = [];
/** x, y, z and nine numbers of a turn against x, y, z and a quaternion: metres and radians apart */
const apart = (want, got) => {
  const [x, y, z, w] = got.slice(3), R = [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
  return [Math.hypot(want[0] - got[0], want[1] - got[1], want[2] - got[2]), Math.max(...R.map((v, i) => Math.abs(v - want[3 + i])))];
};
async function robot(name) {
  const truth = JSON.parse(readFileSync(`${dir}/${name}.json`, 'utf-8')), errors = [], r = { name };
  let p;
  const fresh = async () => {
    await p?.context().close();
    p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' })).newPage();
    p.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
    await p.goto(`${site}?view=urdf`);
    await p.waitForFunction(() => window.__cocoUrdf?.ready && window.__cocoUrdf.shownLinks > 0, null, { timeout: 60000 });
  };
  const state = () => p.evaluate(() => { const u = window.__cocoUrdf; return { links: u.links, joints: u.joints, shown: u.shownLinks, missing: u.missing, findings: u.findings.map((f) => [f.level, f.line, f.message ?? f.text ?? f.says]) }; });
  const says = () => p.locator('.ur-says').innerText().catch(() => '');
  const load = async (file) => { await fresh(); await p.getByTestId('urdf-file').setInputFiles(`${dir}/${file}`); await p.waitForFunction((n) => window.__cocoUrdf.links.length === n && window.__cocoUrdf.shownLinks > 0, truth.links.length, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(1500); return { ...(await state()), says: await says(), listed: await p.getByTestId('urdf-findings').innerText().catch(() => '') }; };
  const alone = await load(`${name}.urdf`);
  r.alone = { shown: alone.shown, missing: alone.missing.length, says: alone.says, listed: alone.listed };
  if (shots) await p.screenshot({ path: `${shots}/${name}-file.png` });
  const zip = await load(`${name}.zip`);
  r.zip = { shown: zip.shown, missing: zip.missing.length, says: zip.says, listed: zip.listed, findings: zip.findings };
  r.same = { links: JSON.stringify([...zip.links].sort()) === JSON.stringify([...truth.links].sort()), joints: JSON.stringify([...zip.joints].sort()) === JSON.stringify(Object.keys(truth.joints).sort()) };
  if (shots) await p.screenshot({ path: `${shots}/${name}.png` });
  // where every link stands
  let far = 0, turned = 0, where = '';
  for (const s of truth.sets) {
    const at = await p.evaluate((q) => { for (const [j, v] of Object.entries(q)) window.__cocoUrdf.setJoint(j, v); return window.__cocoUrdf.poses(); }, s.q);
    for (const l of truth.links) { const [d, a] = at[l] ? apart(s.at[l], at[l]) : [9e9, 9e9]; if (d > far) { far = d; where = l; } turned = Math.max(turned, a); }
  }
  r.poses = { settings: truth.sets.length, metres: far, turn: turned, worst: where };
  // the sliders end where the file says, and a joint does not go further
  const sliders = await p.locator('[data-testid=urdf-sliders] input').evaluateAll((l) => Object.fromEntries(l.map((e) => [e.dataset.testid.slice(9), [Number(e.min), Number(e.max)]])));
  const free = Object.entries(truth.joints).filter(([, j]) => ['revolute', 'prismatic', 'continuous'].includes(j.type) && !j.mimic);
  r.sliders = { of: free.length, there: Object.keys(sliders).length, wrong: free.filter(([n, j]) => { const want = j.type === 'continuous' || !j.limit ? [-Math.PI, Math.PI] : j.limit; return !sliders[n] || Math.abs(sliders[n][0] - want[0]) > 1e-9 || Math.abs(sliders[n][1] - want[1]) > 1e-9; }).map(([n]) => n) };
  r.stops = await p.evaluate((list) => list.filter(([n, [lo, hi]]) => { const u = window.__cocoUrdf, at = () => JSON.stringify(Object.values(u.poses()).map((v) => v.map((x) => x.toFixed(6)))); u.setJoint(n, hi); const top = at(); u.setJoint(n, hi + 0.5); const beyond = at(); u.setJoint(n, lo); const low = at(); u.setJoint(n, lo - 0.5); return beyond !== top || at() !== low; }).map(([n]) => n), free.filter(([, j]) => j.limit && j.type !== 'continuous').map(([n, j]) => [n, j.limit]));
  if (shots) await p.screenshot({ path: `${shots}/${name}-moved.png` });
  r.errors = errors;
  await p.context().close();
  results.push(r);
  console.log(`${name}: ${truth.links.length} links ${r.same.links && r.same.joints ? 'as in the file' : 'NOT as in the file'}; the file alone: ${r.alone.missing} shapes missing, drawn ${r.alone.shown}; the ZIP: ${r.zip.missing} missing, drawn ${r.zip.shown}; found ${JSON.stringify(r.zip.findings).slice(0, 420)}; poses ${r.poses.metres.toExponential(1)} m, ${r.poses.turn.toExponential(1)} (${r.poses.worst}); sliders wrong ${JSON.stringify(r.sliders.wrong)} of ${r.sliders.of}; goes beyond a limit: ${JSON.stringify(r.stops)}; errors ${JSON.stringify(errors)}`);
}
const queue = [...names];
await Promise.all([0, 1, 2].map(async () => { while (queue.length) { const n = queue.shift(); await robot(n).catch((e) => { results.push({ name: n, failed: String(e).slice(0, 500) }); console.log(`${n}: FAILED ${String(e).slice(0, 500)}`); }); } }));
await b.close();
writeFileSync(out, JSON.stringify({ site, when: new Date().toISOString(), results: results.sort((x, y) => x.name.localeCompare(y.name)) }, null, 1) + '\n');
