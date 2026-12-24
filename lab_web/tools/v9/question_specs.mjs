// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
/** V9 Research: prints the experiment behind every question, as the page would run it: `node tools/v9/question_specs.mjs` in lab_web. Read by make_answers.py. */
import { createServer } from 'vite';
const s = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { QUESTIONS } = await s.ssrLoadModule('/src/workbench/questions.ts');
  console.log(JSON.stringify(QUESTIONS.map(({ id, metric, spec }) => ({ id, metric, spec }))));
} finally { await s.close(); }
