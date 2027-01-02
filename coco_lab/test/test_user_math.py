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
v8.0.1: Python in an algorithm file calculates as Python does.

The right answers come from the standard library's ``decimal`` (50 digits, correctly rounded; it
shares nothing with coco_lab.numerics) and from Python's own integers. ``math.log10(1000)`` was
2.9999999999999996 here, ``(-2.0) ** 65`` an error and ``math.tanh(1e-9)`` wrong in the 8th digit.
"""

from decimal import Decimal as D, localcontext
import math
import random

from coco_lab import user_code
from coco_lab.user_code import GuardError, load
import pytest

END = '\ndef plan(costmap, start, goal, ctx):\n    return None\n'


def names(source):
    """Return what a file defines, loaded through the guard."""
    return load(source + END).namespace


THERE = names('import math\nM = math\ndef power(x, y):\n    return x ** y\n')
M, power = THERE['M'], THERE['power']


def off(got, want):
    """Return how far ``got`` is from ``want`` (a Decimal), in units of its last place."""
    return abs(D(got) - want) / D(math.ulp(float(want)))


def test_powers_of_ten_and_two_have_whole_logarithms():
    assert [M.log10(float(f'1e{k}')) for k in range(-307, 309)] == list(range(-307, 309))
    assert [M.log2(2.0 ** k) for k in range(-1074, 1024)] == list(range(-1074, 1024))
    assert int(M.log10(1000)) == 3 and int(M.log2(2 ** 29)) == 29


def test_whole_powers_are_pythons():
    assert power(-2.0, 65) == -36893488147419103232.0 and power(-1.0, 101) == -1.0
    assert power(2, 5000) == 2 ** 5000 and power(-3, 201) == (-3) ** 201
    assert power(2, -1) == 0.5 and power(10, -3) == 0.001 and power(1.1, 10) == 1.1 ** 10
    assert power(True, 2) == 1 and type(power(True, 2)) is int
    there = names('A = pow(2, 10, 1000)\nB = pow(3, -1, 7)\nC = pow(2.0, 3)\nD = pow(7, 2)\n')
    assert (there['A'], there['B'], there['C'], there['D']) == (24, 5, 8.0, 49)
    assert type(M.pow(2, 3)) is float


def test_what_python_raises_is_raised():
    for x, y, error in ((0.0, -1, ZeroDivisionError), (0, -2, ZeroDivisionError),
                        (1e200, 2, OverflowError), (10.0, 400, OverflowError),
                        (1e300, 1.5, OverflowError), (-8.0, 1 / 3, ValueError)):
        with pytest.raises(error):
            power(x, y)
    with pytest.raises(ValueError, match='abs'):
        power(-8.0, 1 / 3)
    with pytest.raises(OverflowError, match='binary digits'):
        power(10, 10 ** 9)   # Python would fill the memory with it
    for f in (M.log2, M.log10, M.log1p, M.asin):
        with pytest.raises(ValueError):
            f(-2.0)
    for f in (M.sinh, M.cosh, M.expm1):
        with pytest.raises(OverflowError):
            f(1000.0)


def test_the_edges_are_pythons():
    inf, nan = math.inf, math.nan
    for x in (-inf, -3.0, -1.0, -0.5, -0.0, 0.0, 0.5, 1.0, 3.0, inf, nan):
        for y in (-inf, -3.0, -2.0, -0.5, 0.0, 0.5, 1.0, 2.0, 3.0, inf, nan):
            try:
                want = x ** y
            except (ZeroDivisionError, OverflowError) as e:
                with pytest.raises(type(e)):
                    power(x, y)
                continue
            if isinstance(want, complex):
                with pytest.raises(ValueError):
                    power(x, y)
                continue
            assert repr(power(x, y)) == repr(want), (x, y)
    for name in ('sinh', 'cosh', 'tanh', 'expm1', 'log1p', 'asin'):
        for x in (0.0, -0.0, inf, nan) if name != 'asin' else (0.0, -0.0, 1.0, -1.0, nan):
            assert repr(getattr(M, name)(x)) == repr(getattr(math, name)(x)), (name, x)


def points(n=400):
    """Return arguments of every size, the same in every run."""
    rnd = random.Random(801)
    out = [rnd.uniform(-3, 3) for _ in range(n)] + [rnd.uniform(-60, 60) for _ in range(n)]
    out += [rnd.choice((-1, 1)) * 10 ** rnd.uniform(-15, 0) for _ in range(n)]
    return out + [1e-9, -1e-9, 1e-16, 1e-300]


#: name -> (the right answer in Decimal, where it is defined, the error allowed in ulp)
RIGHT = {
    'exp': (lambda x: x.exp(), lambda x: True, 1.0),
    'log': (lambda x: x.ln(), lambda x: x > 0, 1.0),
    'log2': (lambda x: x.ln() / D(2).ln(), lambda x: x > 0, 1.0),
    'log10': (lambda x: x.log10(), lambda x: x > 0, 1.0),
    'log1p': (lambda x: (1 + x).ln(), lambda x: x > -1, 1.0),
    'expm1': (lambda x: x.exp() - 1, lambda x: True, 1.0),
    'sinh': (lambda x: (x.exp() - (-x).exp()) / 2, lambda x: True, 2.0),
    'cosh': (lambda x: (x.exp() + (-x).exp()) / 2, lambda x: True, 2.0),
    'tanh': (lambda x: ((2 * x).exp() - 1) / ((2 * x).exp() + 1), lambda x: True, 2.0),
}


@pytest.mark.parametrize('name', RIGHT)
def test_a_function_against_decimal(name):
    right, defined, allowed = RIGHT[name]
    with localcontext() as c:
        c.prec = 50 if name not in ('expm1', 'sinh', 'tanh', 'log1p') else 350
        worst = max((off(getattr(M, name)(x), right(D(x))), x) for x in points() if defined(x))
    assert worst[0] < allowed, worst


def test_asin_against_the_sine_series():
    with localcontext() as c:
        c.prec = 50
        for x in [math.sin(v) for v in points(150)] + [0.5, 0.9999999]:
            y = M.asin(x)
            term = total = D(y)   # sin(y) = y - y^3/3! + ...: right for the y we were given
            for k in range(1, 40):
                term *= -D(y) * D(y) / (2 * k * (2 * k + 1))
                total += term
            slope = (1 - D(x) * D(x)).sqrt()
            if slope > D('0.001'):
                assert abs((total - D(x)) / slope) / D(math.ulp(y)) < 1, x


def test_fractional_powers_against_decimal():
    rnd = random.Random(802)
    pairs = [(rnd.uniform(0, 9), rnd.uniform(-9, 9)) for _ in range(500)]
    pairs += [(10 ** rnd.uniform(-30, 30), rnd.uniform(-9, 9)) for _ in range(500)]
    pairs += [(float(k * k), 1.5) for k in range(2, 300)] + [(1 + 1e-9, 1e9), (0.999999, -3e5)]
    with localcontext() as c:
        c.prec = 60
        worst = max((off(power(x, y), D(x) ** D(y)), x, y) for x, y in pairs)
    assert worst[0] < 1, worst
    assert [power(k * k, 1.5) for k in range(300)] == [k ** 3 for k in range(300)]


def test_whole_powers_give_the_nearest_float():
    rnd = random.Random(803)
    for _ in range(1500):
        x, n = rnd.uniform(-9, 9), rnd.randint(-200, 200)
        if abs(n * math.log10(abs(x))) > 300:
            continue   # beyond a float's range
        with localcontext() as c:
            c.prec = 60
            assert off(power(x, n), D(x) ** n) <= D('0.5000001'), (x, n)
            half = power(abs(x), n / 2)
            assert off(half, D(abs(x)) ** (D(n) / 2)) <= D('0.5000001'), (x, n)


# -- what may be written --------------------------------------------------------------------------

def test_power_assignments_work_where_pythons_do():
    there = names("""
calls = []
class Box:
    side = 3
    side **= 2
def box():
    calls.append('box')
    return b
def index():
    calls.append('index')
    return 1
def two():
    calls.append('two')
    return 2
b, rows = Box(), [[1.5, 3.0], {'k': 2}]
b.side **= 2
box().side **= two()
rows[0][index()] **= two()
rows[1]['k'] **= 5
x = 3
x **= 2 ** 2
""")
    assert there['b'].side == 9 ** 4 and there['Box'].side == 9 and there['x'] == 81
    assert there['rows'] == [[1.5, 9.0], {'k': 32}]
    assert there['calls'] == ['box', 'two', 'index', 'two']   # once each, in Python's order
    with pytest.raises(TypeError):
        names('r = [1, 2, 3]\nr[0:2] **= 2\n')


def test_a_class_may_call_the_one_it_builds_on():
    there = names("""
class Node:
    def __init__(self, cost):
        self.cost = cost
class Named(Node):
    def __init__(self, cost, name):
        super().__init__(cost)
        self.name = name
class Old(Node):
    def __init__(self, cost):
        Node.__init__(self, cost=cost + 1)
A, B = Named(2, 'a'), Old(2)
""")
    assert (there['A'].cost, there['A'].name, there['B'].cost) == (2, 'a', 3)
    for line in ('super().__class__', 'super().__init__.__globals__', 'f = super().__init__',
                 'Node.__init__.__globals__', '[].__init__()', 'g().__init__()'):
        with pytest.raises(GuardError):
            load(f'class Node:\n    def go(self):\n        {line}\n' + END)


@pytest.mark.parametrize('line,words', [
    ('import numpy as np', 'lists and math'), ('from copy import deepcopy', 'list(x)'),
    ('import time', 'ctx.time'), ('from math import erf', 'every browser'),
    ('import math\ny = math.gamma(3)', 'math.gamma is not offered'),
])
def test_a_refusal_says_what_to_write_instead(line, words):
    with pytest.raises(GuardError) as e:
        load(line + END)
    assert words in str(e.value) and f'line {len(line.splitlines())}' in str(e.value)


def test_math_has_everything_of_pythons_or_says_no():
    missing = {'acosh', 'asinh', 'atanh', 'erf', 'erfc', 'gamma', 'lgamma'}
    ours = {k for k in vars(math) if not k.startswith('_')} - user_code._NOT_IN_MATH
    assert ours == {k for k in ours if hasattr(M, k)} and missing <= user_code._NOT_IN_MATH
