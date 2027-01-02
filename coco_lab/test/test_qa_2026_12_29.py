# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""QA 2026-12-29: specs from the experiment form that ran wrongly instead of being refused."""

from pathlib import Path

from coco_lab import experiments as ex
import pytest

WORLDS = Path(__file__).resolve().parents[2] / 'worlds'


@pytest.fixture(autouse=True)
def _worlds(monkeypatch):
    monkeypatch.setenv('COCO_WORLDS', str(WORLDS))


def _spec(**kw):
    s = {'schema': ex.SCHEMA, 'world': 'coco_arena_v1', 'family': 'planning',
         'algorithms': [{'name': 'astar'}, {'name': 'dijkstra'}],
         'scenarios': {'kind': 'sampled', 'n': 3, 'seed': 2}, 'seed': 1}
    s.update(kw)
    return s


def test_the_same_setting_varied_twice_is_refused():
    """It ran every run three times, shown as nine settings."""
    sweep = {'params': [{'name': 'inflation_radius', 'values': [0.4, 0.5, 0.6]},
                        {'name': 'inflation_radius', 'values': [0.4, 0.5, 0.6]}]}
    with pytest.raises(ex.SpecError, match='inflation_radius.*twice'):
        ex.plan(_spec(sweep=sweep))


def test_a_setting_that_no_method_has_is_refused():
    """Weighted A*'s heuristic_weight, swept with no weighted A*: copies of every run."""
    sweep = {'params': [{'name': 'heuristic_weight', 'values': [1.5, 2.0]}]}
    with pytest.raises(ex.SpecError, match='heuristic_weight'):
        ex.plan(_spec(sweep=sweep))
    ex.plan(_spec(algorithms=[{'name': 'weighted_astar'}], sweep=sweep))   # one that has it runs


@pytest.mark.parametrize('field', ['min_separation_m', 'min_clearance_m'])
@pytest.mark.parametrize('value', [None, 'abc', -1, True])
def test_a_route_length_that_is_no_number_is_refused(field, value):
    """An emptied field came as null and ended in a TypeError deep in the sampler."""
    with pytest.raises(ex.SpecError, match=field):
        ex.plan(_spec(scenarios={'kind': 'sampled', 'n': 3, 'seed': 2, field: value}))


def test_no_rods_or_rounds_ticked_is_refused():
    """The form counted 0 runs; the planner ran all four rods (or all twelve rounds)."""
    for sc in ({'kind': 'rounds', 'game': 'fetch_colour', 'colours': []},
               {'kind': 'rounds', 'game': 'fetch_rush', 'rounds': []}):
        with pytest.raises(ex.SpecError, match='at least one'):
            ex.plan({'schema': ex.SCHEMA, 'family': 'fulltask', 'algorithms': [{'name': 'astar'}],
                     'scenarios': sc, 'seed': 1})
