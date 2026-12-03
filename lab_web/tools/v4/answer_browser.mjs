// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/answer_browser.mjs SITE OUT [question-id]
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';

const [site, out, question = 'narrow-search'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const errors = [];
const open = async url => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.goto(url);
  return p;
};
try {
  const page = await open(site + '?view=workbench&intent=research');
  const questions = page.getByRole('combobox', {name: 'Choose a question'});
  await questions.selectOption(question);
  await page.getByRole('button', {name: 'Run this experiment', exact: true}).click();
  const report = page.getByTestId('research-answer');
  await report.waitFor({ timeout: 900000 });
  assert.equal(await report.locator('figure').count(), 2);
  const finding = await report.getByTestId('research-finding').innerText();
  assert.match(finding, /95% interval/);
  const link = await report.getByRole('link', {name: 'Reproduce this experiment'}).getAttribute('href');
  assert.ok(link);
  const digest = new URL(link).searchParams.get('d');
  assert.match(digest ?? '', /^[a-f0-9]{64}$/);
  const save = page.waitForEvent('download');
  await report.getByRole('button', {name: 'Download Markdown'}).click();
  const file = await save;
  assert.equal(file.suggestedFilename(), 'coco-answer-' + question + '.md');
  await file.saveAs(join(out, file.suggestedFilename()));
  const md = readFileSync(join(out, file.suggestedFilename()), 'utf8');
  assert.ok(md.includes(finding));
  assert.ok(md.includes(link));
  const failLinks = await report.getByRole('link', {name: /Replay run/}).count();
  const failure = failLinks ? await report.getByRole('link', {name: /Replay run/}).first().getAttribute('href') : null;
  if (failure) assert.match(failure, /xrun=\d+.*#xexp=/);
  await report.screenshot({ path: join(out, 'answer.jpg'), quality: 80 });
  await page.context().close();
  const replay = await open(link);
  const check = await replay.getByTestId('wb-link-check').innerText({ timeout: 900000 });
  assert.match(check, /Reproduced exactly/);
  assert.equal(await replay.getByTestId('research-finding').innerText(), finding);
  assert.deepEqual(errors, []);
  writeFileSync(join(out, 'browser.json'), JSON.stringify({ site, question, finding, digest, check, failLinks, errors }, null, 2) + '\n');
} finally { await b.close(); }
