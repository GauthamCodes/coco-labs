# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""R6.A7: the leaderboard re-verify plan (tools/r2/reverify_plan.py): a matrix of only the entries that need it."""
import importlib.util
import json
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[2]


def _load():
    sys.path[:0] = [str(REPO / 'tools' / 'r2'), str(REPO / 'coco_lab')]
    spec = importlib.util.spec_from_file_location('reverify_plan', REPO / 'tools' / 'r2' / 'reverify_plan.py')
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_every_committed_entry_is_planned_and_all_selects_all(tmp_path):
    rp = _load()
    entries = sorted(REPO.glob('leaderboard/results/*/*/result.json'))
    p = rp.plan(force_all=True)
    assert p['total'] == len(entries) == p['count'] > 0
    assert all(r['reasons'] == ['all (requested)'] or r['reasons'][0] == 'all (requested)' for r in p['entries'])


def test_the_matrix_names_one_job_per_suite_and_entry(tmp_path):
    rp = _load()
    out = tmp_path / 'gho'
    rp.main(['--all', '--github-output', str(out)])
    lines = dict(x.split('=', 1) for x in out.read_text().splitlines())
    m = json.loads(lines['matrix'])
    assert int(lines['count']) == len(m['include'])
    keys = [(j['suite'], j['name']) for j in m['include']]
    assert len(keys) == len(set(keys))                       # one job per suite x entry
    assert all(set(j) == {'suite', 'name', 'kind', 'merge_base', 'mode', 'baseline', 'family', 'sample', 'shard'}
               for j in m['include'])
    assert all(j['shard'] == '0/1' for j in m['include'])    # per change: one job, sampled
    assert all(0 < j['sample'] <= 1 and (j['mode'] == 'bench') == bool(j['baseline']) for j in m['include'])


def test_a_changed_version_or_input_is_the_reason_and_nothing_else_is():
    rp = _load()
    p = rp.plan()
    for r in p['entries']:
        assert r['reverify'] == bool(r['reasons'])
        for why in r['reasons']:
            assert why.startswith(('versions:', 'changed since', 'verified at')), why


def _matrix(rp, tmp_path, *args):
    out = tmp_path / 'gho'
    if out.exists():
        out.unlink()
    rc = rp.main(['--github-output', str(out), *args])
    if rc:
        return rc, None
    lines = dict(x.split('=', 1) for x in out.read_text().splitlines())
    return rc, json.loads(lines['matrix'])['include']


def test_the_weekly_full_run_covers_every_run_in_one_hour_shards_and_two_batches(tmp_path):
    """V3 (Gautham, 2026-12-01): every run of every entry weekly, each job within its budget, within 256 jobs."""
    rp = _load()
    rc, _ = _matrix(rp, tmp_path, '--full')
    assert rc == 1                                            # one batch would exceed GitHub's 256-job matrix
    jobs = []
    for b in ('0/2', '1/2'):
        rc, m = _matrix(rp, tmp_path, '--full', '--batch', b)
        assert rc == 0 and len(m) <= rp.MATRIX_MAX
        jobs += m
    assert len({(j['suite'], j['name'], j['shard']) for j in jobs}) == len(jobs)   # no shard twice
    by = {}
    for j in jobs:
        assert j['sample'] == 1.0
        k, n = map(int, j['shard'].split('/'))
        by.setdefault((j['suite'], j['name']), set()).add((k, n))
    assert len(by) == rp.plan(force_all=True)['total']        # every entry
    for shards in by.values():                                # every shard of each entry, so every run
        n = next(iter(shards))[1]
        assert shards == {(k, n) for k in range(n)}
    for r in rp.plan(force_all=True)['entries']:              # each shard fits one job's budget
        if r['mode'] == 'bench':
            n = max(1, -(-r['cpu_min'] // rp.JOB_CPU_MIN))
            assert r['cpu_min'] / n <= rp.JOB_CPU_MIN


def test_the_board_label_counts_the_runs_each_change_re_verifies():
    """'sample-verified (k of n runs)': k as experiments verify --sample draws it, per part."""
    rp = _load()
    doc = json.loads((REPO / 'leaderboard/results/arena-nav-50/mcl_augmented/result.json').read_text())
    v = rp.verification(doc)
    runs = rp.runs_of(doc, 'mcl_augmented')
    sample = rp.how(doc)['sample']
    assert v['per_change'] == 'sample' and v['total'] == sum(runs.values())
    assert v['checked'] == sum(max(1, round(n * sample)) for n in runs.values()) < v['total']
    small = json.loads((REPO / 'leaderboard/results/arena-nav-50/astar/result.json').read_text())
    assert rp.verification(small)['per_change'] == 'full'

