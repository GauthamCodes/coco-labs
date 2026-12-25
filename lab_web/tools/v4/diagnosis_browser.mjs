// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/diagnosis_browser.mjs SITE OUT_JSON INFLATION_EVIDENCE_JSON
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import strict from 'node:assert/strict';

const [site, out, evidence] = process.argv.slice(2);
const { spec, diagnosis } = JSON.parse(readFileSync(evidence, 'utf8'));
const query = new URLSearchParams({ view: 'workbench', exp: Buffer.from(JSON.stringify(spec)).toString('base64url') });
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(site + '?' + query.toString());
  const row = page.getByTestId('wb-runs').getByRole('row').filter({ hasText: 'n001' });
  await row.getByRole('button', { name: 'Why did it fail?' }).click({ timeout: 120000 });
  const answer = row.getByTestId('failure-reason');
  await answer.waitFor({ timeout: 90000 });
  strict.equal(await answer.getAttribute('data-cause'), diagnosis.cause);
  const text = await answer.innerText();
  strict.match(text, /On the same map there is a way when the safety margin is taken away/);
  strict.deepEqual(errors, []);
  writeFileSync(out, JSON.stringify({ site, spec, expected: diagnosis.cause, text, errors }, null, 2) + '\n');
} finally { await browser.close(); }
