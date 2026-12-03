// Copyright 2026 Gautham Anil
// SPDX-License-Identifier: Apache-2.0
// node tools/v4/answer_evidence.mjs OUT_JSON PYTHON [RUNS_PER_METHOD] [TEMPLATE_ID]
// Use the same native runner and report formatter as the browser. Default: all planned runs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createServer } from 'vite';

const [out, python, limit, templateId] = process.argv.slice(2);
assert.ok(out && python);
const samples = limit === undefined ? null : Number(limit);
assert.ok(samples === null || (Number.isSafeInteger(samples) && samples > 0));
const repo = resolve('..');
const vite = await createServer({ server: { middlewareMode: true, ws: false }, appType: 'custom' });
try {
  const { QUESTIONS } = await vite.ssrLoadModule('/src/workbench/questions.ts');
  const { finding } = await vite.ssrLoadModule('/src/workbench/answer.ts');
  const { label } = await vite.ssrLoadModule('/src/workbench/spec.ts');
  assert.ok(QUESTIONS.length >= 8);
  const included = templateId ? QUESTIONS.filter(q => q.id === templateId) : QUESTIONS;
  assert.ok(included.length > 0, 'unknown template');
  const reports = [];
  for (const q of included) {
    const r = spawnSync(python, ['-P', '-c', `
import json, sys
from coco_lab import experiments as ex
item = json.load(sys.stdin)
p = ex.plan(item["spec"])
assert item["metric"] in p["spec"]["metrics"]
ds = p["runs"]
if item["limit"] is not None:
    ds = [d for d in ds if d["scenario_index"] < item["limit"]]
    p = {**p, "runs": ds}
rows = ex.run_all(p)
summary = ex.summarise(p, rows)
print(json.dumps({"summary": summary, "plan": p["spec"], "runs": len(rows),
                  "failures": sum(not r["success"] for r in rows)}, allow_nan=False))
`], { input: JSON.stringify({ ...q, limit: samples }), encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, PYTHONPATH: join(repo, 'coco_lab'), PYTHONDONTWRITEBYTECODE: '1' } });
    assert.equal(r.status, 0, r.stderr || String(r.error));
    const result = JSON.parse(r.stdout);
    assert.equal(result.runs, result.summary.n_planned);
    const names = new Map(result.plan.algorithms.map(a => [a.id, a.label || label(a.id)]));
    const words = finding(result.summary, q.metric, q.measure, names);
    assert.ok(words, q.id);
    assert.doesNotMatch(words, /NaN|Infinity|undefined\b(?! when)/);
    reports.push({ template: q.id, spec: q.spec, metric: q.metric, ...result, finding: words });
    writeFileSync(out, JSON.stringify({ runs_per_method_limit: samples, reports }, null, 2) + '\n');
    console.log(q.id, result.runs, 'runs,', result.failures, 'failures');
  }
} finally {
  await vite.close();
}
