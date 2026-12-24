#!/usr/bin/env python3
# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
V9 Research: the answer behind every question, worked out once and committed.

Runs each question of src/workbench/questions.ts, exactly as the page would run it, with coco_lab.experiments
(`coco experiment run`) into docs/v9/data/answers/<question>/: spec.json, runs.jsonl, summary.json, results.csv and
manifest.json. The page shows these; "Run it again here" repeats the experiment in the visitor's browser and compares
the two digests (every run's outcome, hash chain and counts). MODEL evidence: the browser's kinematic model, no ROS 2.

    python lab_web/tools/v9/make_answers.py [--workers N] [--only QUESTION ...] [--check | --page]

--check runs them again elsewhere and fails if a digest is not the committed one. --page runs nothing: it only writes
src/workbench/answers.json, the numbers the list and the first screen of an answer need, from the committed files (and
from browser_time.json, where tools/v9/answer_times.mjs wrote how long each took in a browser).
"""
import argparse
import json
import os
import statistics
import subprocess
import sys
import tempfile
import time
from pathlib import Path

REPO = Path(__file__).resolve().parents[3]
OUT = REPO / 'docs' / 'v9' / 'data' / 'answers'
PAGE = REPO / 'lab_web' / 'src' / 'workbench' / 'answers.json'
sys.path.insert(0, str(REPO / 'coco_lab'))
os.environ.setdefault('COCO_WORLDS', str(REPO / 'worlds'))

from coco_lab import exp_stats, experiments as ex  # noqa: E402


def questions():
    out = subprocess.run(['node', 'tools/v9/question_specs.mjs'], cwd=REPO / 'lab_web', check=True, capture_output=True, text=True)
    return json.loads(out.stdout)


def short(v):
    """Enough digits to draw it and to read it; the exact value is in the run."""
    return None if v is None else round(v, 4) if isinstance(v, float) else v


def page(all_questions):
    """What the list and an answer's first screen show, without fetching every run."""
    out = {}
    times = json.loads((OUT / 'browser_time.json').read_text())['seconds'] if (OUT / 'browser_time.json').exists() else {}
    for q in all_questions:
        d = OUT / q['id']
        if not (d / 'summary.json').exists():
            continue
        s = json.loads((d / 'summary.json').read_text())
        runs = [json.loads(line) for line in (d / 'runs.jsonl').read_text().splitlines()]
        ids, m = [g['algorithm'] for g in s['groups']], q['metric']
        by = {}
        for r in runs:
            by.setdefault(r['scenario_index'], {})[r['algorithm']] = r
        pairs, less, more = [], 0, 0
        for i, two in sorted(by.items()):
            a, b = (two[k]['metrics'][m] for k in ids)
            pairs.append([i, short(a), short(b), int(two[ids[0]]['success']), int(two[ids[1]]['success'])])
            if a is not None and b is not None and abs(a - b) > 1e-9 * max(1, abs(a), abs(b)):   # as exp_stats: rounding is a tie
                less, more = less + (a < b), more + (a > b)
        test, won = s['paired'][0]['metrics'][m], s['paired'][0]['success']
        both = [[two[k]['metrics'][m] for k in ids] for two in by.values() if all(two[k]['success'] for k in ids)]   # routes that both methods finished
        fair = exp_stats.wilcoxon([a for a, _ in both], [b for _, b in both])
        spec = json.loads((d / 'spec.json').read_text())
        out[q['id']] = {
            'digest': s['digest'], 'runs': s['n_runs'], 'n': len(pairs), 'names': [a['label'] for a in spec['algorithms']],
            'less': less, 'more': more, 'median': [short(g['metrics'][m]['median']) for g in s['groups']],
            'difference': short(test['hodges_lehmann']), 'p': test['p_holm'], 'ok': [g['successes'] for g in s['groups']],
            'total': [short(sum(two[k]['metrics'][m] or 0 for two in by.values())) for k in ids],
            'both': {'n': len(both), 'median': [short(statistics.median(p[k] for p in both)) for k in (0, 1)] if both else None, 'p': fair['p']},
            'alone': {'a': won['a_only'], 'b': won['b_only'], 'p': won['p_holm']},
            **({'browser_s': times[q['id']]['s']} if q['id'] in times else {}), 'pairs': pairs}
    rows = [f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False, separators=(", ", ": "))}' for k, v in out.items()]
    PAGE.write_text('{\n' + ',\n'.join(rows) + '\n}\n')
    print(f'{PAGE.relative_to(REPO)}: {len(out)} answers, {PAGE.stat().st_size} bytes')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--workers', type=int, default=max(1, (os.cpu_count() or 2) - 1))
    ap.add_argument('--only', nargs='*')
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--page', action='store_true')
    a = ap.parse_args()
    asked, bad = questions(), []
    if a.page:
        return page(asked)
    with tempfile.TemporaryDirectory() as tmp:
        for q in asked:
            if a.only and q['id'] not in a.only:
                continue
            given = Path(tmp) / f"{q['id']}.json"
            given.write_text(json.dumps(q['spec']))
            to = Path(tmp) / q['id'] if a.check else OUT / q['id']
            to.mkdir(parents=True, exist_ok=True)
            t0 = time.time()
            rc = ex.main(['run', str(given), '--out', str(to), '--workers', str(a.workers)])
            if rc:
                sys.exit(rc)
            digest = json.loads((to / 'summary.json').read_text())['digest']
            print(f"== {q['id']}: {time.time() - t0:.0f} s, digest {digest}", flush=True)
            if a.check and digest != json.loads((OUT / q['id'] / 'summary.json').read_text())['digest']:
                bad.append(q['id'])
    if bad:
        sys.exit(f'NOT the committed answers: {", ".join(bad)}')
    if not a.check:
        page(asked)


if __name__ == '__main__':
    main()
