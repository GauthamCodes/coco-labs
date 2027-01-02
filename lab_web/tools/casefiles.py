# Copyright 2026 Gautham Anil
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     http://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

"""
The Case Files' text, checked; the site's casefiles.json (M3.3).

    python3 lab_web/tools/casefiles.py            check; exit 1 on any problem

Reads ``lab_web/casefiles/cases.yaml`` (the text) and
``lab_web/casefiles/index.json`` (what was converted and packed). The
EVIDENCE CHECK, extended from the Learn missions (``missions.py``) to Case
Files: every explanation sentence carries a learner label and evidence that
resolves (a RESULTS.md heading matched exactly once, a committed file, or a
test function that exists); every unresolved question is labelled
UNRESOLVED and cites evidence; every RESULTS link resolves. Then the
inventory: every recording the committed data names has a packed Case File
(Lab 4: the manifest's 16 runs plus the void; Lab 5: the drive manifests'
54; Lab 1C: the three runs; Lab 2: the kidnap record's sessions), each
within the ADR 0005 budget. Per-run facts are generated here from that
committed data, each citing the file it came from. ``build_catalog.py``
runs this and refuses to build on a problem; ``test_casefiles.py`` too.
"""

import json
import os
import re
import sys
from typing import Dict, List

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import missions  # noqa: E402

REPO = missions.REPO
CASES = os.path.join(REPO, 'lab_web', 'casefiles', 'cases.yaml')
INDEX = os.path.join(REPO, 'lab_web', 'casefiles', 'index.json')
LABELS = missions.LABELS
PER_FILE_BUDGET = 20_000_000
TOTAL_BUDGET = 150_000_000
GAP_IDS = ('lidar', 'odometry', 'tracking')


class CaseFileError(ValueError):
    """A Case File the site must not show."""


def load():
    import yaml
    with open(CASES, encoding='utf-8') as f:
        doc = yaml.safe_load(f)
    with open(INDEX, encoding='utf-8') as f:
        index = json.load(f)
    return doc, index


def _data(rel):
    with open(os.path.join(REPO, rel), encoding='utf-8') as f:
        return json.load(f)


# -- the text -----------------------------------------------------------------------

def text_problems(doc, index=None) -> List[str]:
    """The text of cases.yaml; with ``index``, also every per-run fact generated from it (facts())."""
    heads = missions.headings()
    out = []
    ids = set()
    for g in doc['groups']:
        gid = g.get('id', '?')
        if gid in ids:
            out.append(f'{gid}: two groups share this id')
        ids.add(gid)
        if not g.get('explain'):
            out.append(f'{gid}: no explanation')
        for i, s in enumerate(g.get('explain', [])):
            if s.get('label') not in LABELS:
                out.append(f'{gid}: explain[{i}] label {s.get("label")!r} is not a learner label')
            if not str(s.get('text', '')).strip():
                out.append(f'{gid}: explain[{i}] has no text')
            if not s.get('evidence'):
                out.append(f'{gid}: explain[{i}] cites nothing')
            for r in s.get('evidence', []):
                try:
                    missions.resolve(r, heads)
                except missions.MissionError as e:
                    out.append(f'{gid}: explain[{i}]: {e}')
        for i, u in enumerate(g.get('unresolved', [])):
            if u.get('label', 'UNRESOLVED') != 'UNRESOLVED':
                out.append(f'{gid}: unresolved[{i}] must stay labelled UNRESOLVED')
            if not u.get('evidence'):
                out.append(f'{gid}: unresolved[{i}] cites nothing')
            for r in u.get('evidence', []):
                try:
                    missions.resolve(r, heads)
                except missions.MissionError as e:
                    out.append(f'{gid}: unresolved[{i}]: {e}')
        if not g.get('results'):
            out.append(f'{gid}: no link to docs/RESULTS.md')
        for r in g.get('results', []):
            if not r.startswith('docs/RESULTS.md'):
                out.append(f'{gid}: results link {r!r} is not into docs/RESULTS.md')
            try:
                missions.resolve(r, heads)
            except missions.MissionError as e:
                out.append(f'{gid}: results: {e}')
        for rel in list(g.get('data', [])) + [g.get('facts')] + [g.get('backends')]:
            if rel and not os.path.exists(os.path.join(REPO, rel)):
                out.append(f'{gid}: no committed {rel}')
        for gap in g.get('gaps', []):
            if gap not in GAP_IDS:
                out.append(f'{gid}: unknown model gap {gap!r}')
    for e in (index or {}).get('casefiles', []):
        for i, f in enumerate(facts(e)):
            if f.get('label') not in LABELS:
                out.append(f"{e['id']}: facts[{i}] label {f.get('label')!r} is not a learner label")
            if not f.get('evidence'):
                out.append(f"{e['id']}: facts[{i}] cites nothing")
            for r in f.get('evidence', []):
                try:
                    missions.resolve(r, heads)
                except missions.MissionError as err:
                    out.append(f"{e['id']}: facts[{i}]: {err}")
    return out


# -- the inventory -------------------------------------------------------------------

def expected(doc) -> Dict[str, List[str]]:
    """Case File ids each converted group must have, from committed data alone."""
    out = {}
    for g in doc['groups']:
        src = g['source']
        k = src['kind']
        if k == 'lab1c':
            out[g['id']] = [f'lab1_{r}' for r in src['runs']]
        elif k == 'lab4':
            ids = ['lab4_' + r['id'].lower() for r in _data(src['manifest'])['runs']]
            ids += ['lab4_' + re.sub(r'[^a-z0-9]+', '_', v.lower()).strip('_') for v in src.get('void', [])]
            out[g['id']] = ids
        elif k == 'lab5':
            ids = []
            root = os.path.join(REPO, src['manifests'])
            for sc in sorted(os.listdir(root)):
                p = os.path.join(src['manifests'], sc, 'manifest.json')
                if os.path.isfile(os.path.join(REPO, p)):
                    ids += ['lab5_' + r['record']['run'].lower() for r in _data(p)['runs']]
            out[g['id']] = ids
        elif k == 'lab2_kidnap':
            out[g['id']] = None   # the sessions are directories of the runs root: checked by count below
        elif k == 'multi':
            out[g['id']] = [c['id'] for c in src['cases']]
    return out


def inventory_problems(doc, index) -> List[str]:
    out = []
    # D6: every Case File's scans come after everything else (ADR 0005, amendment D6;
    # test/casefile_layout.test.ts checks each file's content and order)
    if index.get('layout') != 'ordered':
        out.append(f"the Case Files' layout is {index.get('layout')!r}, not 'ordered' (scans after the first frame)")
    by_group: Dict[str, List[dict]] = {}
    for e in index['casefiles']:
        by_group.setdefault(e['group'], []).append(e)
        if e['bytes'] > PER_FILE_BUDGET:
            out.append(f"{e['id']}: {e['bytes']} B is over the per-file budget")
        if not os.path.isfile(os.path.join(REPO, 'lab_web', 'casefiles', e['id'] + '.mcap')):
            out.append(f"{e['id']}: listed but no lab_web/casefiles/{e['id']}.mcap")
        if not e.get('bags'):
            out.append(f"{e['id']}: cites no source bag")
    total = sum(e['bytes'] for e in index['casefiles'])
    if total > TOTAL_BUDGET:
        out.append(f'the Case Files total {total} B, over the budget')
    groups = {g['id'] for g in doc['groups']}
    for gid in by_group:
        if gid not in groups:
            out.append(f'{gid}: packed Case Files of a group cases.yaml does not have')
    for gid, ids in expected(doc).items():
        have = sorted(e['id'] for e in by_group.get(gid, []))
        if ids is None:
            sessions = _data('docs/data/lab2/kidnap_ab.json')['trials']
            if len(have) != len(sessions):
                out.append(f'{gid}: {len(have)} Case Files for {len(sessions)} recorded sessions')
        elif sorted(ids) != have:
            out.append(f'{gid}: missing {sorted(set(ids) - set(have))}, extra {sorted(set(have) - set(ids))}')
    return out


# -- per-run facts, from committed data ------------------------------------------------

SEARCHED = 'docs/data/lab4/replay/p05_matrix/manifest.json'
CARRIED = 'docs/data/lab2/kidnap_ab.json'
FIRST = 'docs/data/lab1c/runs.json'
#: Nav2's own names for the errors of FollowPath (nav2_msgs/action/FollowPath)
NAV2_ERRORS = {103: 'INVALID_PATH', 104: 'PATIENCE_EXCEEDED', 105: 'FAILED_TO_MAKE_PROGRESS'}


def result(entry) -> dict:
    """What was measured of one recording, from the committed data: numbers and names, for the page's own words."""
    c = entry['case']
    lab = c.get('lab')
    if c.get('void'):
        return {}
    if lab == 4:
        r = next(x for x in _data(SEARCHED)['runs'] if x['id'] == c['run'])
        rec, s = r['record'], r['summary']
        return {'colour': rec['colour'], 'looked': s['order'][:s['surveys']], 'found': s.get('discovered'),
                'outcome': rec['outcome'], 'reason': rec.get('reason'), 'home_error_m': rec.get('home_error_m'),
                'relocalisations': rec['relocalisations'], 'recoveries': rec['recoveries']}
    if lab == 5:
        r = next(x for x in _data(f"docs/data/lab5/drive/{c['scenario']}/manifest.json")['runs']
                 if x['record']['run'] == c['run'])
        m = r.get('metrics') or {}
        tr, cl, all_ = m.get('tracking_m') or {}, m.get('clearance') or {}, r['record'].get('actor_whole') or {}
        return {'controller': r['controller'], 'outcome': r['outcome'], 'error_code': r['record'].get('error_code'),
                'beside_mean_m': tr.get('mean'), 'beside_max_m': tr.get('max'), 'samples': tr.get('n'),
                'nearest_m': cl.get('min_m'), 'contact': bool(cl.get('contact')),
                # the measuring ends when Nav2 does; the recording goes on, and so did the person (v8.0.1)
                'through_later': all_.get('min_m') == 0 and bool(all_.get('after_window'))}
    if lab == 2 and c.get('session'):
        t = next(t for t in _data(CARRIED)['trials'] if t['session'] == c['session'] and not t.get('void'))
        return {'arm': t['arm'], 'target': t['target'], 'to_map': t['to_map'], 'recovered': t['recovered'],
                'recovery_s': t['recovery_s'], 'duration_s': t['duration_s'], 'off_m': t['err_xy'][-1]}
    if lab == 1:
        r = next(x for x in _data(FIRST)['runs'] if os.path.basename(x['dir']) == c['run'])
        return {'outcome': (r.get('live_checks') or {}).get('end', {}).get('lab_phase')}
    return {}


def _far(metres: float) -> str:
    """A distance as one says it: centimetres below a metre."""
    return f'{100 * metres:.1f} cm' if metres < 1 else f'{metres:.1f} metres'


def _bays(names) -> str:
    n = [x.rsplit('_', 1)[1] for x in names]
    return f'bay {n[0]}' if len(n) == 1 else f"bays {', '.join(n[:-1])} and {n[-1]}"


def facts(entry) -> List[dict]:
    """Sentences about one recording, made from result() and citing the file it is from."""
    c, r = entry['case'], result(entry)
    lab = c.get('lab')
    if c.get('void'):
        if lab == 4:
            return [{'label': 'SIMULATION RESULT', 'text': 'Not counted. Recorders of earlier drives were still running and '
                     'blocked this one, so the drive was repeated.',
                     'evidence': ['docs/RESULTS.md "The searching mission in Gazebo"']}]
        why = next((t['void'] for t in _data(CARRIED)['trials'] if t['session'] == c['session'] and t.get('void')), None)
        return [{'label': 'SIMULATION RESULT', 'text': 'Not counted: the test itself went wrong' + (f' (its log says “{why}”)' if why else '')
                 + '. The try was repeated.', 'evidence': ['docs/RESULTS.md "The kidnap A/B on the real stack"']}]
    if lab == 4:
        looked, src, one = _bays(r['looked']), SEARCHED, len(r['looked']) == 1
        assert not r['found'] or r['found'] == r['looked'][-1]
        out = [f"COCO was told to fetch the {r['colour']} one. It looked in {looked}"
               + ((' and saw it there.' if one else ', and saw it in the last one.') if r['found'] else ', did not see it, and had been told to stop there.')]
        if r['relocalisations']:
            out.append('On the way home its laser did not fit the map. It turned on the spot and found its place again.')
        elif r['outcome'] != 'COMPLETE' and r['recoveries']:
            times = {1: 'once', 2: 'twice', 3: 'three times'}.get(r['recoveries'], f"{r['recoveries']} times")
            out.append(f'On the way home it asked Nav2 for a path {times} and got none.')
        if r['home_error_m'] is not None:
            out.append(f"It came home and stopped {_far(r['home_error_m'])} from its place.")
    elif lab == 5:
        src, code = f"docs/data/lab5/drive/{c['scenario']}/manifest.json", r['error_code']
        by = {'RPP': 'Regulated Pure Pursuit'}.get(r['controller'], r['controller'])
        out = [f"{by} drove COCO to the goal." if r['outcome'] == 'succeeded'
               else f"With {by}, Nav2 gave up: its error {code}, {NAV2_ERRORS.get(code, 'unknown')}."]
        if c['scenario'] == 'mislocalised':
            out.insert(0, 'COCO had been told that it was 3.4 metres from where it stood.')
        if (r['samples'] or 0) > 1:
            out.append(f"COCO was {_far(r['beside_mean_m'])} off its path on average, and {_far(r['beside_max_m'])} at most.")
            out.append('The person walked through it: in Gazebo they have no body.' if r['contact']
                       else f"Until then, the closest it came to anything was {_far(r['nearest_m'])}. After that the person walked through it: in Gazebo they have no body."
                       if r['through_later'] else f"The closest it came to anything was {_far(r['nearest_m'])}.")
    elif lab == 2 and c.get('session'):
        src, (x, y, _) = CARRIED, r['to_map']
        how = 'with random guesses added' if r['arm'] == 'recovery' else 'as COCO is set up'
        out = [f"COCO was put down at x = {x:g}, y = {y:g} on its map, {how}."]
        out.append(f"After {r['recovery_s']:.1f} seconds it knew where it was again." if r['recovered']
                   else f"After {r['duration_s']:.0f} seconds it still thought it was {_far(r['off_m'])} from where it stood.")
    elif lab == 1:
        src = FIRST
        out = ['COCO arrived.' if r['outcome'] == 'succeeded' else 'COCO got stuck, and Nav2 gave up.']
    else:
        return []
    return [{'label': 'SIMULATION RESULT', 'text': t, 'evidence': [src]} for t in out]


def compare_url(group, entry) -> str:
    """The Arena model's side of the comparison, as a URL query (the model, labelled MODEL)."""
    p = group.get('compare', {}).get('params', {})
    q = ['view=arena']
    if p.get('lens'):
        q.append(f"lens={p['lens']}")
    cfg = list(p.get('cfg', []))
    c = entry['case'] if entry else {}
    if entry and group.get('compare', {}).get('per_run_cfg_from') == 'move':
        ctl = {'DWB': 'dwa', 'MPPI': 'mppi', 'RPP': 'rpp'}[c['controller']]
        cfg += [f'move.controller={ctl}', f"move.scenario={c['scenario']}"]
    if entry and group.get('compare', {}).get('per_run_cfg_from') == 'fetch' and not c.get('void'):
        r = next(x for x in _data(group['facts'])['runs'] if x['id'] == c['run'])
        truth = (r.get('evaluator') or {}).get('truth_region')
        if truth:
            cfg.append(f'mission.truth={truth}')
        cfg.append(f"mission.start={r['record']['colour']}")
    trials = []
    if entry and group.get('compare', {}).get('per_run_kidnap_from') and c.get('session'):
        trials = [t for t in _data(CARRIED)['trials'] if t['session'] == c['session']]
        if trials:
            # each arm's own setting: the shipped AMCL adds no random guesses, the recovery arm does
            cfg = [x for x in cfg if not x.startswith('localise.mcl.injection=')]
            cfg.append('localise.mcl.injection=' + ('augmented' if trials[0]['arm'] == 'recovery' else 'none'))
    q += [f'cfg={x}' for x in cfg]
    if trials and trials[0].get('to_map'):
        x, y, th = trials[0]['to_map']
        q.append(f'kidnap={x},{y},{th}')
    if entry and group.get('compare', {}).get('per_run_goal_from') and lab_goal(c):
        # the drive's own planner (the Arena's ?planner=, a planner input; without it the model plans with A*)
        planner = lab_planner(c)
        if planner:
            q.append(f'planner={planner}')
        q.append('goal=' + ','.join(str(v) for v in lab_goal(c)))
    return '?' + '&'.join(q)


def lab_goal(c):
    if c.get('lab') != 1:
        return None
    r = next(x for x in _data('docs/data/lab1c/runs.json')['runs'] if os.path.basename(x['dir']) == c['run'])
    g = (r.get('meta') or {}).get('goal_map')
    return g[:2] if g else None


def lab_planner(c):
    """The planner a Lab 1 drive was driven with (its run's meta.algorithm), when it is one the Arena model has."""
    if c.get('lab') != 1:
        return None
    r = next(x for x in _data(FIRST)['runs'] if os.path.basename(x['dir']) == c['run'])
    a = (r.get('meta') or {}).get('algorithm')
    return a if a in ARENA_PLANNERS else None


#: the Arena model's planners (coco_lab.arena.PLANNERS)
ARENA_PLANNERS = ('bfs', 'dijkstra', 'astar', 'greedy', 'weighted_astar')


def site_json(doc, index) -> Dict[str, object]:
    heads = missions.headings()
    entries = {e['id']: e for e in index['casefiles']}
    groups = []
    for g in doc['groups']:
        gg = {k: g[k] for k in ('id', 'title', 'lab', 'gaps', 'results') if k in g}
        gg['results_resolved'] = [missions.resolve(r, heads) for r in g['results']]
        gg['explain'] = [dict(s, resolved=[missions.resolve(r, heads) for r in s['evidence']]) for s in g['explain']]
        gg['unresolved'] = [dict(u, label='UNRESOLVED', resolved=[missions.resolve(r, heads) for r in u['evidence']])
                            for u in g.get('unresolved', [])]
        gg['compare'] = {'what': g.get('compare', {}).get('what', ''), 'url': compare_url(g, None)}
        src = g['source']
        if src['kind'] == 'group':
            if 'cases' in src:
                ids = src['cases']
            else:
                sel = src['select']
                ids = [e['id'] for e in index['casefiles'] if e['group'] == sel['group']
                       and all(e['case'].get(k) == v for k, v in sel.items() if k != 'group')]
            gg['members'] = ids
            gg['casefiles'] = []
        else:
            gg['casefiles'] = []
            for e in index['casefiles']:
                if e['group'] != g['id']:
                    continue
                gg['casefiles'].append({
                    'id': e['id'], 'title': e['title'], 'file': f"generated/casefiles/{e['id']}.mcap",
                    'bytes': e['bytes'], 'sha256': e['sha256'], 'run_id': e['run_id'], 'bags': e['bags'],
                    'checksum': e['checksum'], 'void': bool(e['case'].get('void')),
                    'facts': [dict(f, resolved=[missions.resolve(r, heads) for r in f['evidence']]) for f in facts(e)],
                    'result': result(e), 'metadata': e['case'], 'compare': compare_url(g, e)})
        if g.get('backends'):
            gg['backends'] = backends(g['backends'])
        groups.append(gg)
    return {'schema': 'lab_web.casefiles', 'version': '1.0', 'groups': groups,
            'total_bytes': index['total_bytes']}


def backends(rel) -> List[dict]:
    """Lab 3's backend runs: ATE and F1 per backend, drive and loop closure, as results.json holds them."""
    d = _data(rel)
    out = []
    for b in sorted(d.get('backends', []), key=lambda b: (b['drive'], b['backend'], b['arm'], b['round'])):
        out.append({'backend': b['backend'], 'drive': b['drive'],
                    'loop closure': 'on' if b['arm'] == 'loop' else 'off', 'round': b['round'],
                    'map F1': round(b['f1'], 3), 'ATE RMSE (m)': round(b['ate_online_rmse'], 3)})
    return out


def problems():
    doc, index = load()
    return text_problems(doc, index) + inventory_problems(doc, index)


if __name__ == '__main__':
    ps = problems()
    for p in ps:
        print('CASEFILE', p)
    doc, index = load()
    print(f"{len(doc['groups'])} groups, {len(index['casefiles'])} Case Files, "
          f"{index['total_bytes']:,} B, {len(ps)} problems")
    sys.exit(1 if ps else 0)
