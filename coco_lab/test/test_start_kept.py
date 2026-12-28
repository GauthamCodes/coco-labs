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
What an Arena keeps from one start to the next: the same answers, never shared.

worldspec.normalize and sketch.edt remember their last answers, so that the
Arena, its maps, its terrain and its hash, and the next Arena on the same world,
do not check a World Spec or build a distance map again. These tests hold that
a kept answer is bit for bit the answer worked out afresh, that every caller
gets a copy of its own, and that a refusal is still a refusal every time.
"""

import copy
import math
import os
import random
import struct

from coco_lab import numerics, sketch, worldspec
from coco_lab.arena import Arena
from coco_lab.worldspec import SpecError
import pytest
import yaml

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def _depot():
    with open(os.path.join(REPO, 'worlds', 'coco_depot_v1.yaml'), encoding='utf-8') as f:
        return yaml.safe_load(f)


def _bits(values):
    return [struct.pack('<d', v) for v in values]


def _brute(blocked, w, h):
    """Distance from each cell to the nearest blocked cell, by looking at all of them."""
    marks = [(i % w, i // w) for i in range(w * h) if blocked[i]]
    return [min((math.sqrt((x - bx) ** 2 + (y - by) ** 2) for bx, by in marks),
                default=math.inf)
            for y in range(h) for x in range(w)]


def test_edt_kept_answer_is_the_fresh_one_and_a_copy():
    rng = random.Random(11)
    for _ in range(60):
        w, h = rng.randint(1, 24), rng.randint(1, 24)
        p = rng.choice([0.0, 0.05, 0.3, 0.8, 1.0])
        blocked = bytes(1 if rng.random() < p else 0 for _ in range(w * h))
        sketch._EDT_KEPT.clear()
        first = sketch.edt(blocked, w, h)
        again = sketch.edt(blocked, w, h)
        assert _bits(first) == _bits(again) == _bits(_brute(blocked, w, h))
        assert first is not again
        first[0] = -1.0   # a caller's copy is its own
        assert _bits(sketch.edt(blocked, w, h)) == _bits(again)
        # the same cells given as booleans, or as other truthy values, are the same map
        assert _bits(sketch.edt([b == 1 for b in blocked], w, h)) == _bits(again)
        assert _bits(sketch.edt([7 * b for b in blocked], w, h)) == _bits(again)


def test_edt_keeps_only_a_few_maps():
    sketch._EDT_KEPT.clear()
    for n in range(1, 12):
        sketch.edt(bytes([1] + [0] * n), n + 1, 1)
    assert len(sketch._EDT_KEPT) <= sketch._EDT_KEEP


def test_normalize_kept_answer_is_a_fresh_copy():
    raw = _depot()
    for version in (1, 3):
        with numerics.version(version):
            worldspec._KEPT.clear()
            fresh = worldspec._normalize(copy.deepcopy(raw))
            a = worldspec.normalize(raw)
            b = worldspec.normalize(raw)
            assert repr(a) == repr(b) == repr(fresh)
            assert a is not b and a['robot'] is not b['robot']
            a['robot']['radius'] = 99.0   # a caller's copy is its own
            assert repr(worldspec.normalize(raw)) == repr(fresh)
            # the input is read, never changed
            assert repr(raw) == repr(_depot())


def test_normalize_refuses_every_time():
    bad = _depot()
    bad['robot'] = 'none'
    for _ in range(3):
        with pytest.raises(SpecError):
            worldspec.normalize(bad)
    assert not any(repr(bad) == k[0] for k in worldspec._KEPT)


def test_an_arena_built_again_is_the_same_arena():
    raw = _depot()
    sketch._EDT_KEPT.clear()
    worldspec._KEPT.clear()
    first = Arena(raw, 4, hash_version=3)
    again = Arena(raw, 4, hash_version=3)
    assert first.state_hash() == again.state_hash()
    assert _bits(first.smap.dist) == _bits(again.smap.dist)
    assert first.smap.blocked == again.smap.blocked
    assert first.spec == again.spec and first.spec is not again.spec
