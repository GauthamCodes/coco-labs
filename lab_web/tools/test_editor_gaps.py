# Copyright 2026 Gautham Anil
# SPDX-License-Identifier: Apache-2.0
"""
v8.0.1: a gap is as wide in one place as in another.

The editor's model (src/editor/model.ts) writes the floor, coco_lab.level_check judges it. A gap of half a metre passed or not by where it began: a piece that
ended on the line between two squares filled one more of them or not, as the last digit of a sum had it.
"""
import json
from pathlib import Path
import subprocess

import pytest

REPO = Path(__file__).resolve().parents[2]
WRITE = """
import { newLevel, addWall, addDoor, addSolid, addGoal, toSpec } from './src/editor/model.ts';
import { readFileSync } from 'node:fs';
const depot = JSON.parse(readFileSync('../worlds/coco_depot_v1.json', 'utf-8')), out = [];
const make = (f) => { const l = addGoal({ ...newLevel(), start: { x: 1.5, y: 4.5, theta: 0 } }, [10.5, 4.5]); return toSpec(f(l), depot, { trim: true }); };   // (as the page does)
for (const x of [3, 6.5]) for (let y = .5; y <= 8; y += .5) {
  // two walls, half a metre between their ends
  out.push([`a gap at ${x}, ${y}`, make((l) => { const a = addWall(l, [x, 0], [x, y]); return y + .5 < 9 ? addWall(a, [x, y + .5], [x, 9]) : a; })]);
}
// the page's own doors, 1.2 m wide, and boxes with half a metre between them
for (let y = 1; y <= 8; y += .5) out.push([`a door at ${y}`, make((l) => addDoor(addWall(l, [6, 0], [6, 9]), [6, y]))]);
for (let x = 2.5; x <= 9.5; x += .5) out.push([`boxes at ${x}`, make((l) => [0.5, 1.5, 2.5, 3.5, 5.5, 6.5, 7.5, 8.5].reduce((m, y) => addSolid(m, 'box', [x, y - (y > 5 ? .5 : 0)]), l))]);
console.log(JSON.stringify(out));
"""


def specs():
    r = subprocess.run(['node', '--experimental-transform-types', '--disable-warning=ExperimentalWarning', '--input-type=module', '-e', WRITE], cwd=REPO / 'lab_web', capture_output=True, text=True, check=True)
    return json.loads(r.stdout)


def test_half_a_metre_is_wide_enough_wherever_it_is():
    from coco_lab.level_check import check
    said = {name: check(spec, [(10.5, 4.5)]) for name, spec in specs()}
    assert len(said) == 62
    assert [n for n, r in said.items() if not r['ok']] == []


def test_a_piece_is_as_large_in_the_file_as_it_was_drawn():
    """To a millionth of a metre: that much is taken off its ends."""
    for name, spec in specs()[:4]:
        for e in spec['kit'][4:]:
            assert e['kind'] == 'wall' and all(v == pytest.approx(round(v * 2) / 2, abs=1.1e-6) for v in e['from'] + e['to']), (name, e)
