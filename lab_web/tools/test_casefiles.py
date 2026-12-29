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

"""The Case Files (M3.3): the evidence check extended to them, the inventory, the budget."""

import copy
import math
import os
import re
import sys

import pytest

sys.path.insert(0, os.path.dirname(__file__))
import casefiles as C  # noqa: E402
import missions  # noqa: E402


@pytest.fixture(scope='module')
def loaded():
    return C.load()


def test_every_case_file_passes_the_check(loaded):
    doc, index = loaded
    assert C.text_problems(doc) == []
    assert C.inventory_problems(doc, index) == []


def test_a_sentence_without_evidence_fails_the_check(loaded):
    doc, _ = loaded
    bad = copy.deepcopy(doc)
    bad['groups'][0]['explain'].append({'label': 'MEASURED', 'text': 'a claim', 'evidence': []})
    assert any('cites nothing' in p for p in C.text_problems(bad))
    bad['groups'][0]['explain'][-1]['evidence'] = ['docs/RESULTS.md "No such heading anywhere"']
    assert any('0 headings' in p for p in C.text_problems(bad))


def test_an_unresolved_question_stays_unresolved(loaded):
    doc, _ = loaded
    bad = copy.deepcopy(doc)
    g = next(g for g in bad['groups'] if g.get('unresolved'))
    g['unresolved'][0]['label'] = 'MEASURED'
    assert any('must stay labelled UNRESOLVED' in p for p in C.text_problems(bad))


def test_a_label_outside_the_learner_set_fails(loaded):
    doc, _ = loaded
    bad = copy.deepcopy(doc)
    bad['groups'][0]['explain'][0]['label'] = 'PROVEN'
    assert any('not a learner label' in p for p in C.text_problems(bad))


def test_a_missing_recording_or_an_oversized_file_fails(loaded):
    doc, index = loaded
    bad = copy.deepcopy(index)
    gone = bad['casefiles'].pop(0)
    assert any(gone['id'] in p for p in C.inventory_problems(doc, bad))
    bad = copy.deepcopy(index)
    bad['casefiles'][0]['bytes'] = C.PER_FILE_BUDGET + 1
    assert any('over the per-file budget' in p for p in C.inventory_problems(doc, bad))


def test_the_inventory_is_every_recording_the_committed_data_names(loaded):
    doc, index = loaded
    groups = {}
    for e in index['casefiles']:
        groups.setdefault(e['group'], []).append(e)
    assert len(groups['lab4-search']) == 16 + 1          # the matrix and its void
    assert len(groups['lab5-move']) == 54
    assert len(groups['lab1-runs']) == 3
    assert len(groups['lab2-kidnap']) == 23               # 20 valid + 3 void, as the record holds
    assert index['total_bytes'] <= C.TOTAL_BUDGET


def test_every_cited_checksum_was_checked_by_its_labs_definition(loaded):
    _, index = loaded
    for e in index['casefiles']:
        if e['group'] in ('lab4-search', 'lab5-move', 'lab1-runs') and not e['case'].get('void'):
            assert e['checksum']['checked'], e['id']
            assert e['checksum']['definition'] in ('p05_sha_dir', 'lab5_bag_0', 'export_dir_sha256')


def test_every_generated_fact_cites_committed_evidence(loaded):
    _, index = loaded
    heads = missions.headings()
    n = 0
    for e in index['casefiles']:
        for f in C.facts(e):
            assert f['label'] in C.LABELS and f['evidence']
            for r in f['evidence']:
                missions.resolve(r, heads)
            n += 1
    assert n >= len(index['casefiles'])


def test_run15_is_its_nine_reproductions(loaded):
    site = C.site_json(*loaded)
    g = next(g for g in site['groups'] if g['id'] == 'run15')
    assert len(g['members']) == 9 and all('mislocalised' in m for m in g['members'])
    assert any('UNRESOLVED' == u['label'] for u in g['unresolved'])


def test_the_model_side_names_the_same_scenario(loaded):
    site = C.site_json(*loaded)
    lab5 = next(g for g in site['groups'] if g['id'] == 'lab5-move')
    c = next(c for c in lab5['casefiles'] if c['id'] == 'lab5_crossing_dwb_1')
    assert 'cfg=move.scenario=crossing' in c['compare'] and 'cfg=move.controller=dwa' in c['compare']
    lab4 = next(g for g in site['groups'] if g['id'] == 'lab4-search')
    c = next(c for c in lab4['casefiles'] if c['id'] == 'lab4_a1_fixed_red')
    assert 'cfg=mission.truth=bay_1' in c['compare'] and 'cfg=mission.start=red' in c['compare']


def test_what_happened_after_nav2_gave_up_is_said_too(loaded):
    """In five drives the person went on, through a COCO that stood (docs/v8.0.1/data/recorded_drives.txt)."""
    _, index = loaded
    told = {e['id']: ' '.join(f['text'] for f in C.facts(e)) for e in index['casefiles'] if e['case'].get('lab') == 5}
    gave_up = {i for i, t in told.items() if 'After that the person walked through it: in Gazebo they have no body.' in t}
    assert gave_up == {f'lab5_oncoming_rpp_{k}' for k in range(1, 6)}
    assert 'Until then, the closest it came to anything was 24.2 cm. After that' in told['lab5_oncoming_rpp_1']
    # and where nothing happened later, the sentence is the short one
    assert 'The closest it came to anything was 36.0 cm.' in told['lab5_crossing_dwb_1'] and 'After that' not in told['lab5_crossing_dwb_1']


def test_run_15_stood_as_far_away_as_its_two_places_say(loaded):
    """3.45 m, said as 3.4 until v8.0.1; the nine drives that recreate it are told 3.40."""
    site = C.site_json(*loaded)
    said = ' '.join(e['text'] for e in next(g for g in site['groups'] if g['id'] == 'run15')['explain'])
    (x, y), (u, v) = [tuple(map(float, p)) for p in re.findall(r'\((-?[\d.]+), (-?[\d.]+)\)', said)]
    assert f'{math.hypot(x - u, y - v):.1f} metres away' in said


# -- v8.0.1, the ninth look ----------------------------------------------------------

VOID = ('lab2_kidnap_recovery_k1_void1', 'lab2_kidnap_recovery_k2_void2', 'lab2_kidnap_shipped_k1_void1',
        'lab4_b3_colours_s7_red_void_1')


def _site_cases(loaded):
    return {c['id']: c for g in C.site_json(*loaded)['groups'] for c in g['casefiles']}


def test_every_fact_on_the_site_carries_its_resolved_evidence(loaded):
    """C2: the page links a fact's evidence; a RESULTS heading must reach the site resolved, as explain's do."""
    heads = missions.headings()
    cases = _site_cases(loaded)
    for cid in VOID:
        assert cases[cid]['facts'], cid
        for f in cases[cid]['facts']:
            assert f['resolved'] and all(r.startswith('docs/RESULTS.md > ') for r in f['resolved']), (cid, f)
    for cid, c in cases.items():
        for f in c['facts']:
            assert f['resolved'] == [missions.resolve(r, heads) for r in f['evidence']], cid


def test_a_fact_whose_evidence_does_not_resolve_fails_the_check(loaded, monkeypatch):
    """C2: the check reads the generated facts too, not only the text of cases.yaml."""
    doc, index = loaded
    assert C.text_problems(doc, index) == []
    real = C.facts
    monkeypatch.setattr(C, 'facts', lambda e: [dict(f, evidence=['docs/RESULTS.md "No such heading anywhere"']) for f in real(e)])
    assert any('facts' in p and '0 headings' in p for p in C.text_problems(doc, index))
    monkeypatch.setattr(C, 'facts', lambda e: [dict(f, label='PROVEN') for f in real(e)])
    assert any('facts' in p and 'not a learner label' in p for p in C.text_problems(doc, index))


def test_the_model_side_of_a_kidnap_has_its_own_arms_setting(loaded):
    """C3: the shipped arm runs with no random guesses, the recovery arm with them."""
    cases = _site_cases(loaded)
    for cid, c in cases.items():
        if not cid.startswith('lab2_kidnap_'):
            continue
        cfg = [x for x in c['compare'].split('&') if x.startswith('cfg=localise.mcl.injection=')]
        want = 'none' if '_shipped_' in cid else 'augmented'
        assert cfg == [f'cfg=localise.mcl.injection={want}'], (cid, c['compare'])


def test_the_model_side_of_a_lab1_drive_uses_its_own_planner(loaded):
    """C3: the Arena would plan with A* by default; each drive names the planner it was driven with."""
    cases = _site_cases(loaded)
    for planner in ('astar', 'dijkstra', 'greedy'):
        q = cases[f'lab1_run_{planner}']['compare']
        assert f'&planner={planner}' in q and 'goal=2.5,6.0' in q, q
