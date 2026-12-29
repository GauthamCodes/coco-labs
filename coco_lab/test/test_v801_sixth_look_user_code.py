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
v8.0.1, sixth look: powers and ``print()`` in a visitor's file are as in Python.

That is ``**`` and ``pow()`` on a file's own objects, ``pow``'s keyword names, and
``print(sep=None, end=None)``. Numbers keep their exact powers, the same everywhere.
"""

from coco_lab import numerics
from coco_lab.user_code import exact_pow, load
import pytest

END = '\ndef plan(costmap, start, goal, ctx):\n    return None\n'

VEC = """
class V:
    def __init__(self, x):
        self.x = x
    def __pow__(self, n, mod=None):
        return V(self.x ** n if mod is None else pow(self.x, n, mod))
    def __rpow__(self, b):
        return ('r', b, self.x)
A = (V(3) ** 2).x
B = pow(V(2), 10).x
C = 2 ** V(5)
D = pow(V(3), 4, 5).x
E = pow(base=2, exp=10)
F = pow(base=3, exp=4, mod=5)
G = 2.0 ** V(1)
w = V(4)
w **= 3
H = w.x
"""


def names(source):
    return load(source + END).namespace


def test_own_objects_power_as_in_python():
    n = names(VEC)
    assert (n['A'], n['B'], n['C'], n['D'], n['E'], n['F'], n['G'], n['H']) == \
        (9, 1024, ('r', 2, 5), 1, 1024, 1, ('r', 2.0, 1), 64)


def test_what_cannot_be_powered_says_so_as_python_does():
    said = r"unsupported operand type\(s\) for \*\* or pow\(\): 'list' and 'int'"
    with pytest.raises(TypeError, match=said):
        exact_pow([1], 2)
    with pytest.raises(TypeError):
        exact_pow('a', 2.0)


def test_numbers_keep_their_exact_powers():
    assert exact_pow(2.0, 0.25) == numerics.power(2.0, 0.25)
    assert exact_pow(1.1, 10) == numerics.power(1.1, 10) and type(exact_pow(2, 3)) is int
    assert exact_pow(True, 2) == 1 and type(exact_pow(True, 2)) is int
    assert exact_pow(2, -1) == 0.5 and exact_pow(base=2, exp=10) == 1024
    assert exact_pow(3, -1, 7) == 5 and exact_pow(base=2, exp=10, mod=1000) == 24
    with pytest.raises(ValueError):
        exact_pow(-8.0, 1 / 3)      # complex in Python; an error here, as before
    with pytest.raises(OverflowError):
        exact_pow(10, 10 ** 9)


def test_print_takes_none_as_its_defaults():
    m = load('def plan(c, s, g, ctx):\n    print("a", "b", sep=None, end=None)\n'
             '    print("c", "d", sep="-", end="!\\n")\n    print("e", sep=None)\n'
             '    return None\n')
    m.fn(None, None, None, None)
    assert m.console.text() == 'a b\nc-d!\ne\n'
