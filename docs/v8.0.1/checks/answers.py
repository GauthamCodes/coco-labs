"""
Every number behind the questions of Research, once more from the stored runs (Part 2, line 8).

Medians, totals, wins, the Hodges-Lehmann shift, the paired tests and the exact test on who arrived are worked out here with NumPy, SciPy and brute force,
never with coco_lab.exp_stats, and compared with what the page reads (lab_web/src/workbench/answers.json). What a sentence says besides its numbers is
checked from the same runs. usage: answers.py
"""
from collections import Counter
import json
from pathlib import Path

import numpy as np
from scipy import stats

REPO = Path(__file__).resolve().parents[3]
OUT, PAGE = REPO / 'docs/v9/data/answers', json.loads((REPO / 'lab_web/src/workbench/answers.json').read_text())
METRIC = {'depot-search': 'expansions', 'narrow-search': 'expansions', 'search-cost': 'path_cost', 'any-angle': 'path_length_m', 'forklift-contacts': 'contacts', 'corner-time': 'time_s',
          'position-error': 'mean_err_xy_m', 'fleet-deadlocks': None}


def signed_rank(a, b):
    """Two-sided Wilcoxon signed-rank test; differences within rounding are none, ties share their rank. Up to 50 pairs every sign pattern counts."""
    d = np.array(a, float) - b
    d = d[np.abs(d) > 1e-9 * np.maximum(1, np.maximum(np.abs(a), np.abs(b)))]
    if len(d) < 6:
        return None, d
    r = stats.rankdata(np.abs(d))
    if len(d) <= 50:
        two = np.round(2 * r).astype(int)   # half ranks become whole numbers
        ways = np.zeros(two.sum() + 1, object)
        ways[0] = 1
        for k in two:
            ways[k:] = ways[k:] + ways[:-k] if k else ways * 2
        w = int(two[d > 0].sum())
        low, high = sum(ways[:w + 1]), sum(ways[w:])
        return min(1.0, 2 * min(low, high) / 2 ** len(d)), d
    return float(stats.wilcoxon(d, correction=True, mode='approx').pvalue), d


def close(x, y, tol=6e-5):
    return x is None and y is None or x is not None and y is not None and abs(x - y) <= max(tol, 1e-9 * abs(x))


bad = 0
for q, page in PAGE.items():
    spec = json.loads((OUT / q / 'spec.json').read_text())
    runs = [json.loads(x) for x in (OUT / q / 'runs.jsonl').read_text().splitlines()]
    ids = [a['id'] for a in spec['algorithms']]
    m = METRIC[q] or next(k for k in ('stuck', 'deadlocked', 'robots_stuck', 'n_stuck', 'never_arrived') if k in runs[0]['metrics']) if METRIC[q] or any(k in runs[0]['metrics'] for k in ('stuck', 'deadlocked', 'robots_stuck', 'n_stuck', 'never_arrived')) else None
    if m is None:   # the one whose two columns are the page's own pairs
        want = {p[0]: p[1:3] for p in page['pairs']}
        m = next(k for k in runs[0]['metrics'] if all(r['metrics'][k] == want[r['scenario_index']][ids.index(r['algorithm'])] for r in runs))
    by = {}
    for r in runs:
        by.setdefault(r['scenario_index'], {})[r['algorithm']] = r
    A, B = [np.array([by[i][k]['metrics'][m] for i in sorted(by)], float) for k in ids]
    okA, okB = [np.array([by[i][k]['success'] for i in sorted(by)]) for k in ids]
    p, d = signed_rank(A, B)
    full = A - B
    full[np.abs(full) <= 1e-9 * np.maximum(1, np.maximum(np.abs(A), np.abs(B)))] = 0
    i, j = np.triu_indices(len(full))
    shift = float(np.median((full[i] + full[j]) / 2))
    both = okA & okB
    pb, _ = signed_rank(A[both], B[both])
    a, b = int((okA & ~okB).sum()), int((~okA & okB).sum())
    mine = {'runs': len(runs), 'n': len(by), 'less': int((full < 0).sum()), 'more': int((full > 0).sum()), 'median0': float(np.median(A)), 'median1': float(np.median(B)), 'difference': shift, 'p': p,
            'ok0': int(okA.sum()), 'ok1': int(okB.sum()), 'total0': float(A.sum()), 'total1': float(B.sum()), 'both n': int(both.sum()), 'both median0': float(np.median(A[both])), 'both median1': float(np.median(B[both])),
            'both p': pb, 'alone a': a, 'alone b': b, 'alone p': stats.binomtest(a, a + b).pvalue if a + b else None}
    theirs = {'runs': page['runs'], 'n': page['n'], 'less': page['less'], 'more': page['more'], 'median0': page['median'][0], 'median1': page['median'][1], 'difference': page['difference'], 'p': page['p'], 'ok0': page['ok'][0], 'ok1': page['ok'][1],
              'total0': page['total'][0], 'total1': page['total'][1], 'both n': page['both']['n'], 'both median0': page['both']['median'][0], 'both median1': page['both']['median'][1], 'both p': page['both']['p'],
              'alone a': page['alone']['a'], 'alone b': page['alone']['b'], 'alone p': page['alone']['p']}
    off = {k: (mine[k], theirs[k]) for k in mine if not (close(mine[k], theirs[k]) if k not in ('p', 'both p', 'alone p') else (mine[k] is None) == (theirs[k] is None) and (mine[k] is None or abs(mine[k] / theirs[k] - 1) < 1e-6))}
    pairs = sum(1 for x in page['pairs'] if not (close(x[1], by[x[0]][ids[0]]['metrics'][m]) and close(x[2], by[x[0]][ids[1]]['metrics'][m]) and x[3] == by[x[0]][ids[0]]['success'] and x[4] == by[x[0]][ids[1]]['success']))
    bad += len(off) + pairs
    print(f'{q} ({m}): {len(mine)} numbers and {5 * len(page["pairs"])} in its table, {len(off)} and {pairs} differ', off or '')
    print('   how they ended:', {k: dict(Counter(by[i][k]['status'] for i in by)) for k in ids})
print('numbers that differ:', bad)
