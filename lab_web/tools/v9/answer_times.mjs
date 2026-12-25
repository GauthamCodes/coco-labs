// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v9/answer_times.mjs SITE [--only QUESTION,...] [--out FILE]
//
// How long an answer takes to repeat in a browser: presses the page's own button and waits for the page's own verdict.
// A question about searches repeats all its runs. A question about drives repeats one: the typical one, whose two stored
// runs together took the median time to work out. Writes docs/v9/data/answers/browser_time.json with the conditions;
// make_answers.py --page puts the seconds on the page. Run it on mains power, with nothing else running.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const repo = fileURLToPath(new URL('../../../', import.meta.url)), data = join(repo, 'docs/v9/data/answers');
const args = process.argv.slice(2), opt = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const only = opt('only')?.split(','), out = opt('out') ?? join(data, 'browser_time.json'), [site] = args;
assert.ok(site, 'give the address of the site');
const run = (cmd, ...a) => { try { return execFileSync(cmd, a, { encoding: 'utf8' }).trim(); } catch { return null; } };
const mains = () => { const dir = '/sys/class/power_supply'; return existsSync(dir) ? readdirSync(dir).filter((d) => existsSync(join(dir, d, 'online'))).some((d) => readFileSync(join(dir, d, 'online'), 'utf8').trim() === '1') : null; };

const browser = await chromium.launch();
const seconds = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')).seconds : {};
let host = null;
try {
  for (const id of readdirSync(data, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).filter((d) => !only || only.includes(d))) {
    const runs = readFileSync(join(data, id, 'runs.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    const family = JSON.parse(readFileSync(join(data, id, 'spec.json'), 'utf8')).family;
    const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
    await page.goto(`${site}?view=workbench&question=${id}`);
    const start = page.getByTestId('rs-again-start');
    await start.waitFor();
    let what = `all ${runs.length} runs`;
    if (family !== 'planning') {
      const work = new Map();
      for (const r of runs) work.set(r.scenario_index, (work.get(r.scenario_index) ?? 0) + r.metrics.compute_ms);
      const typical = [...work].sort((a, b) => a[1] - b[1])[Math.floor(work.size / 2)][0];
      const chart = page.getByTestId('pair-chart'), at = async () => (await start.innerText()).match(/ (\d+) /)[1];
      await chart.focus(); await page.keyboard.press('Home');
      for (let i = 0; i < work.size && await at() !== String(typical + 1); i++) await page.keyboard.press('ArrowRight');
      assert.equal(await at(), String(typical + 1), `${id}: the chart does not reach column ${typical + 1}`);
      what = `drive ${typical + 1}, once with each method`;
    }
    await page.waitForLoadState('networkidle');
    const t0 = performance.now();
    await start.click();
    await page.getByTestId('rs-again-says').getByText(/came out|It stopped/).waitFor({ timeout: 1_800_000 });
    const s = Math.round((performance.now() - t0) / 100) / 10, says = await page.getByTestId('rs-again-says').innerText();
    assert.match(says, /came out exactly the same/, id);
    seconds[id] = { s, what, says };
    host ??= await page.evaluate(() => ({ user_agent: navigator.userAgent, cores: navigator.hardwareConcurrency, device_memory_gb: navigator.deviceMemory ?? null }));
    console.log(id, seconds[id]);
    writeFileSync(out, `${JSON.stringify({ made_by: 'lab_web/tools/v9/answer_times.mjs', date: new Date().toISOString().slice(0, 10), commit: run('git', '-C', repo, 'rev-parse', '--short', 'HEAD'),
      conditions: { cpu: cpus()[0].model, ...host, browser: browser.version(), headless: true, on_mains: mains(), power_profile: run('powerprofilesctl', 'get') }, seconds }, null, 2)}\n`);
    await page.context().close();
  }
} finally { await browser.close(); }
