// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/**
 * V9: how fast Home opens, against an earlier release. Two built sites on this machine, opened in turn, each time in a
 * new browser with nothing kept from before.
 *
 *   G1_GPU=nvidia node tools/v9/loading.mjs OLD_SITE NEW_SITE OUT.json [--rounds 9]
 *
 * Both come over the same emulated link (170 ms, 9 Mbit/s down, 1.5 up): on a desktop screen, and on the emulated Nothing
 * Phone (1) with a processor four times slower. Medians, with the least and the most, of nine rounds (about five minutes).
 * On mains power only.
 */
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { nothingPhone1, throttlePhone } from '../phone/nothing-phone-1.mjs';
import { auditLaunchOptions, checkedRenderer, machine } from '../v5/audit_browser.mjs';

const [oldSite, newSite, out, ...rest] = process.argv.slice(2);
assert.ok(oldSite && newSite && out, 'usage: loading.mjs OLD_SITE NEW_SITE OUT.json [--rounds 9]');
const ROUNDS = Number(rest[rest.indexOf('--rounds') + 1] || 9);
const mains = () => assert.equal(readFileSync('/sys/class/power_supply/ACAD/online', 'utf8').trim(), '1', 'on mains power only');
const SCREENS = { desktop: { viewport: { width: 1440, height: 900 } }, 'phone, upright (emulated)': nothingPhone1(false) };

/** In the page from its start: paints, shifts, long tasks, and when a visitor first sees a way to drive. */
const watch = () => {
  const w = window.loadingSeen = { lcp: null, shift: 0, blocked: 0, longest: 0, button: null, turns: null };
  const on = (type, f) => new PerformanceObserver((l) => l.getEntries().forEach(f)).observe({ type, buffered: true });
  on('largest-contentful-paint', (e) => { w.lcp = e.startTime; });
  on('layout-shift', (e) => { if (!e.hadRecentInput) w.shift += e.value; });
  on('longtask', (e) => { w.blocked += Math.max(0, e.duration - 50); w.longest = Math.max(w.longest, e.duration); });
  const look = () => {
    if (w.button === null && [...document.querySelectorAll('main a[href*="view=play"], main button')].some((e) => e.checkVisibility({ visibilityProperty: true }) && e.getBoundingClientRect().top < innerHeight)) w.button = performance.now();
    if (w.turns === null && document.querySelector('.home-coco[data-live]')) w.turns = performance.now();
    requestAnimationFrame(look);
  };
  look();
};

async function open(site, screen) {
  const browser = await chromium.launch(auditLaunchOptions());
  try {
    const context = await browser.newContext({ ...SCREENS[screen], serviceWorkers: 'block' });
    const page = await context.newPage();
    await page.addInitScript(watch);
    const cdp = screen === 'desktop' ? await context.newCDPSession(page) : await throttlePhone(context, page, true);
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 });
    let bytes = 0;
    cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; });
    await page.goto(site, { waitUntil: 'load' });
    const at = await page.evaluate(() => performance.now());
    const byLoad = bytes;
    await page.waitForTimeout(Math.max(0, 6000 - at));
    const seen = await page.evaluate(() => ({ ...window.loadingSeen, fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null, load: performance.getEntriesByType('navigation')[0].loadEventEnd, build: document.querySelector('meta[name=coco-build]')?.content ?? null }));
    return { ...seen, kb_by_load: byLoad / 1000, kb_by_6s: bytes / 1000, renderer: await checkedRenderer(page) };
  } finally { await browser.close(); }
}

const runs = [];
for (let round = 0; round < ROUNDS; round++) for (const screen of Object.keys(SCREENS)) for (const which of round % 2 ? ['new', 'old'] : ['old', 'new']) {
  mains();
  runs.push({ round, screen, which, ...await open(which === 'old' ? oldSite : newSite, screen) });
}
const middle = (xs) => { const s = xs.filter((x) => x !== null).sort((a, b) => a - b); return s.length ? { median: +s[s.length >> 1].toFixed(3), least: +s[0].toFixed(3), most: +s.at(-1).toFixed(3), n: s.length } : null; };
const summary = Object.fromEntries(Object.keys(SCREENS).map((screen) => [screen, Object.fromEntries(['old', 'new'].map((which) => {
  const mine = runs.filter((r) => r.screen === screen && r.which === which);
  return [which, Object.fromEntries(['fcp', 'lcp', 'button', 'load', 'turns', 'blocked', 'longest', 'shift', 'kb_by_load', 'kb_by_6s'].map((k) => [k, middle(mine.map((r) => r[k]))]))];
}))]));
writeFileSync(out, JSON.stringify({ what: 'Home, opened with an empty cache. Times in ms from the start of the navigation; turns: COCO can be turned by hand; blocked: the parts of long tasks over 50 ms, added up; longest: the longest of them (a new browser starts its graphics process in it); shift: layout shift; kb: received over the link.',
  link: '170 ms, 9 Mbit/s down, 1.5 Mbit/s up (emulated)', phone: 'emulated Nothing Phone (1), processor slowed 4 times', machine: machine(), builds: { old: runs.find((r) => r.which === 'old').build, new: runs.find((r) => r.which === 'new').build }, rounds: ROUNDS, summary, runs }, null, 1) + '\n');
for (const [screen, s] of Object.entries(summary)) for (const which of ['old', 'new']) console.log(screen.padEnd(26), which, Object.entries(s[which]).map(([k, v]) => `${k} ${v ? (v.median < 10 ? v.median : Math.round(v.median)) : '-'}`).join('  '));
