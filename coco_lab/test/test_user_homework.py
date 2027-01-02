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
v8.0.1: files as people bring them from a course, and what the runner tells them.

A student without history tried their own code for an hour. What stopped an ordinary file, or
was told wrong or not at all, is here (docs/v8.0.1/STUDENTS.md).
"""

import math
from pathlib import Path
import random
import statistics

from coco_lab import api, exp_user
from coco_lab import experiments as E
from coco_lab.rng import Rng
from coco_lab.user_code import describe_error, GuardError, load
import pytest

REPO = Path(__file__).resolve().parents[2]
TEMPLATES = REPO / 'coco_lab/coco_lab/templates'
PLAN = 'def plan(costmap, start, goal, ctx):\n    return None\n'


def called(source, *args, seed=5):
    return load(source).call(api.Context(Rng(seed), api.Robot()), *(args or (None, None, None)))


def answer(line, head=''):
    return called(f'{head}\ndef plan(costmap, start, goal, ctx):\n    return {line}\n')


# -- what a file may import ---------------------------------------------------------------------

HOMEWORK = """from __future__ import annotations

from collections.abc import Iterable, Mapping
from dataclasses import dataclass, is_dataclass, field
from functools import cached_property, wraps
from typing import (ClassVar, DefaultDict, Deque, Final, FrozenSet, Generator, Generic, Iterator,
                    Literal, NamedTuple, Protocol, Type, TypeVar, cast)

T = TypeVar('T')
SIZE: Final = 8


class Cell(NamedTuple):
    x: int
    y: int = 0


@dataclass(order=True)
class Node:
    f: float
    cell: Cell = field(compare=False)
    parent: Node | None = field(default=None, compare=False)
    made: ClassVar[int] = 0


class Queue(Generic[T]):
    def __init__(self) -> None:
        self.items: list[T] = []

    @cached_property
    def size(self) -> int:
        return len(self.items)


class HasCost(Protocol):
    def cost(self, x: int, y: int) -> int: ...


def counted(f):
    @wraps(f)
    def g(*a, **k):
        g.calls += 1
        return f(*a, **k)
    g.calls = 0
    return g


@counted
def neighbours(c: Cell) -> Iterator[Cell]:
    yield Cell(c.x + 1)


def plan(costmap: HasCost, start, goal, ctx) -> list[Node]:
    n = Node(1.0, Cell(1, 2))
    try:
        missing
    except NameError as e:
        kind = type(e).__name__
    return [n.cell.x, next(neighbours(n.cell)).x, neighbours.calls, 'neighbours', Queue().size,
            is_dataclass(n), kind, isinstance([], Iterable), cast(int, 3)]
"""


def test_an_ordinary_homework_file_runs():
    assert called(HOMEWORK) == [1, 2, 1, 'neighbours', 0, True, 'NameError', True, 3]


@pytest.mark.parametrize('name', ['ImportError', 'NameError', 'RecursionError', 'OSError',
                                  'UnboundLocalError', 'TimeoutError', 'MemoryError', 'Warning'])
def test_python_s_own_errors_can_be_caught(name):
    assert answer(f'issubclass({name}, Exception)') is True


def test_only_the_annotations_come_from_the_future():
    with pytest.raises(GuardError, match='__future__'):
        load('from __future__ import braces_in_python\n' + PLAN)


@pytest.mark.parametrize('name', ['input', 'open', 'complex', 'globals'])
def test_a_builtin_that_is_not_offered_is_named_as_such(name):
    try:
        answer(f'{name}(1)')
    except NameError as e:
        told = describe_error(e)
    assert told['line'] == 3 and f'{name}() is not offered here' in told['message']


def test_a_name_with_a_slip_is_still_called_what_it_is():
    try:
        answer('strat')
    except NameError as e:
        told = describe_error(e)
    assert told['message'] == "name 'strat' is not defined"


def test_a_file_never_stands_in_for_another_module():
    """While it runs Python finds its module, by one name only, whatever the file calls itself."""
    import os
    import sys
    seen = []

    class Look(api.Context):

        def step(self, n=1):
            seen.append((sys.modules.get('os') is os, 'user_algorithm' in sys.modules))
    m = load("__name__ = 'os'\ndef plan(costmap, start, goal, ctx):\n    ctx.step()\n")
    m.call(Look(Rng(1), api.Robot()), None, None, None)
    assert seen == [(True, True)] and sys.modules['os'] is os
    assert 'user_algorithm' not in sys.modules


# What wraps() is given by name it reads and writes itself, where the guard cannot look: with
# assigned=('__globals__',) a file held open(), and with ('__init__',) it changed Pose2D for all.
TAKES_ALL = """from functools import wraps
from coco_lab.api import Pose2D, quaternion_from_yaw
got = {}
class Catch:
    def __setattr__(self, name, value):
        got[name] = value
class Bag:
    def update(self, d):
        got['bag'] = d
class Open:
    @property
    def __dict__(self):
        return Bag()
"""


@pytest.mark.parametrize('line', [
    "wraps(quaternion_from_yaw, assigned=('__globals__',), updated=())(Catch())",
    'wraps(object)(Open())', 'wraps(quaternion_from_yaw)(Open())',
    'wraps(quaternion_from_yaw)(Catch())',
    "wraps(Pose2D, assigned=('__init__',), updated=())(Pose2D)"])
def test_wraps_reaches_no_further_than_the_file(line):
    try:
        out = called(f'{TAKES_ALL}{line}\ndef plan(a, b, c, ctx):\n    return dict(got)\n')
        assert out == {}
    except (TypeError, GuardError):
        pass
    assert answer('Pose2D(5, 6, 7).y', 'from coco_lab.api import Pose2D') == 6


def test_wraps_does_what_it_is_there_for():
    out = called("""from functools import wraps
def counted(f):
    @wraps(f)
    def g(*a):
        g.n += 1
        return f(*a)
    return g
def twice(x):
    'Two times x.'
    return 2 * x
twice.n = 40
twice = counted(twice)
def plan(costmap, start, goal, ctx):
    return twice(4), twice.n, twice.__name__
""")
    assert out == (8, 41, 'twice')


@pytest.mark.parametrize('how,name,words,extra', [
    ('', 'twice', 'Two times x.', 40), ('updated=()', 'twice', 'Two times x.', None),
    ("assigned=('__doc__',)", 'g', 'Two times x.', 40), ('assigned=()', 'g', None, 40),
    ("assigned=('__name__', '__globals__', '__module__')", 'twice', None, 40),
    ("('__doc__',), ()", 'g', 'Two times x.', None)])
def test_wraps_takes_what_python_s_takes(how, name, words, extra):
    """``@wraps(f, updated=())`` stopped a file with "_wraps() got an unexpected keyword"."""
    m = load(f"""from functools import wraps
def twice(x):
    'Two times x.'
    return 2 * x
twice.n = 40
@wraps(twice{', ' + how if how else ''})
def g(*a):
    return twice(*a)
def plan(costmap, start, goal, ctx):
    return g
""")
    g = m.call(api.Context(Rng(5), api.Robot()), None, None, None)
    assert (g.__name__, g.__doc__, getattr(g, 'n', None), g(4)) == (name, words, extra, 8)


@pytest.mark.parametrize('line,name', [
    ('wraps()', 'wraps'), ('pow(2)', 'pow'), ('print(1, foo=2)', 'print'),
    ('getattr(1, "x", 2, 3)', 'getattr'), ('hasattr(1)', 'hasattr'),
    ('random.seed(1, 2, 3)', 'seed'), ('random.Random(1, 2)', 'Random'),
    ('math.pow(2)', 'pow'), ('math.degrees()', 'degrees')])
def test_a_wrong_call_is_named_as_the_file_named_it(line, name):
    """The message was of "_wraps()", and nobody had called anything of that name."""
    with pytest.raises(TypeError, match=rf'^{name}\(\) |^{name} expected'):
        answer(line, 'import math\nimport random\nfrom functools import wraps')


@pytest.mark.parametrize('module,cls', [
    ('collections.abc', 'Sequence'), ('typing', 'Any'), ('typing', 'Generic'),
    ('typing', 'Mapping'),
    ('functools', 'cached_property'), ('collections', 'Counter'), ('dataclasses', 'InitVar')])
def test_what_a_file_does_to_a_class_it_imports_ends_with_it(module, cls):
    """``Sequence.index = ...`` in one planner changed the result of the next, unrelated one."""
    head, asks = f'from {module} import {cls} as C', "getattr(C, 'mine', 'nothing')"
    assert answer(asks, f'{head}\nC.mine = 1') == 1
    assert answer(asks, head) == 'nothing'


def test_a_class_of_coco_lab_s_is_whole_again_for_the_next_file():
    """``dataclass(Pose2D)`` writes a new ``__init__`` and ``__repr__`` into the class it gets."""
    head, line = 'from coco_lab.api import Pose2D', 'repr(Pose2D(1, 2, 3))'
    was = answer(line, head)
    assert answer(line, f'from dataclasses import dataclass\n{head}\ndataclass(Pose2D)') != was
    assert answer(line, head) == was


@pytest.mark.parametrize('head,asks,does', [
    ('from collections.abc import Sequence, Mapping', '(isinstance({}, Sequence), '
     'isinstance((), Sequence), isinstance({}, Mapping), isinstance((), Mapping))',
     'Sequence.register(dict)\nMapping.register(tuple)'),
    ('from collections.abc import Sequence', "getattr(Sequence, 'mine', 0)",
     'type(Sequence).mine = 5'),
    ('import random', '0 <= random.random() < 1',
     'type(random).current = type(random).own = property(lambda self: None)'),
    ('import random', '0 <= random.random() < 1', 'type(random).random = 7'),
    ('from typing import Optional, Sequence',
     "(getattr(Optional, 'mine', 0), getattr(Sequence, 'mine', 0))",
     'type(Optional).mine = type(Sequence).mine = 5')])
def test_what_a_file_does_to_what_is_behind_its_imports_ends_with_it(head, asks, does):
    """Whoever writes ``Sequence.register(dict)`` told the next file that a dict is a list."""
    was = answer(asks, head)
    try:
        answer('0', f'{head}\n{does}')
    except (GuardError, AttributeError, TypeError):
        pass   # refused is as good
    assert answer(asks, head) == was


@pytest.mark.parametrize('head,line', [
    ('import collections.abc', '(len(collections.deque([1, 2])), collections.abc.Sized)'),
    ('import collections.abc as cabc', '(2, cabc.Sized)'),
    ('import collections\nimport collections.abc',
     '(len(collections.deque([1, 2])), collections.abc.Sized)'),
    ('import collections', '(len(collections.deque([1, 2])), collections.abc.Sized)'),
    ('from collections import abc', '(2, abc.Sized)'),
    ('from collections.abc import Sized', '(2, Sized)')])
def test_collections_abc_is_found_however_it_is_imported(head, line):
    from collections.abc import Sized
    assert answer(line, head) == (2, Sized)


def test_python_hands_out_no_module_past_the_guard():
    """``from collections import abc`` gave the real module: Python looks it up by its name."""
    assert answer("hasattr(abc, 'Awaitable')", 'from collections import abc') is False
    with pytest.raises(GuardError, match='io'):
        answer('io', 'from typing import io')


def test_a_name_that_a_module_does_not_have_here_says_what_it_has():
    with pytest.raises(GuardError) as e:
        answer('0', 'import math\nfrom functools import singledispatch, partial')
    said, = e.value.problems
    assert said['line'] == 2 and 'singledispatch: not offered here' in said['message']
    assert 'lru_cache' in said['message'] and 'partial' in said['message']


@pytest.mark.parametrize('head,line,want', [
    ('try:\n    from typing import Self\nexcept ImportError:\n    Self = object',
     'Self is object', True),
    ('try:\n    from functools import cache, singledispatch\nexcept ImportError:\n'
     '    singledispatch = None', 'singledispatch', None),
    ('try:\n    import numpy as np\nexcept ImportError:\n    np = None', 'np', None),
    ('try:\n    from math import cbrt\nexcept (ImportError, AttributeError):\n'
     '    def cbrt(x):\n        return x ** (1 / 3)', 'round(cbrt(8.0), 9)', 2.0),
    ('try:\n    from scipy.ndimage import distance_transform_edt as edt\n'
     'except ModuleNotFoundError:\n    edt = None', 'edt', None),
    ('try:\n    import numba\nexcept Exception:\n    numba = 0', 'numba', 0),
    ('try:\n    import numba\nexcept:\n    numba = 0', 'numba', 0),
    ('from typing import TYPE_CHECKING\nif TYPE_CHECKING:\n    from typing import TypeGuard\n'
     '    import numpy as np', '3', 3),
    ('import typing\nif typing.TYPE_CHECKING:\n    from typing import TypeGuard', '3', 3)])
def test_a_file_that_minds_a_missing_import_itself_may(head, line, want):
    """Python's own way to say "if it is there": the import fails here, and the file goes on."""
    assert answer(line, head) == want


@pytest.mark.parametrize('head,line,says', [
    ('try:\n    import numpy as np\nexcept ValueError:\n    np = None', 2, 'lists and math'),
    ('try:\n    x = 1\nexcept ImportError:\n    import numpy', 4, 'lists and math'),
    ('try:\n    x = 1\nexcept ImportError:\n    pass\nelse:\n    import numpy', 6, 'lists and'),
    ('X = 0\nif X:\n    import numpy', 3, 'lists and math'),
    ('from typing import TYPE_CHECKING\nif TYPE_CHECKING:\n    pass\nelse:\n    import numpy',
     5, 'lists and math'),
    ('try:\n    def f():\n        import numpy\nexcept ImportError:\n    pass', 3, 'lists and'),
    ('try:\n    from typing import _Final\nexcept ImportError:\n    pass', 2, 'private'),
    ('try:\n    from typing import *\nexcept ImportError:\n    pass', 2, r'import \*')])
def test_an_import_that_nobody_minds_is_refused_at_its_line(head, line, says):
    with pytest.raises(GuardError, match=says) as e:
        answer('0', head)
    assert e.value.problems[0]['line'] == line


def test_what_random_has_is_what_can_be_used_of_it():
    """The list named two fields of COCO Lab's own, and importing them gave None."""
    with pytest.raises(GuardError) as e:
        answer('0', 'from random import betavariate')
    names = e.value.problems[0]['message'].partition('random has ')[2].split(', ')
    assert 'gauss' in names and 'seed' in names
    for name in names:
        assert callable(answer(name, f'from random import {name}')), name


def test_math_pow_raises_what_python_s_does():
    with pytest.raises(ValueError):
        answer('math.pow(0.0, -1.0)', 'import math')
    with pytest.raises(ZeroDivisionError):
        answer('0.0 ** -1.0')
    assert answer('math.pow(2, 0.5)', 'import math') == 2 ** 0.5


# -- random numbers as in Python ----------------------------------------------------------------

def test_a_seed_of_one_s_own_is_kept():
    top = 'import random\nrandom.seed(42)\n'
    body = '[random.random() for _ in range(3)]'
    a = answer(body, top)
    assert a == answer(body, top) != answer(body, top.replace('42', '43'))
    assert a == answer(f'(random.seed(42), {body})[1]', 'import random')
    # another run has another ctx.rng, and the file's own seed gives the same numbers again
    m = f'{top}def plan(c, s, g, ctx):\n    return ({body}, ctx.rng.random())\n'
    one, two = called(m, seed=1), called(m, seed=2)
    assert one[0] == two[0] == a and one[1] != two[1]
    assert answer(body, 'import random\nrandom.seed()\n') == answer(body, 'import random')


def test_a_generator_of_one_s_own():
    m = load('import random\nR = random.Random(7)\ndef plan(c, s, g, ctx):\n'
             '    return R.randint(0, 10**6)\n')
    ctx = api.Context(Rng(1), api.Robot())
    a, b = m.call(ctx, None, None, None), m.call(ctx, None, None, None)
    r = Rng(7)
    assert [a, b] == [r.randrange(10**6 + 1), r.randrange(10**6 + 1)]


@pytest.mark.parametrize('seed', [None, 0, -3, 2**80, 'coco', 1.5, True])
def test_any_seed_that_python_takes(seed):
    assert 0 <= answer('random.random()', f'import random\nrandom.seed({seed!r})\n') < 1


def test_random_functions_mean_what_they_mean_in_python():
    n = 4000
    got = answer(f"""[[random.choices('abc', weights=[1, 2, 7])[0] for _ in range({n})],
        random.choices(range(5), k={n}), [random.normalvariate(3, 2) for _ in range({n})],
        [random.triangular(0, 10, 2) for _ in range({n})],
        [random.expovariate(0.5) for _ in range({n})], [random.randrange(2, 11, 3) for _ in
        range({n})], random.choices([1, 2], cum_weights=[1, 1], k=5)]""", 'import random')
    share = got[0].count('c') / n
    assert abs(share - .7) < .03 and abs(got[0].count('a') / n - .1) < .02
    assert set(got[1]) == set(range(5))
    r = random.Random(3)
    for ours, theirs in ((got[2], [r.normalvariate(3, 2) for _ in range(n)]),
                         (got[3], [r.triangular(0, 10, 2) for _ in range(n)]),
                         (got[4], [r.expovariate(.5) for _ in range(n)])):
        assert statistics.mean(ours) == pytest.approx(statistics.mean(theirs), abs=.15)
        assert statistics.stdev(ours) == pytest.approx(statistics.stdev(theirs), abs=.2)
    assert set(got[5]) == {2, 5, 8} and got[6] == [1] * 5


@pytest.mark.parametrize('bad', ['random.choices([], k=1)', 'random.randrange(3, 3)',
                                 'random.choices([1, 2], weights=[1])',
                                 'random.choices([1, 2], weights=[0, 0])'])
def test_random_refuses_what_python_refuses(bad):
    with pytest.raises((ValueError, IndexError)):
        answer(bad, 'import random')


# -- the number of values ---------------------------------------------------------------------

def test_a_function_made_by_a_decorator_is_the_one_that_counts():
    """The inner function may have the outer one's name; the def below it takes other values."""
    source = """def quick(f):
    def plan(costmap, start, goal, ctx):
        return f(costmap, (start, goal))
    return plan


@quick
def plan(costmap, ends):
    return len(ends)
"""
    assert called(source) == 2
    with pytest.raises(GuardError) as e:
        load(source.replace('start, goal, ctx', 'start, goal'))
    assert e.value.problems[0]['line'] == 2
    with pytest.raises(GuardError):
        load('plan = lambda costmap, start, goal: None\n')


@pytest.mark.parametrize('head,ok', [
    ('def plan(costmap, start, goal, ctx)', True), ('def plan(*args)', True),
    ('def plan(costmap, start, goal, ctx, weight=2.0)', True), ('def plan(a, b, *rest)', True),
    ('def plan(costmap, start, goal)', False),
    ('def plan(self, costmap, start, goal, ctx)', False),
    ('def plan(costmap, start, goal, ctx, *, weight)', False), ('def plan()', False)])
def test_a_function_with_another_number_of_values_is_told_at_its_line(head, ok):
    source = f'import math\n\n\n{head}:\n    return None\n'
    if ok:
        assert load(source).kind == 'planner'
        return
    with pytest.raises(GuardError) as e:
        load(source)
    assert e.value.problems[0]['line'] == 4
    assert 'plan(costmap, start, goal, ctx)' in e.value.problems[0]['message']


@pytest.mark.parametrize('name,values', [('control', 'state, scan, path, ctx'),
                                         ('localise', 'odom, scan, map, ctx')])
def test_each_kind_names_its_own_values(name, values):
    assert load(f'def {name}({values}):\n    return None\n').function_name == name
    with pytest.raises(GuardError, match=rf'{name}\({values}\)'):
        load(f'def {name}({values[:-5]}):\n    return None\n')


# -- a localiser's speed ----------------------------------------------------------------------

DEAD = """import math
from coco_lab.api import PoseWithCovariance, yaw_of
def localise(odom, scan, map, ctx):
    m, o, t = ctx.memory, odom.pose.pose, odom.twist.twist
    now = (o.position.x, o.position.y, yaw_of(o.orientation))
    if 'first' not in m:
        m['first'], m['sum'] = now, now
        print('start', *now)
    else:
        x, y, th = m['sum']
        v, w = t.linear.x, t.angular.z
        mid = th + w * ctx.dt / 2
        m['sum'] = (x + v * math.cos(mid) * ctx.dt, y + v * math.sin(mid) * ctx.dt,
                    th + w * ctx.dt)
    print('at', *now, *m['sum'], t.linear.x, t.angular.z)
    i = ctx.initial_pose
    return PoseWithCovariance.of(i.x, i.y, i.theta, 1.0, 1.0, 1.0)
"""


def test_the_speed_comes_from_the_same_wheels_as_the_place():
    """In ROS 2 the wheel controller works out both; adding the speed up gives the place again."""
    sha = exp_user.register(DEAD)
    spec = {'schema': E.SCHEMA, 'family': 'localisation', 'world': 'coco_arena_v1',
            'algorithms': [{'name': 'user', 'id': 'u', 'code_sha256': sha}],
            'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}, 'limits': {'max_ticks': 300}}
    truth = []
    r = E.run_one(E.plan(spec)['runs'][0], twice=False,
                  on_tick=lambda a, t: truth.append((a.v, a.w)))
    rows = [list(map(float, line.split()[1:])) for line in r['report']['console'].splitlines()
            if line.startswith('at')]
    assert len(rows) > 250
    x, y, th, sx, sy, sth, _, _ = rows[-1]
    far = sum(abs(v) for v, _ in truth) * .1
    # the sum of the speeds is where the wheels say COCO is, a hundredth of the way apart at most
    assert math.hypot(x - sx, y - sy) < .01 * far, (x, y, sx, sy, far)
    assert abs(math.remainder(th - sth, 2 * math.pi)) < .01
    # and it is not COCO's true speed: the wheels' error is in it
    told = [(v, w) for *_, v, w in rows[1:]]
    off = [abs(a[0] - b[0]) + abs(a[1] - b[1]) for a, b in zip(told, truth[1:])]
    assert statistics.mean(off) > .005


# -- what is told about a path ----------------------------------------------------------------

ASTAR = (Path(E.__file__).parent / 'templates' / 'planner_astar.py').read_text(encoding='utf-8')


def planned(after, route=0):
    """Run the starter A* and do ``after`` to its path; return the run."""
    code = ASTAR.replace('def plan(', 'def a_star(') + f"""

def plan(costmap, start, goal, ctx):
    path = a_star(costmap, start, goal, ctx)
{after}
"""
    spec = {'schema': E.SCHEMA, 'family': 'planning', 'world': 'coco_arena_v1',
            'algorithms': [{'name': 'user', 'id': 'u', 'code_sha256': exp_user.register(code)}],
            'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}}
    return E.run_one(E.plan(spec)['runs'][route], twice=False)


DENSE = """    out = []
    for a, b in zip(path, path[1:]):
        for i in range(4):
            out.append(Pose2D(a.x + (b.x - a.x) * i / 4 + 0.004, a.y + (b.y - a.y) * i / 4))
    out[0] = path[0]
    out.append(path[-1])
    print(math.fsum(math.dist((a.x, a.y), (b.x, b.y)) for a, b in zip(out, out[1:])))
    return out
"""


def test_the_length_of_a_path_is_that_of_its_own_points():
    """A smoothed path was measured from square to square: one of 17.8 m was told as 18.9."""
    r = planned(DENSE)
    assert r['status'] == 'found'
    assert r['metrics']['path_length_m'] == pytest.approx(float(r['report']['console']), abs=1e-9)
    # the straight pieces of a square-by-square path are no turns
    was = planned('    return path')
    assert r['metrics']['heading_change_rad'] < was['metrics']['heading_change_rad'] + .5


def test_a_path_of_squares_is_measured_as_before():
    """Every stored run has one; its length keeps its last bit."""
    r = planned('    return path')
    p = E.plan({'schema': E.SCHEMA, 'family': 'planning', 'world': 'coco_arena_v1',
                'algorithms': [{'name': 'astar'}],
                'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}})
    own = E.run_one(p['runs'][0], twice=False)
    assert r['metrics']['path_cost'] == pytest.approx(own['metrics']['path_cost'], abs=1e-9)
    assert r['report']['notes'] == []


def test_a_missing_return_is_named():
    r = planned('    path = [p for p in path]')
    assert r['status'] == 'no_path' and len(r['report']['notes']) == 1
    assert 'gave back None' in r['report']['notes'][0] and 'return' in r['report']['notes'][0]


def test_a_path_without_a_cost_says_why():
    r = planned('    return [path[0]] + path[2:-1:2] + [path[-1]]')
    assert r['status'] == 'found' and r['metrics']['path_cost'] is None
    assert 'from one square to the next' in r['report']['notes'][0]
    # an A* of one's own that slips past corners, where COCO Lab's own planners do not go
    rule = 'if dx and dy and ('
    assert ASTAR.count(rule) == 1
    code = ASTAR.replace(rule, 'if False and (')
    code = code.replace("'cost_weight', 2.0", "'cost_weight', 0.0")
    spec = {'schema': E.SCHEMA, 'family': 'planning', 'world': 'coco_arena_v1',
            'algorithms': [{'name': 'user', 'id': 'u', 'code_sha256': exp_user.register(code)}],
            'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}}
    r = E.run_one(E.plan(spec)['runs'][0], twice=False)
    assert r['status'] == 'found' and r['metrics']['path_cost'] is None
    assert 'corner of a blocked square' in r['report']['notes'][0]


def test_a_heading_may_be_left_out():
    """``theta=None`` is how a class of one's own says that it has none."""
    for pose in ('P(p.x, p.y)', 'P(p.x, p.y, None)', 'P(p.x, p.y, 1.0)'):
        cls = ('    from collections import namedtuple\n'
               '    P = namedtuple("P", "x y theta", defaults=[None])\n')
        r = planned(f'{cls}    return [{pose} for p in path]')
        assert (r['status'], r['report']['problems']) == ('found', []), pose


def test_a_heading_that_is_a_word_is_named():
    cls = '    from collections import namedtuple\n    P = namedtuple("P", "x y theta")\n'
    r = planned(f'{cls}    return [P(p.x, p.y, "east") for p in path]')
    assert r['status'] == 'invalid_output'
    assert 'path[0].theta' in r['report']['problems'][0]['message']


def test_a_cost_beside_a_smoothed_path_says_whose_it_is():
    """A smoothed path of 17.8 m had the cost of its squares, 18.9 m, and nobody said so."""
    r = planned(DENSE)
    assert r['metrics']['path_cost'] is not None
    note, = r['report']['notes']
    assert 'cost' in note and 'square' in note


def test_the_answer_that_ended_a_run_is_told_apart():
    """A drive forgives a wrong answer for 0.3 s: the first of them need not have ended it."""
    code = """from coco_lab.api import NoValidControl, Twist
def control(state, scan, path, ctx):
    if 1.0 <= ctx.time < 1.15 or ctx.time > 3.0:
        raise NoValidControl('too close')
    return Twist.of(0.0, 0.3)
"""
    spec = {'schema': E.SCHEMA, 'family': 'control', 'world': 'coco_arena_v1',
            'algorithms': [{'name': 'user', 'id': 'u', 'code_sha256': exp_user.register(code)}],
            'scenarios': {'kind': 'inline', 'scenarios': [
                {'id': 'one', 'start': [2.0, 0.0, 0.0], 'goal': [4.0, 0.0], 'seed': 1}]}}
    r = E.run_one(E.plan(spec)['runs'][0], twice=False)
    assert r['status'] == 'no_valid_control'
    assert r['report']['problems'][0]['tick'] < 12 and r['report']['last_problem']['tick'] > 30
    assert planned('    return path')['report']['last_problem'] is None


def test_a_heading_that_is_no_number_is_refused():
    r = planned('    return [Pose2D(p.x, p.y, math.nan) for p in path]')
    assert r['status'] == 'invalid_output'
    assert 'path[0]' in r['report']['problems'][0]['message']
    assert 'theta' in r['report']['problems'][0]['message']


@pytest.mark.parametrize('params,cells,says', [
    ({'connectivity': 4}, None, 'four nearest squares'),
    ({}, 'jumps', 'from one square to the next')])
def test_why_a_path_has_no_cost_is_the_reason(params, cells, says, monkeypatch):
    """With four neighbours a diagonal step was blamed on the corner of a blocked square."""
    monkeypatch.setenv('COCO_WORLDS', str(REPO / 'worlds'))
    source = (TEMPLATES / 'planner_astar.py').read_text()
    if cells:   # the same path, every other square left out
        source = source.replace('def plan(', 'def _plan(') + (
            '\n\ndef plan(costmap, start, goal, ctx):\n'
            '    p = _plan(costmap, start, goal, ctx)\n    return p[:-1:2] + p[-1:]\n')
    p = E.plan({'schema': E.SCHEMA, 'family': 'planning',
                'world': E.suite('arena-nav-50')['world'],
                'algorithms': [{'name': 'user', 'id': 'v', 'params': params,
                                'code_sha256': exp_user.register(source)}],
                'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}})
    r = E.run_one(p['runs'][7], twice=False)
    assert r['status'] == 'found' and r['metrics']['path_cost'] is None
    assert [n for n in r['report']['notes'] if 'no cost' in n and says in n]
