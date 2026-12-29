# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""R2.6: the leaderboard's verifier and trusted writer (tools/r2/), without running a suite."""
import importlib.util
import json
import math
from pathlib import Path

import pytest

REPO = Path(__file__).resolve().parents[2]


def _load(name):
    spec = importlib.util.spec_from_file_location(name, REPO / 'tools' / 'r2' / f'{name}.py')
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


W = _load('leaderboard_writer')
L = _load('leaderboard')


def entry(**over):
    r = {'schema': W.SCHEMA, 'verified': True, 'problems': [],
         'entry': {'suite': 'depot-nav-100', 'name': 'theta_star', 'display_name': 'Theta*',
                   'author': 'A', 'description': 'd', 'licence': 'MIT', 'family': 'planning',
                   'kind': 'submission', 'paper': None},
         'public': {'score': {'n': 100, 'successes': 100, 'path_ratio': {'n': 100, 'median': 0.98,
                                                                         'q1': 0.95, 'q3': 1.0}}},
         'held_out': {'score': {'n': 20, 'successes': 20}},
         'checks': {'deterministic': True, 'contract_problems': 0, 'claim_matches': True}}
    r.update(over)
    return r


def test_writer_accepts_a_verifier_result():
    assert W.validate(entry())['verified']


@pytest.mark.parametrize('bad', [
    {'schema': 'other'}, {'verified': 'yes'}, {'problems': ['x'] * 60},
    {'entry': {'suite': 'depot-nav-100', 'name': '../../etc', 'display_name': 'x', 'author': 'a',
               'description': 'd', 'licence': 'MIT', 'family': 'planning', 'kind': 'submission'}},
    {'entry': {'suite': 'depot-nav-100', 'name': 'ok_name', 'display_name': 'x', 'author': 'a',
               'description': 'd', 'licence': 'GPL', 'family': 'planning', 'kind': 'submission'}},
    {'public': {'score': {'n': 100, 'successes': 101}}},
    {'public': {'score': {'n': 100, 'successes': 1, 'path_ratio': {'median': float('nan')}}}},
    {'checks': {'deterministic': 'true'}},
    # R3 review: a paper link must be https:// (a PR controls its verify workflow file)
    {'entry': {'suite': 'depot-nav-100', 'name': 'ok_name', 'display_name': 'x', 'author': 'a', 'description': 'd',
               'licence': 'MIT', 'family': 'planning', 'kind': 'submission', 'paper': 'javascript:alert(1)'}},
])
def test_writer_refuses_anything_else(bad):
    with pytest.raises(W.Invalid):
        W.validate(entry(**bad))


def test_comment_is_regenerated_and_inert():
    r = entry()
    r['entry']['display_name'] = '@everyone [click](https://evil.example) <img src=x>'
    text = W.comment([('x', r)], True, 'success')
    assert 'VERIFIED' in text and '@everyone' not in text and '](https' not in text
    assert '<img' not in text
    assert 'NOT VERIFIED' in W.comment([('x', r)], False, 'success')
    assert 'NOT VERIFIED' in W.comment([('x', r)], True, 'failure')


def test_compare_ignores_only_the_machine(tmp_path):
    a, b = entry(host={'cpu': 'A'}), entry(host={'cpu': 'B'})
    (tmp_path / 'a.json').write_text(json.dumps(a))
    (tmp_path / 'b.json').write_text(json.dumps(b))
    assert W.compare(tmp_path / 'a.json', tmp_path / 'b.json') == 0
    b['public']['score']['successes'] = 99
    (tmp_path / 'b.json').write_text(json.dumps(b))
    assert W.compare(tmp_path / 'a.json', tmp_path / 'b.json') == 1


def test_scope_allows_only_the_writers_result_for_a_submitted_entry():
    sub = [f'leaderboard/submissions/depot-nav-100/theta_star/{f}'
           for f in ('algorithm.py', 'meta.yaml', 'summary.json')]
    res = 'leaderboard/results/depot-nav-100/theta_star/result.json'
    assert W.in_scope(sub) == (True, [])
    assert W.in_scope(sub + [res]) == (True, [('depot-nav-100', 'theta_star')])
    # a result for an entry the PR does not submit, or any other file: out of scope
    assert not W.in_scope(sub + ['leaderboard/results/depot-nav-100/astar/result.json'])[0]
    assert not W.in_scope(sub + ['leaderboard/index.json'])[0]
    assert not W.in_scope(sub + ['leaderboard/results/depot-nav-100/theta_star/report.md'])[0]
    assert not W.in_scope([res])[0]   # a result alone is no submission


def test_stable_ignores_the_machine_and_times_only():
    a = entry(host={'cpu': 'A'})
    b = entry(host={'cpu': 'B'})
    a['public']['score']['compute_ms'] = {'n': 1, 'median': 5.0}
    assert W.stable(a) == W.stable(b)
    b['held_out']['score']['successes'] = 19
    assert W.stable(a) != W.stable(b)


def test_held_out_seed_is_fixed_and_53_bit():
    s = L.held_out_seed('depot-nav-100', 'a' * 40)
    assert s == L.held_out_seed('depot-nav-100', 'a' * 40) and 0 <= s < 2 ** 53
    assert s != L.held_out_seed('depot-nav-100', 'b' * 40)


def test_meta_rules(tmp_path):
    d = tmp_path / 'depot-nav-100' / 'x1'
    d.mkdir(parents=True)
    (d / 'meta.yaml').write_text('author: A\ndisplay_name: X\ndescription: d\nlicence: GPL-3.0\n')
    with pytest.raises(L.SubmissionError):
        L.read_meta(d)
    (d / 'meta.yaml').write_text('author: A\ndisplay_name: X\ndescription: d\nlicence: MIT\n'
                                 'paper: http://insecure.example\n')
    with pytest.raises(L.SubmissionError):
        L.read_meta(d)
    (d / 'meta.yaml').write_text('author: A\ndisplay_name: X\ndescription: d\nlicence: MIT\n')
    assert L.read_meta(d)['licence'] == 'MIT'


def _well_formed(d):
    return (sorted(p.name for p in d.iterdir()) == ['algorithm.py', 'meta.yaml', 'summary.json']
            and L.read_meta(d)['licence'] in ('MIT', 'Apache-2.0'))


def test_every_committed_submission_is_well_formed(tmp_path):
    # submissions arrive by pull request (Gautham's Theta* is PR #31): whatever is committed under
    # leaderboard/submissions/<suite>/<name>/ must be exactly the three files. Passes with none
    # committed, and never vacuously: the rule itself is checked on a made-up submission (the Lab
    # workflow allows no skips, so this is not a skip)
    for d in sorted((REPO / 'leaderboard' / 'submissions').glob('*/*/')):
        assert _well_formed(d), d
    d = tmp_path / 'depot-nav-100' / 'mine'
    d.mkdir(parents=True)
    for f in ('algorithm.py', 'summary.json'):
        (d / f).write_text('')
    (d / 'meta.yaml').write_text('author: A\ndisplay_name: X\ndescription: d\nlicence: MIT\n')
    assert _well_formed(d)
    (d / 'extra.txt').write_text('')
    assert not _well_formed(d)


def test_the_index_is_generated_from_every_verified_result(tmp_path):
    # R3 Part A: no committed copy (a submission's verified result made it stale); every build
    # generates it (build_catalog.py), so it must be deterministic and complete
    a, b = tmp_path / 'a.json', tmp_path / 'b.json'
    L.index(a)
    L.index(b)
    assert a.read_text() == b.read_text()
    assert not (REPO / 'leaderboard' / 'index.json').exists()
    listed = {(r['entry']['suite'], r['entry']['name'])
              for rows in json.loads(a.read_text())['boards'].values() for r in rows}
    for p in (REPO / 'leaderboard' / 'results').glob('*/*/result.json'):
        r = json.loads(p.read_text())
        assert ((r['entry']['suite'], r['entry']['name']) in listed) == bool(r['verified']), p


def test_reference_rows_are_pinned_first_and_never_ranked(tmp_path):
    # R4 Part A (Gautham, 2026-11-10): the Waypoint driver and the MCL reference are references:
    # pinned first on every board, with a one-line note; only real entries are ranked after them
    out = tmp_path / 'i.json'
    L.index(out)
    boards = json.loads(out.read_text())['boards']
    seen = 0
    for rows in boards.values():
        refs = [r['entry']['reference'] is not None for r in rows]
        assert refs == sorted(refs, reverse=True), [r['entry']['name'] for r in rows]
        for r in rows:
            is_ref = r['entry']['name'] in L.REFERENCES and r['entry']['kind'] == 'builtin'
            assert (r['entry']['reference'] is not None) == is_ref
            seen += is_ref
    assert seen >= 1     # the Waypoint driver is on the control boards
    assert all(len(n) < 160 for n in L.REFERENCES.values())


def test_contributing_lists_exactly_the_verifiers_boards():
    # R3.6: CONTRIBUTING's board table is the verifier's FAMILY_SUITES (COCO-Bench v1)
    text = (REPO / 'leaderboard' / 'CONTRIBUTING.md').read_text()
    rows = {}
    for line in text.splitlines():
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if len(cells) == 4 and cells[0].startswith('`'):
            rows[cells[0].strip('`')] = [c == 'yes' for c in cells[1:]]
    fams = ('planning', 'control', 'localisation')
    want = {s: [s in L.FAMILY_SUITES[f] for f in fams]
            for s in sorted({s for f in fams for s in L.FAMILY_SUITES[f]})}
    assert rows == want


def test_every_committed_entry_names_its_host():
    # R3.9: entries made from the baselines once lacked 'host' and the Leaderboard page crashed on it
    for f in sorted((REPO / 'leaderboard' / 'results').glob('*/*/result.json')):
        assert json.loads(f.read_text()).get('host', {}).get('cpu'), f


def test_equal_paths_are_told_apart_by_the_rule_and_not_by_the_last_digit():
    # v8.0.1: A*, D* Lite and Dijkstra find paths of the same length, summed up in another order. A difference of 1e-15 put Dijkstra (67,902 squares) above A* (12,105)
    q = lambda v: {'median': v}  # noqa: E731
    row = lambda name, ratio, squares: {'entry': {'family': 'planning', 'name': name}, 'public': {'score': {  # noqa: E731
        'success_rate': 1.0, 'path_ratio': q(ratio), 'min_clearance_m': q(.25), 'expansions': q(squares)}}}
    rows = [row('dijkstra', 1.0283711490359007, 67902), row('astar', 1.0283711490359009, 12105), row('dstar_lite', 1.0283711490358998, 10848), row('theta', 1.0283711, 99999)]
    assert [r['entry']['name'] for r in sorted(rows, key=L.rank)] == ['theta', 'dstar_lite', 'astar', 'dijkstra']


def test_the_boards_stand_in_the_order_that_the_page_explains(tmp_path):
    # worked out here from the stored runs: found on the most routes, then the shorter path, more room, fewer squares, each to six digits
    out = tmp_path / 'i.json'
    L.index(out)
    boards = json.loads(out.read_text())['boards']
    for key, rows in boards.items():
        if not key.endswith(':planning'):
            continue
        s = [r['public']['score'] for r in rows if r['entry']['reference'] is None]
        told = [(-x['successes'], f"{x['path_ratio']['median']:.6f}", -round(x['min_clearance_m']['median'], 6), x['expansions']['median'] if x['expansions']['median'] is not None else math.inf) for x in s]
        assert told == sorted(told), key


def test_the_ros_2_numbers_are_those_of_the_editor(tmp_path):
    # the same file, the same panel: only the routes that ROS 2's flat map has (docs/v8.0.1/data/ros2_ends.txt)
    out = tmp_path / 'i.json'
    L.index(out)
    panel = json.loads((REPO / 'docs/v8.0.1/data/ros2_panel.json').read_text())['entries']
    shown = [r for rows in json.loads(out.read_text())['boards'].values() for r in rows if 'stack' in r]
    assert shown and all(r['stack'] == panel[r['entry']['code_sha256']] for r in shown)
    assert any('on 14 depot-nav-100 scenarios' in r['stack']['label'] for r in shown)


def _ranked(ratio, expansions, name):
    return {'entry': {'name': name, 'family': 'planning'},
            'public': {'score': {'success_rate': 1.0, 'path_ratio': {'median': ratio},
                                 'min_clearance_m': {'median': 0.25}, 'expansions': {'median': expansions}}}}


def test_equal_paths_tie_on_rounding_noise_and_fewer_squares_decide():
    # v8.0.1 sweep (B1): the planners' medians differ by ~1e-15; the page's rule then puts fewer squares first
    a = _ranked(1.0283711490359009, 12105, 'astar')
    d = _ranked(1.0283711490358998, 67902, 'dijkstra')
    assert abs(a['public']['score']['path_ratio']['median'] - d['public']['score']['path_ratio']['median']) < 2e-15
    assert [r['entry']['name'] for r in sorted([d, a], key=L.rank)] == ['astar', 'dijkstra']
    # a real difference in length still decides before the squares
    assert [r['entry']['name'] for r in sorted([_ranked(1.02, 100, 'w'), _ranked(1.01, 9000, 's')], key=L.rank)] \
        == ['s', 'w']


def test_committed_planning_boards_follow_the_rule(tmp_path):
    # v8.0.1 sweep (B1): A*, D* Lite and Dijkstra find paths of the same length; fewer squares checked come first
    out = tmp_path / 'i.json'
    L.index(out)
    boards = json.loads(out.read_text())['boards']
    for key, rows in boards.items():
        if not key.endswith(':planning'):
            continue
        names = [r['entry']['name'] for r in rows if r['entry']['name'] in ('astar', 'dstar_lite', 'dijkstra')]
        sq = {r['entry']['name']: r['public']['score']['expansions']['median'] for r in rows}
        assert names == sorted(names, key=sq.get), (key, names)


def test_contributing_says_what_the_workflows_do():
    # v8.0.1 sweep (B8, B11): the secret held-out run of ADR 0014, and what the claim command needs
    import re
    text = (REPO / 'leaderboard' / 'CONTRIBUTING.md').read_text()
    assert 'cannot do better' not in text
    assert 'ADR 0014' in text and 'second held-out set' in text and 'drawn from a secret' in text
    pinned = re.search(r'PyYAML==([\d.]+)', (REPO / 'tools/r2/verifier.Dockerfile').read_text()).group(1)
    assert f'pip install PyYAML=={pinned}' in text and 'Python 3.12' in text
    claim = text.index('leaderboard.py claim')
    assert text.index('pip install PyYAML') < claim
    w = (REPO / '.github/workflows/leaderboard-results.yml').read_text()
    assert 'COCO_HELDOUT_SECRET' in w and f'PyYAML=={pinned}' in w


def test_the_ros2_panel_is_the_one_without_the_raised_floor(tmp_path):
    """Sweep B2: the Leaderboard's "same file as a ROS 2 node" reads the same v8.0.1 panel as the
    Test your own method page (build_arena_assets.mjs), not the older one that counts the routes
    on the Depot's raised floor."""
    panel = json.loads((REPO / 'docs' / 'v8.0.1' / 'data' / 'ros2_panel.json').read_text())['entries']
    out = tmp_path / 'index.json'
    L.index(out)
    idx = json.loads(out.read_text())
    seen = 0
    for rows in idx['boards'].values() if isinstance(idx.get('boards'), dict) else []:
        for r in rows:
            sha = r['entry'].get('code_sha256')
            if 'stack' in r:
                assert r['stack'] == panel[sha]
                seen += 1
    assert seen >= 1
    assets = (REPO / 'lab_web' / 'tools' / 'build_arena_assets.mjs').read_text()
    assert "'v8.0.1', 'data', 'ros2_panel.json'" in assets
