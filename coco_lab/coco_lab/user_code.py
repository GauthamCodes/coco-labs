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
Loading someone's algorithm file (R2; ADR 0012): the allowed-modules guard.

The same guard runs everywhere the file runs -- the browser's sandboxed worker,
``coco experiment run --algorithm``, the leaderboard verifier and the generated
ROS 2 package -- so a file that loads in one loads in all of them.

**What the guard is.** Before anything runs, the source is parsed and refused if it

- imports a module outside :data:`ALLOWED_MODULES` (``import js``, ``pyodide``, ``os``,
  ``sys``, ``time``, ...),
- reads or writes an attribute whose name starts with ``_`` (``x.__class__``,
  ``f.__globals__``, ``obj._private``) or one of :data:`DENIED_ATTRIBUTES` (frames,
  code objects, tracebacks: ``gi_frame``, ``f_globals``, ``tb_frame``, ...),
- names anything starting with ``__`` (``__builtins__``, ``__import__``), or
- uses ``async``/``await``, ``global`` of a dunder, or a star import.

It then runs with a reduced set of builtins (no ``open``, ``exec``, ``eval``,
``compile``, ``input``, ``globals``, ``vars``, ``id``, ``memoryview``, ``breakpoint``;
``getattr``/``setattr``/``hasattr``/``delattr`` refuse ``_`` names; ``print`` writes to
a bounded console) and every import goes through a hook that hands out *shims*:
modules holding only the public names listed here (``collections`` without its
``_sys``, ``functools`` without its internals). ``random`` is a shim over the run's
seeded generator; ``math`` holds only functions that give the same bits in every
runtime (:mod:`coco_lab.numerics`'s fdlibm ports and IEEE-exact ones); ``x ** y`` is
rewritten to an exact power for that reason.

**What the guard is not.** A Python-level guard is not a security boundary on its own:
CPython was never designed to contain hostile code. In the browser the boundary is the
worker (no network, DOM or storage, inherited CSP; ADR 0012); in CI it is the container
(``--network none``, no secrets, limits). The guard keeps honest code honest and makes
every escape need a second, independent failure.
"""

import abc
import ast
import builtins
from contextlib import contextmanager
import hashlib
import inspect
import operator
import sys
import types
from typing import Dict, List, Optional, Tuple

from . import api, numerics
from .numerics import math
from .rng import MASK, Rng

#: the most a file may be (the browser's share-link limit is about 64 KB compressed)
MAX_SOURCE_BYTES = 256 * 1024
#: console output kept per run; the rest is counted
MAX_OUTPUT_CHARS = 64 * 1024

KINDS = {'plan': 'planner', 'control': 'controller', 'localise': 'localiser'}
#: the name of a file's module while it runs
MODULE = 'user_algorithm'
#: the four values each function is called with, by the names the API document gives them
VALUES = {'plan': 'costmap, start, goal, ctx', 'control': 'state, scan, path, ctx',
          'localise': 'odom, scan, map, ctx'}

#: attributes no algorithm needs and every escape uses (frames, code, tracebacks)
DENIED_ATTRIBUTES = frozenset({
    'gi_frame', 'gi_code', 'gi_yieldfrom', 'gi_running', 'gi_suspended',
    'cr_frame', 'cr_code', 'cr_await', 'cr_origin', 'ag_frame', 'ag_code', 'ag_await',
    'f_back', 'f_builtins', 'f_code', 'f_globals', 'f_locals', 'f_trace', 'f_lasti',
    'f_lineno', 'tb_frame', 'tb_next', 'tb_lasti', 'tb_lineno', 'co_code', 'co_consts',
    'co_names', 'co_varnames', 'func_globals', 'func_code', 'mro', 'format_map',
    'with_traceback'})

#: builtins user code keeps (everything else is absent)
SAFE_BUILTINS = (
    'abs', 'all', 'any', 'bool', 'callable', 'chr', 'dict', 'divmod', 'enumerate', 'filter',
    'float', 'frozenset', 'int', 'isinstance', 'issubclass', 'iter', 'len', 'list', 'map',
    'max', 'min', 'next', 'ord', 'range', 'repr', 'reversed', 'round', 'set', 'slice',
    'sorted', 'str', 'sum', 'tuple', 'zip', 'bin', 'hex', 'oct', 'hash', 'format', 'object',
    'bytes', 'bytearray',
    'property', 'staticmethod', 'classmethod', 'super', 'type', 'Exception', 'ArithmeticError',
    'AssertionError', 'AttributeError', 'IndexError', 'KeyError', 'LookupError',
    'NotImplementedError', 'OverflowError', 'RuntimeError', 'StopIteration', 'TypeError',
    'ValueError', 'ZeroDivisionError', 'NotImplemented', 'Ellipsis', 'True', 'False', 'None',
    # v8.0.1: every other error that ordinary code catches. (BaseException is not among them: it
    # would also catch what ends a run.)
    'BufferError', 'EOFError', 'FloatingPointError', 'ImportError', 'MemoryError',
    'ModuleNotFoundError', 'NameError', 'OSError', 'RecursionError', 'TimeoutError',
    'UnboundLocalError', 'UnicodeError', 'UserWarning', 'Warning')

_EXACT_MATH = ('sqrt', 'floor', 'ceil', 'trunc', 'fabs', 'fmod', 'copysign', 'isfinite',
               'isnan', 'isinf', 'isclose', 'fsum', 'ldexp', 'frexp', 'modf', 'remainder',
               'nextafter', 'ulp', 'gcd', 'lcm', 'isqrt', 'comb', 'perm', 'factorial', 'prod',
               'pi', 'e', 'tau', 'inf', 'nan')


class GuardError(ValueError):
    """The file breaks a rule of the guard; ``problems`` lists each with its line."""

    def __init__(self, problems: List[Dict]):
        """``problems``: ``[{line, col, message}]``."""
        self.problems = problems
        super().__init__('; '.join(f'line {p["line"]}: {p["message"]}' for p in problems))


# -- the deterministic numbers --------------------------------------------------------------------

#: the most binary digits an integer power may have here (about 1.2 million decimal ones)
MAX_POWER_BITS = 4_000_000


#: what powers here as numbers (bool is an int); anything else powers as Python's own ``**``
_NUMBERS = (int, float, complex)


def exact_pow(base, exp, mod=None):
    """
    Return ``base ** exp`` as Python's ``pow()`` does, with the same bits in every runtime.

    ``**`` is rewritten to this. Integers are Python's own (exact); floats go to
    :func:`coco_lab.numerics.power`, which never calls the C library's ``pow``. A file's own
    objects (a class with ``__pow__`` or ``__rpow__``) power as in Python, and anything that
    cannot be powered says so in Python's words.
    """
    if mod is not None:
        return pow(base, exp, mod)
    if not (isinstance(base, _NUMBERS) and isinstance(exp, _NUMBERS)):
        return operator.pow(base, exp)
    if isinstance(base, int) and isinstance(exp, int) and exp >= 0:
        if abs(base) > 1 and base.bit_length() * exp > MAX_POWER_BITS:
            raise OverflowError(f'an integer power of more than {MAX_POWER_BITS:,} binary digits')
        return pow(base, exp)
    return numerics.power(base, exp)


def _math_shim():
    m = types.ModuleType('math')
    for k in _EXACT_MATH:
        setattr(m, k, getattr(math, k))
    for k, f in list(numerics.DET.items()) + list(numerics.MORE.items()):
        setattr(m, k, f)

    def math_pow(x, y):
        try:
            return numerics.power(x, y)
        except ZeroDivisionError:
            raise ValueError('math domain error') from None   # as math.pow, not as **
    m.pow = math_pow
    m.degrees = lambda x: x * (180.0 / math.pi)
    m.radians = lambda x: x * (math.pi / 180.0)
    return m


class _Source:
    """Where ``import random`` draws: the run's ``ctx.rng`` (set per call), or the file's seed."""

    def __init__(self):
        self.current = None
        self.own = None   # what random.seed(n) started: it goes on from call to call, as Python's

    def need(self):
        if self.own is not None:
            return self.own
        if self.current is None:
            raise RuntimeError('random: use ctx.rng (no call is running)')
        return self.current


def _own_random(seed=None) -> api.Random:
    """Return a generator of the file's own; any seed that Python takes."""
    if isinstance(seed, int):
        n = abs(int(seed)) & MASK
    else:
        n = int.from_bytes(hashlib.sha256(repr(seed).encode()).digest()[:8], 'big')
    return api.Random(Rng(n))


def _random_shim():
    m = types.ModuleType('random')
    m.__source__ = source = _Source()   # for UserModule: a file reaches no name with underscores
    for name in ('random', 'uniform', 'gauss', 'normalvariate', 'triangular', 'expovariate',
                 'randint', 'randrange', 'choice', 'choices', 'shuffle', 'sample'):
        def f(*a, _n=name, **k):
            return getattr(source.need(), _n)(*a, **k)
        setattr(m, name, f)

    def seed(a=None, version=2):
        source.own = None if a is None else _own_random(a)
    m.seed, m.Random = seed, _own_random
    return m


def _public(name: str, names):
    import importlib
    real = importlib.import_module(name)
    m = types.ModuleType(name)
    for k in names:
        setattr(m, k, getattr(real, k))
    return m


def _api_shim():
    m = types.ModuleType('coco_lab.api')
    for k in api.__all__:
        setattr(m, k, getattr(api, k))
    m.EVENT_KINDS = dict(api.EVENT_KINDS)
    return m


#: what a function takes over from the one it wraps, and what it cannot be told to take
_TAKEN_OVER = ('__name__', '__qualname__', '__doc__')


def _wraps(wrapped, assigned=_TAKEN_OVER, updated=('__dict__',)):
    """
    ``functools.wraps`` for a file's own functions: the wrapper takes the other's name and words.

    Python's own reads and writes whatever names it is given, on whatever object: past the guard.
    """
    def give(wrapper):
        if type(wrapper) is type(wrapped) is types.FunctionType:
            for k in _TAKEN_OVER:
                if k in assigned:
                    setattr(wrapper, k, getattr(wrapped, k))
            for k, v in vars(wrapped).items() if '__dict__' in updated else ():
                if not k.startswith('_'):
                    setattr(wrapper, k, v)
        return wrapper
    return give


def _functools_shim():
    m = _public('functools', ('lru_cache', 'cache', 'cached_property', 'partial', 'reduce',
                              'cmp_to_key', 'total_ordering'))
    m.wraps = _wraps
    return m


def _abc_shim():
    return _public('collections.abc', (
        'Callable', 'Collection', 'Container', 'Generator', 'Hashable', 'Iterable', 'Iterator',
        'Mapping', 'MutableMapping', 'MutableSequence', 'MutableSet', 'Reversible', 'Sequence',
        'Set', 'Sized'))


def _collections_shim():
    m = _public('collections', ('deque', 'defaultdict', 'Counter', 'OrderedDict', 'namedtuple',
                                'ChainMap'))
    m.abc = _abc_shim()   # as in Python: "import collections" is enough for collections.abc
    return m


#: module -> its shim's builder; nothing else can be imported
ALLOWED_MODULES = {
    'math': _math_shim,
    'random': _random_shim,
    'heapq': lambda: _public('heapq', ('heappush', 'heappop', 'heapify', 'heapreplace',
                                       'heappushpop', 'nlargest', 'nsmallest', 'merge')),
    'collections': _collections_shim,
    'itertools': lambda: _public('itertools', (
        'accumulate', 'chain', 'combinations', 'combinations_with_replacement', 'compress',
        'count', 'cycle', 'dropwhile', 'filterfalse', 'groupby', 'islice', 'pairwise',
        'permutations', 'product', 'repeat', 'starmap', 'takewhile', 'tee', 'zip_longest')),
    'functools': _functools_shim,
    'bisect': lambda: _public('bisect', ('bisect', 'bisect_left', 'bisect_right', 'insort',
                                         'insort_left', 'insort_right')),
    'collections.abc': _abc_shim,
    'typing': lambda: _public('typing', (
        'Any', 'Callable', 'ClassVar', 'Collection', 'Container', 'Counter', 'DefaultDict',
        'Deque', 'Dict', 'Final', 'FrozenSet', 'Generator', 'Generic', 'Hashable', 'Iterable',
        'Iterator', 'List', 'Literal', 'Mapping', 'MutableMapping', 'MutableSequence',
        'MutableSet', 'NamedTuple', 'NoReturn', 'Optional', 'OrderedDict', 'Protocol', 'Sequence',
        'Set', 'Sized', 'TYPE_CHECKING', 'Tuple', 'Type', 'TypeAlias', 'TypeVar', 'Union', 'cast',
        'overload')),
    'dataclasses': lambda: _public('dataclasses', (
        'KW_ONLY', 'InitVar', 'dataclass', 'field', 'fields', 'asdict', 'astuple', 'is_dataclass',
        'replace')),
    # only so that "from __future__ import annotations" finds something: it changes how the file is
    # read, and imports nothing
    '__future__': lambda: _public('__future__', ('annotations',)),
    'coco_lab.api': _api_shim,
}
#: what each of them has here
OFFERED = {name: frozenset(k for k in vars(shim()) if not k.startswith('_'))
           for name, shim in ALLOWED_MODULES.items()}


def _named(things: Dict) -> None:
    """Give the functions made here the names that a file knows: Python's own messages say them."""
    for k, v in things.items():
        if isinstance(v, types.FunctionType) and v.__module__ == __name__:
            v.__name__ = v.__qualname__ = k


def _module(name: str) -> types.ModuleType:
    """Return a new stand-in for a module."""
    m = ALLOWED_MODULES[name]()
    _named(vars(m))
    return m


def _handed_out() -> List[Tuple[object, Dict]]:
    """Return every class and function that a file is given, each with all that it has."""
    things = [c for c in vars(api).values()
              if isinstance(c, type) and c.__module__ == api.__name__]
    for name in ALLOWED_MODULES:
        m = _module(name)
        for v in [m] + list(vars(m).values()):
            # what is written to typing.Mapping lands on the class of collections.abc behind it;
            # and type(x) leads to the class of anything
            for t in (v, getattr(v, '__origin__', None), type(v)):
                if isinstance(t, (type, types.FunctionType)) and not any(t is k for k in things):
                    things.append(t)
    return [(t, dict(vars(t))) for t in things]


def _registered() -> List[Tuple[type, List[type]]]:
    """Return every abstract class behind them, with what ``register()`` added to each."""
    out = {}
    for thing, _ in _AS_WRITTEN:
        for c in getattr(thing, '__mro__', ()):
            if isinstance(c, abc.ABCMeta):
                known = [r() for r in abc._get_dump(c)[0]]
                out[c] = [k for k in known if k is not None]
    return list(out.items())


_AS_WRITTEN = _handed_out()
_REGISTERED = _registered()


def restore_classes() -> None:
    """
    Undo what a file did to a class it was given (``Pose2D.length = ...``): it ends there.

    All of it, names with underscores too: ``dataclass(Pose2D)`` writes a new ``__init__``. And
    ``Sequence.register(dict)``, which stands in no name of the class.
    """
    if any(set(now) != set(was) for (_, now), (_, was) in zip(_registered(), _REGISTERED)):
        for c, was in _REGISTERED:
            c._abc_registry_clear()
            c._abc_caches_clear()   # those of the classes above it, too: they asked it
            for k in was:
                c.register(k)
    for thing, was in _AS_WRITTEN:
        now = dict(vars(thing))
        for k in now:
            if k not in was:
                delattr(thing, k)
        for k, v in was.items():
            if now.get(k, restore_classes) is not v:
                setattr(thing, k, v)


# -- the static check -----------------------------------------------------------------------------

#: Python's math functions that have no version here with the same digits in every browser
_NOT_IN_MATH = frozenset(k for k in vars(numerics._libm)
                         if not k.startswith('_') and k not in OFFERED['math'])
#: what to write instead of a module people reach for first
_INSTEAD = {
    'numpy': 'lists and math do the same here, only slower',
    'scipy': 'lists and math do the same here, only slower',
    'copy': 'list(x) and dict(x) make a copy',
    'time': 'ctx.time is the time in the simulation, and COCO Lab times every call itself',
    'datetime': 'ctx.time is the time in the simulation',
    'os': 'a file here reads and writes nothing but its inputs',
    'sys': 'a file here reads and writes nothing but its inputs',
    'enum': 'plain constants do the same',
    'operator': 'a lambda does the same, as in key=lambda c: c[0]',
    'statistics': 'sum(x) / len(x) is the mean, math.sqrt gives the deviation',
    'abc': 'plain classes work without it',
    'queue': 'heapq is a priority queue, collections.deque a queue',
}


def _no_module(what: str, name: str) -> str:
    """Say that a module cannot be imported, and what does its job here."""
    instead = _INSTEAD.get(name.partition('.')[0])
    names = sorted(m for m in ALLOWED_MODULES if m != '__future__')
    return (f'{what}: only {", ".join(names)} may be imported'
            + (f' ({instead})' if instead else ''))


def _no_function(name: str) -> str:
    """Say that ``math.<name>`` is not offered, and why."""
    return (f'math.{name} is not offered here: only functions that give the same digits in every '
            'browser are. Write it with the others, or as a sum of its series')


def _minds_a_missing_import(handler: ast.ExceptHandler) -> bool:
    """Return whether ``except ...`` is for an import that fails."""
    t = handler.type
    return t is None or any(isinstance(n, ast.Name) and n.id in (
        'ImportError', 'ModuleNotFoundError', 'Exception')
        for n in (t.elts if isinstance(t, ast.Tuple) else [t]))


class _Check(ast.NodeVisitor):

    def __init__(self):
        self.problems: List[Dict] = []
        #: inside "try: import x" with an answer of its own, or "if TYPE_CHECKING:". What is not
        #: offered is no fault of the file there: the import fails when it runs (guarded_import)
        self.minded = 0

    def bad(self, node, message):
        self.problems.append({'line': getattr(node, 'lineno', 0),
                              'col': getattr(node, 'col_offset', 0), 'message': message})

    def _within(self, nodes, minded: bool):
        self.minded += minded
        for n in nodes:
            self.visit(n)
        self.minded -= minded

    def visit_Try(self, node):
        self._within(node.body, any(map(_minds_a_missing_import, node.handlers)))
        self._within(node.handlers + node.orelse + node.finalbody, False)

    def visit_If(self, node):
        t = node.test
        self.visit(t)
        self._within(node.body, isinstance(t, ast.Name) and t.id == 'TYPE_CHECKING'
                     or isinstance(t, ast.Attribute) and t.attr == 'TYPE_CHECKING')
        self._within(node.orelse, False)

    def visit_FunctionDef(self, node):
        was, self.minded = self.minded, 0   # it runs later, when nobody minds
        self.generic_visit(node)
        self.minded = was

    def visit_Import(self, node):
        for a in node.names:
            if a.name not in ALLOWED_MODULES and not self.minded:
                self.bad(node, _no_module(f'import {a.name}', a.name))
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        mod = node.module or ''
        if (node.level or mod not in ALLOWED_MODULES) and not self.minded:
            if not (mod == 'coco_lab' and all(a.name == 'api' for a in node.names)):
                self.bad(node, _no_module(f'from {mod} import ...', mod))
        for a in node.names:
            if a.name == '*':
                self.bad(node, 'import * is not allowed; name what you use')
            elif a.name.startswith('_'):
                self.bad(node, f'cannot import the private name {a.name}')
            elif self.minded:
                pass
            elif mod == 'math' and a.name not in OFFERED['math']:
                self.bad(node, _no_function(a.name))
            elif mod == '__future__' and a.name != 'annotations':
                self.bad(node, f'from __future__ import {a.name}: only annotations is')
            elif mod in ALLOWED_MODULES and a.name not in OFFERED[mod]:
                self.bad(node, f'from {mod} import {a.name}: not offered here. {mod} has '
                               f'{", ".join(sorted(OFFERED[mod]))}')
        self.generic_visit(node)

    def visit_Call(self, node):
        # super().__init__(...) and Base.__init__(self, ...): the one name with underscores that an
        # ordinary class needs. Only called, where it stands: nothing can be read from it
        f = node.func
        if isinstance(f, ast.Attribute) and f.attr == '__init__' and (
                isinstance(f.value, ast.Name) or isinstance(f.value, ast.Call)
                and isinstance(f.value.func, ast.Name) and f.value.func.id == 'super'):
            self.visit(f.value)
            for part in node.args + node.keywords:
                self.visit(part)
            return
        self.generic_visit(node)

    def visit_Attribute(self, node):
        if isinstance(node.value, ast.Name) and node.value.id == 'math' \
                and node.attr in _NOT_IN_MATH:
            self.bad(node, _no_function(node.attr))
        if node.attr == '__name__' and isinstance(node.ctx, ast.Load):
            pass   # type(e).__name__: a piece of text, which leads nowhere
        elif node.attr.startswith('_'):
            self.bad(node, f'.{node.attr}: attribute names starting with _ are not allowed '
                           '(sandbox rule; name it without the underscore)')
        elif node.attr in DENIED_ATTRIBUTES:
            self.bad(node, f'.{node.attr} is not allowed (sandbox rule)')
        self.generic_visit(node)

    def visit_Name(self, node):
        if node.id.startswith('__') and node.id != '__name__':
            self.bad(node, f'{node.id}: names starting with __ are not allowed')
        self.generic_visit(node)

    def visit_AsyncFunctionDef(self, node):
        self.bad(node, 'async functions are not allowed')

    def visit_Await(self, node):
        self.bad(node, 'await is not allowed')

    def visit_AsyncFor(self, node):
        self.bad(node, 'async for is not allowed')

    def visit_AsyncWith(self, node):
        self.bad(node, 'async with is not allowed')

    def visit_Global(self, node):
        for n in node.names:
            if n.startswith('__'):
                self.bad(node, f'global {n} is not allowed')
        self.generic_visit(node)


class _Pow(ast.NodeTransformer):
    """
    ``a ** b`` -> ``__coco_pow__(a, b)``; ``a **= b`` -> ``a = __coco_pow__(a, b)``.

    ``x.y **= b`` and ``x[i] **= b`` keep ``x`` and ``i`` in names of their own first, so that
    each is worked out once and in Python's order: ``f().y **= g()`` calls ``f`` and ``g`` once.
    """

    def visit_BinOp(self, node):
        self.generic_visit(node)
        if isinstance(node.op, ast.Pow):
            return ast.copy_location(ast.Call(ast.Name('__coco_pow__', ast.Load()),
                                              [node.left, node.right], []), node)
        return node

    def visit_AugAssign(self, node):
        self.generic_visit(node)
        if not isinstance(node.op, ast.Pow):
            return node
        to, first = node.target, []

        def kept(part, name):
            first.append(ast.copy_location(ast.Assign([ast.Name(name, ast.Store())], part), node))
            return ast.Name(name, ast.Load())
        if isinstance(to, ast.Name):
            read = ast.Name(to.id, ast.Load())
        elif isinstance(to, ast.Attribute):
            to = ast.Attribute(kept(to.value, '__coco_a__'), to.attr, ast.Store())
            read = ast.Attribute(ast.Name('__coco_a__', ast.Load()), to.attr, ast.Load())
        else:
            box, key = kept(to.value, '__coco_a__'), to.slice
            if not any(isinstance(n, ast.Slice) for n in ast.walk(key)):
                key = kept(key, '__coco_b__')
            to = ast.Subscript(box, key, ast.Store())
            read = ast.Subscript(ast.Name('__coco_a__', ast.Load()), key, ast.Load())
        call = ast.Call(ast.Name('__coco_pow__', ast.Load()), [read, node.value], [])
        return first + [ast.copy_location(ast.Assign([to], call), node)]


def check(source: str, filename: str = 'algorithm.py') -> ast.Module:
    """Parse ``source`` and apply the static rules; return the (rewritten) tree."""
    if len(source.encode('utf-8')) > MAX_SOURCE_BYTES:
        raise GuardError([{'line': 0, 'col': 0,
                           'message': f'the file is over {MAX_SOURCE_BYTES // 1024} KB'}])
    try:
        tree = ast.parse(source, filename)
    except SyntaxError as e:
        raise GuardError([{'line': e.lineno or 0, 'col': (e.offset or 1) - 1,
                           'message': f'SyntaxError: {e.msg}'}]) from None
    c = _Check()
    c.visit(tree)
    if c.problems:
        raise GuardError(sorted(c.problems, key=lambda p: (p['line'], p['col'])))
    tree = _Pow().visit(tree)
    ast.fix_missing_locations(tree)
    return tree


# -- running --------------------------------------------------------------------------------------

#: called when a file's own code begins to run (its first level, and every call) and when it has
#: ended: the browser's time limit is for that code, not for the model's work around it
ON_ENTER = None
ON_LEAVE = None
_inside = 0   # how many UserModule.running() are open: the outermost one ends the file's time


class Console:
    """``print`` for user code: a bounded buffer (what is cut is counted)."""

    def __init__(self, limit: int = MAX_OUTPUT_CHARS):
        """Keep at most ``limit`` characters."""
        self.limit, self.parts, self.size, self.cut = limit, [], 0, 0

    def write(self, text: str) -> None:
        """Append ``text`` (cut at the limit)."""
        room = self.limit - self.size
        if room <= 0:
            self.cut += len(text)
            return
        self.parts.append(text[:room])
        self.size += min(room, len(text))
        self.cut += max(0, len(text) - room)

    def text(self) -> str:
        """Return what was kept, with a note of what was cut."""
        out = ''.join(self.parts)
        if self.cut:
            out += f'\n[... {self.cut} more characters not kept]\n'
        return out


def _guarded(name, fn):
    def g(obj, attr, *rest):
        if not isinstance(attr, str) or attr.startswith('_') or attr in DENIED_ATTRIBUTES:
            raise AttributeError(f'{name}: {attr!r} is not allowed (sandbox rule)')
        return fn(obj, attr, *rest)
    return g


class UserModule:
    """A loaded algorithm file: its kind, functions, hash and console."""

    def __init__(self, source: str, filename: str = 'algorithm.py',
                 entry: Optional[str] = None):
        """
        Check and execute ``source`` in a fresh namespace of its own.

        ``entry`` (R4, the course's function exercises): require that function instead of
        exactly one of plan/control/localise; the file is still guarded the same way.
        """
        restore_classes()
        self.source = source
        self.filename = filename
        self.sha256 = code_sha256(source)
        tree = check(source, filename)
        self.console = Console()
        self.random = None
        shims: Dict[str, types.ModuleType] = {}

        def guarded_import(name, globals_=None, locals_=None, fromlist=(), level=0):
            if level:
                raise ImportError('relative imports are not allowed')
            if name == 'coco_lab' and fromlist and set(fromlist) <= {'api'}:
                name = 'coco_lab.api'
            if name not in ALLOWED_MODULES:
                raise ModuleNotFoundError(_no_module(f'import {name}', name), name=name)
            if name not in shims:
                shims[name] = _module(name)
                if name == 'random':
                    self.random = shims[name].__source__
            m = shims[name]
            for k in fromlist or ():
                # Python would look for a module of that name among all that are loaded
                if name != 'coco_lab.api' and not hasattr(m, k):
                    raise ImportError(f'from {name} import {k}: not offered here')
            if name == 'collections.abc' and not fromlist:
                return guarded_import('collections')   # as Python: the name before the dot
            if name == 'coco_lab.api' and not fromlist:
                pkg = types.ModuleType('coco_lab')
                pkg.api = m
                return pkg
            if name == 'coco_lab.api' and fromlist == ('api',):
                pkg = types.ModuleType('coco_lab')
                pkg.api = m
                return pkg
            return m

        b = {k: getattr(builtins, k) for k in SAFE_BUILTINS}
        b['__import__'] = guarded_import
        b['__build_class__'] = builtins.__build_class__
        b['__name__'] = 'builtins'
        b['getattr'] = _guarded('getattr', getattr)
        b['setattr'] = _guarded('setattr', setattr)
        b['delattr'] = _guarded('delattr', delattr)
        b['hasattr'] = _guarded('hasattr', hasattr)
        b['pow'] = exact_pow
        console = self.console

        def user_print(*args, sep=' ', end='\n', file=None, flush=False):
            sep, end = ' ' if sep is None else sep, '\n' if end is None else end   # as Python's
            console.write(str(sep).join(str(a) for a in args) + str(end))
        b['print'] = user_print
        _named(b)
        self.module = types.ModuleType(MODULE)
        self.namespace = vars(self.module)
        self.namespace.update({'__builtins__': b, '__coco_pow__': exact_pow})
        code = compile(tree, filename, 'exec', dont_inherit=True)
        with self.running():
            exec(code, self.namespace)
        if entry is not None:
            if not callable(self.namespace.get(entry)):
                raise GuardError([{'line': 0, 'col': 0,
                                   'message': f'define a function {entry}()'}])
            self.function_name, self.kind = entry, 'function'
            self.fn = self.namespace[entry]
            return
        found = [k for k in KINDS if callable(self.namespace.get(k))]
        if len(found) != 1:
            raise GuardError([{'line': 0, 'col': 0, 'message':
                               'define exactly one of plan(), control() or localise() '
                               f'(found {found or "none"})'}])
        self.function_name = found[0]
        self.kind = KINDS[found[0]]
        self.fn = self.namespace[found[0]]
        _takes_its_values(tree, found[0], self.fn)

    @contextmanager
    def running(self):
        """
        Around all that may run the file's code: a call, and the reading of what it gave back.

        An answer can have code of the file's in it (a property, an ``__iter__``), and the page's
        time limit is for that code too. Python finds the file's module meanwhile, which a
        dataclass asks for: by one name, not by the one in the file's namespace, which the file
        can change.
        """
        global _inside
        before = sys.modules.get(MODULE)
        sys.modules[MODULE] = self.module
        _inside += 1
        if ON_ENTER is not None:
            ON_ENTER()
        try:
            yield
        finally:
            _inside -= 1
            if ON_LEAVE is not None and not _inside:
                ON_LEAVE()
            if before is None:
                sys.modules.pop(MODULE, None)
            else:
                sys.modules[MODULE] = before

    def function(self, name: str):
        """Return one of the file's functions, to be called by itself (an exercise's), or None."""
        fn = self.namespace.get(name)
        if not callable(fn):
            return None

        def alone(*args):
            with self.running():
                return fn(*args)
        alone.running = self.running
        return alone

    def call(self, ctx: api.Context, *args):
        """Call the algorithm with ``args`` and ``ctx`` (``random`` follows ``ctx.rng``)."""
        if self.random is not None:
            self.random.current = ctx.rng
        try:
            with self.running():
                return self.fn(*args, ctx)
        finally:
            if self.random is not None:
                self.random.current = None


def _takes_its_values(tree: ast.Module, name: str, fn) -> None:
    """Refuse a function that cannot be called with its four values, at the line it stands on."""
    if not isinstance(fn, types.FunctionType):
        return   # a class, a partial, a method: calling it will tell
    code, given = fn.__code__, fn.__code__.co_argcount
    needed = given - len(fn.__defaults__ or ())
    lone = [k for k in code.co_varnames[given:given + code.co_kwonlyargcount]
            if k not in (fn.__kwdefaults__ or {})]
    if needed <= 4 <= (4 if code.co_flags & inspect.CO_VARARGS else given) and not lone:
        return
    # a decorated function begins at its first decorator; the line to look at is that of its def
    line = min((n.lineno for n in ast.walk(tree) if isinstance(n, ast.FunctionDef)
                and n.name == code.co_name and n.lineno >= code.co_firstlineno),
               default=code.co_firstlineno)
    takes = f'needs {lone[0]} by name' if lone else \
        f'takes {given if given < 4 else needed} value{"s" if max(given, needed) != 1 else ""}'
    raise GuardError([{'line': line, 'col': 0, 'message':
                       f'{name}() {takes}, and COCO Lab calls it with four: '
                       f'{name}({VALUES[name]})'}])


def code_sha256(source: str) -> str:
    """Return the sha256 of the file's UTF-8 bytes (what a spec and a link name)."""
    return hashlib.sha256(source.encode('utf-8')).hexdigest()


def user_frames(tb, filename: str = 'algorithm.py') -> List[Dict]:
    """Return the traceback's frames in the user's file: ``[{line, function}]``, innermost last."""
    out = []
    while tb is not None:
        co = tb.tb_frame.f_code
        if co.co_filename == filename:
            out.append({'line': tb.tb_lineno, 'function': co.co_name})
        tb = tb.tb_next
    return out


def describe_error(e: BaseException, filename: str = 'algorithm.py') -> Dict:
    """Return ``{type, message, line, frames}`` for an exception from user code."""
    frames = user_frames(e.__traceback__, filename)
    if isinstance(e, GuardError):
        line = e.problems[0]['line'] if e.problems else None
        return {'type': 'GuardError', 'message': str(e), 'line': line, 'frames': [],
                'problems': e.problems}
    message = str(e)
    if message == "'tuple' object does not support item assignment":
        message += (' (the numbers you are given cannot be changed in place: copy them first, '
                    'as in data = list(costmap.data))')
    name = getattr(e, 'name', None)
    if isinstance(e, NameError) and message == f"name '{name}' is not defined" \
            and hasattr(builtins, name):
        message = (f'{name}() is not offered here: a file gets all it may use as its values and '
                   'from the modules it may import')
    return {'type': type(e).__name__, 'message': message,
            'line': frames[-1]['line'] if frames else None, 'frames': frames}


def load(source: str, filename: str = 'algorithm.py') -> Optional[UserModule]:
    """Return the loaded module (raises :class:`GuardError` or the file's own exception)."""
    return UserModule(source, filename)
