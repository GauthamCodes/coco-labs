# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""V10: the two searches that Home and Research show are COCO's own planner's, square for square: they are run again here and compared with what is shipped."""
import gzip
import importlib.util
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCENE = HERE.parent / 'public' / 'scene'


def _tool():
    spec = importlib.util.spec_from_file_location('search_floor', HERE / 'v10' / 'search_floor.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_the_squares_their_order_and_the_paths_are_the_planners_own():
    meta, data = _tool().record()
    assert json.loads((SCENE / 'search.json').read_text()) == json.loads(json.dumps(meta))
    assert gzip.decompress((SCENE / 'search.bin.gz').read_bytes()) == data
    # and what the pages say about them
    n = meta['squares'][0] * meta['squares'][1]
    checked = [sum(1 for v in data[k * n:(k + 1) * n] if v) for k in (0, 1)]
    assert checked == [meta['astar']['checked'], meta['dijkstra']['checked']]
    assert all(not a or d for a, d in zip(data[:n], data[n:])), 'A* checks no square that Dijkstra does not'
    assert meta['astar']['cost_m'] == meta['dijkstra']['cost_m']
