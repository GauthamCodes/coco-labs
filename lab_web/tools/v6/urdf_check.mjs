// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V6.3: the URDF Studio in a real browser, through its own controls.
 *
 *   G1_GPU=nvidia node tools/v6/urdf_check.mjs SITE OUTDIR --fixtures DIR [--phone]
 *
 * DIR holds the public robots (not committed; built from the ROS 2 Jazzy install, all Apache-2.0):
 *   tb3_waffle.zip (nav2_minimal_tb3_sim as installed), tb4.zip (nav2_minimal_tb4_description, expanded
 *   by ROS's xacro), rrbot.urdf (dummy_robot_bringup), hostile.zip (written by this check).
 *
 * COCO: all 16 links drawn from the bundled model, no mesh missing; layers; sliders; tree and 3D picking;
 * the three guided edits (each must stay a valid URDF and show in Changes); a broken edit (the error is
 * named with its line, the 3D keeps the last good robot); a share link that reopens the same text; the
 * download equals the editor. Uploads: the three public robots and a hostile zip. Every request the page
 * makes is logged: a request to anything but the site itself fails the check.
 */
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { zipSync, strToU8 } from 'fflate';
import { launchOptions, renderer } from '../g1/gpu.mjs';
import { DEVICE_NAME, nothingPhone1 } from '../phone/nothing-phone-1.mjs';

const [site, out, ...rest] = process.argv.slice(2);
const opt = (k, d) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : d);
const FIX = opt('--fixtures', null);
const PHONE = rest.includes('--phone');
const profile = PHONE ? 'phone' : 'desktop';
mkdirSync(out, { recursive: true });
const origin = new URL(site).origin;
const report = { site, profile, device: PHONE ? `${DEVICE_NAME} (emulated viewport; no CPU throttle)` : 'desktop 1440 x 900', gpu: process.env.G1_GPU || 'software', renderer: null,
  when: new Date().toISOString(), coco: {}, edits: {}, broken: null, share: null, download: null, uploads: {}, foreign_requests: [], shots: [], errors: [] };
let shotN = 0;
const snap = async (p, name) => { shotN += 1; const f = `${profile}-${String(shotN).padStart(2, '0')}-${name}.png`; await p.screenshot({ path: `${out}/${f}` }); report.shots.push(f); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b = await chromium.launch(launchOptions());

async function newPage(landscape = false) {
  const ctx = await b.newContext({ ...(PHONE ? nothingPhone1(landscape) : { viewport: { width: 1440, height: 900 } }), serviceWorkers: 'block', acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => report.errors.push(String(e)));
  p.on('console', (m) => { if (m.type() === 'error') report.errors.push(`console: ${m.text()}`); });
  p.on('request', (r) => { const u = r.url(); if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) report.foreign_requests.push(u); });
  return { ctx, p };
}
const st = (p) => p.evaluate(() => { const u = window.__cocoUrdf; return u && { ready: u.ready, links: u.links.length, joints: u.joints.length, shown: u.shownLinks, missing: u.missing, errors: u.findings.filter((f) => f.level === 'error'), warnings: u.findings.filter((f) => f.level === 'warning').length, text: u.text }; });
async function until(p, pred, ms = 30000) { const t0 = Date.now(); let s; while (Date.now() - t0 < ms) { s = await st(p); if (s && pred(s)) return s; await sleep(150); } return s; }
// a range input moved as a drag would: the native setter, then an input event (React listens to it)
const setRange = (p, testid, v) => p.getByTestId(testid).first().evaluate((el, val) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, String(val));
  el.dispatchEvent(new Event('input', { bubbles: true }));
}, v);
const pane = async (p, which) => { if (PHONE) await p.getByRole('button', { name: which, exact: true }).click(); };

const { p } = await newPage();
await p.goto(`${site}?view=urdf`, { waitUntil: 'domcontentloaded' });
report.renderer = await renderer(p).catch(() => null);
let s = await until(p, (x) => x.ready && x.shown === 16, 60000);
report.coco = { links: s?.links, joints: s?.joints, shown: s?.shown, missing: s?.missing, errors: s?.errors.length, warnings: s?.warnings, findings_text: await p.getByTestId('urdf-findings').innerText() };
await sleep(800);
await snap(p, 'coco');

// layers
for (const k of ['collision', 'inertia', 'axes']) await p.getByTestId(`urdf-layer-${k}`).check();
await p.getByTestId('urdf-layer-visual').uncheck();
await sleep(400); await snap(p, 'layers-collision-inertia-axes');
await p.getByTestId('urdf-layer-visual').check();
for (const k of ['collision', 'inertia']) await p.getByTestId(`urdf-layer-${k}`).uncheck();

// sliders (through the range inputs)
const arm = { 'm_link1_Revolute-6': -1.2, 'm_link2_Revolute-7': 0.9, 'm_link3_Revolute-8': 0.6 };
for (const [n, v] of Object.entries(arm)) await setRange(p, `urdf-slider-${n}`, v);
report.coco.sliders = await p.evaluate((names) => names.map((n) => document.querySelector(`[data-testid="urdf-slider-${n}"]`)?.value), Object.keys(arm));
await sleep(300); await snap(p, 'sliders-arm');

// tree and picking
await pane(p, 'Parts');
await p.getByTestId('urdf-link-wheel1').click();
report.coco.inspector = (await p.getByTestId('urdf-inspect').innerText()).split('\n').slice(0, 6);
await pane(p, 'Robot');
const box = await p.getByTestId('urdf-canvas').boundingBox();
await p.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await sleep(200);
await pane(p, 'Parts');
report.coco.picked_at_centre = await p.locator('.urdf-tree-list button.on').first().innerText().catch(() => null);
await pane(p, 'Robot');

// guided edits
const edit = async (id, name, prep) => {
  if (prep) await prep();
  await p.getByTestId(id).click();
  const x = await until(p, (q) => q.ready, 5000);
  await sleep(500);
  await pane(p, 'XML');
  const diff = await p.getByTestId('urdf-diff').innerText();
  report.edits[name] = { errors: x.errors.length, links: x.links, shown: x.shown, diff_head: diff.split('\n')[0] };
  await snap(p, `edit-${name}`);
  await pane(p, 'Robot');
};
await edit('urdf-apply-wheel', 'wheel-8cm', () => setRange(p, 'urdf-wheel', 0.08));
await edit('urdf-add-mount', 'sensor-mount');
await edit('urdf-extend-arm', 'arm-plus-5cm');
await sleep(300); await snap(p, 'edited-robot');
const edited = (await st(p)).text;

// a broken edit: the error names its line; the 3D keeps the last good robot
await p.evaluate(() => window.__cocoUrdf.setText(window.__cocoUrdf.text.replace('<parent link="base_link"/>\n    <child link="sensor_mount"/>', '<parent link="nope"/>\n    <child link="sensor_mount"/>')));
s = await until(p, (x) => x.errors.length > 0, 5000);
report.broken = { errors: s.errors.map((e) => `line ${e.line}: ${e.message}`), shown_kept: s.shown, banner: await p.getByTestId('urdf-stale').innerText().catch(() => null) };
await snap(p, 'broken-edit');
await p.evaluate((t) => window.__cocoUrdf.setText(t), edited);
await until(p, (x) => x.errors.length === 0, 5000);

// share link -> reopen
await p.getByTestId('urdf-share').click();
await sleep(300);
const url = await p.evaluate(() => navigator.clipboard.readText()).catch(() => null);
{
  const { p: q } = await newPage();
  await q.goto(url, { waitUntil: 'domcontentloaded' });
  const t = await until(q, (x) => x.ready && x.shown === 17, 60000);
  report.share = { url_chars: url?.length ?? null, same_text: t?.text === edited, shown: t?.shown, missing: t?.missing };
  await snap(q, 'share-reopened');
  await q.context().close();
}

// download = editor text
{
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByTestId('urdf-download').click()]);
  const f = `${out}/${profile}-download.urdf`; await dl.saveAs(f);
  report.download = { name: dl.suggestedFilename(), same_text: readFileSync(f, 'utf-8') === edited };
}

// uploads
if (FIX) {
  const hostile = zipSync({ 'evil/robot.urdf': strToU8(`<?xml version="1.0"?>
<robot name="evil">
  <link name="base"><inertial><mass value="1"/><inertia ixx="0.01" iyy="0.01" izz="0.01" ixy="0" ixz="0" iyz="0"/></inertial>
    <visual><geometry><mesh filename="http://127.0.0.1:9/evil.stl"/></geometry><material name="m"><texture filename="http://127.0.0.1:9/evil.png"/></material></visual>
    <visual><geometry><mesh filename="package://evil/meshes/../../../../etc/passwd"/></geometry></visual>
    <visual><geometry><box size="0.2 0.2 0.1"/></geometry></visual></link>
  <gazebo><plugin filename="/tmp/evil.so" name="x"/><plugin filename="libgazebo_ros_factory.so" name="y"/></gazebo>
  <gazebo><plugin filename="gz-sim-joint-state-publisher-system" name="ok"/></gazebo>
</robot>`), 'evil/meshes/readme.txt': strToU8('not a mesh') });
  writeFileSync(`${FIX}/hostile.zip`, hostile);
  for (const [name, file] of [['tb3_waffle', 'tb3_waffle.zip'], ['tb4', 'tb4.zip'], ['rrbot', 'rrbot.urdf'], ['hostile', 'hostile.zip']]) {
    const before = report.foreign_requests.length;
    const prevText = (await st(p)).text;
    await p.getByTestId('urdf-file').setInputFiles(`${FIX}/${file}`);
    // wait for THIS robot: the text must change first (the previous robot already satisfies shown === links)
    const x = await until(p, (q) => q.ready && q.text !== prevText && (q.errors.length > 0 || (q.shown > 0 && q.shown === q.links)), 60000);
    await sleep(800);
    await pane(p, 'XML');
    await p.getByTestId('urdf-tab-gazebo').click();
    const gz = await p.getByTestId('urdf-gazebo').innerText();
    const zipBtn = p.getByTestId('urdf-download-gazebo');
    let gazeboCopy = null;
    if (await zipBtn.count()) {
      const [dl] = await Promise.all([p.waitForEvent('download'), zipBtn.click()]);
      const f = `${out}/${profile}-${name}.gazebo.urdf`; await dl.saveAs(f);
      const t = readFileSync(f, 'utf-8');
      gazeboCopy = { bytes: t.length, plugins: [...t.matchAll(/<plugin[^>]*filename="([^"]+)"/g)].map((m) => m[1]), has_url: /https?:|file:|passwd|\.so"/.test(t), has_texture: /<texture/.test(t) };
    }
    await p.getByTestId('urdf-tab-xml').click();
    await pane(p, 'Robot');
    report.uploads[name] = { name: await p.getByTestId('urdf-name').innerText(), links: x?.links, joints: x?.joints, shown: x?.shown, errors: x?.errors.map((e) => `line ${e.line}: ${e.message}`), warnings: x?.warnings,
      missing: x?.missing, note: await p.getByTestId('urdf-note').innerText().catch(() => null), gazebo_pane: gz.split('\n').slice(0, 12), gazebo_copy: gazeboCopy, foreign_requests: report.foreign_requests.length - before };
    await p.getByRole('button', { name: 'Fit' }).click().catch(() => {});
    await sleep(500);
    await snap(p, `upload-${name}`);
  }
}

if (PHONE) { for (const which of ['Parts', 'XML', 'Robot']) { await pane(p, which); await sleep(300); await snap(p, `pane-${which.toLowerCase()}`); } }

const ok = report.coco.shown === 16 && report.coco.missing?.length === 0 && Object.values(report.edits).every((e) => e.errors === 0) && report.edits['sensor-mount']?.links === 17
  && report.broken?.errors.length > 0 && report.broken.shown_kept === 17 && report.share?.same_text && report.download?.same_text
  && report.foreign_requests.length === 0 && report.errors.length === 0
  && (!FIX || (['tb3_waffle', 'tb4', 'rrbot', 'hostile'].every((k) => report.uploads[k]?.shown > 0 && report.uploads[k].gazebo_copy && !report.uploads[k].gazebo_copy.has_url && !report.uploads[k].gazebo_copy.has_texture)
    && report.uploads.hostile.gazebo_copy.plugins.join() === 'gz-sim-joint-state-publisher-system'));
report.pass = !!ok;
writeFileSync(`${out}/${profile}.json`, JSON.stringify(report, null, 1));
console.log(JSON.stringify({ pass: report.pass, coco: report.coco.shown, edits: report.edits, broken: report.broken?.errors, share: report.share, uploads: Object.fromEntries(Object.entries(report.uploads).map(([k, v]) => [k, { shown: v.shown, links: v.links, missing: v.missing.length, errors: v.errors.length, gz: v.gazebo_copy?.plugins }])), foreign: report.foreign_requests, errors: report.errors.slice(0, 5) }, null, 1));
await b.close();
process.exit(report.pass ? 0 : 1);
