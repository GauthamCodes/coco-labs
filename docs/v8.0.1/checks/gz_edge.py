"""
Gazebo's own library (gz-math 7, Harmonic) on inertias at the edge of what a real body can have: a principal moment of zero (a rod without thickness), or one as
large as the other two together (a plate without thickness), along the link's axes and turned against them. Needs Ubuntu's python3-gz-math7.

  python3 docs/v8.0.1/checks/gz_edge.py > docs/v8.0.1/data/gz_edge.txt
"""
import math
import random

from gz.math7 import MassMatrix3d, Matrix3d, Quaterniond, Vector3d

rng, N = random.Random(7), 5000


def turned(d):
    """The inertia with these principal moments, turned any way."""
    q = Quaterniond(*[rng.gauss(0, 1) for _ in range(4)])
    q.normalize()
    m = Matrix3d(q)
    return [[sum(m(i, k) * d[k] * m(j, k) for k in range(3)) for j in range(3)] for i in range(3)]


def slightly(angle, d):
    """The same, turned by a small angle about z."""
    c, s = math.cos(angle), math.sin(angle)
    m = [[c, -s, 0], [s, c, 0], [0, 0, 1]]
    return [[sum(m[i][k] * d[k] * m[j][k] for k in range(3)) for j in range(3)] for i in range(3)]


def along(d):
    return [[d[0], 0, 0], [0, d[1], 0], [0, 0, d[2]]]


def size():
    return 10 ** rng.uniform(-6, 1)


def points():
    """Two weights at points, about their middle: a rod."""
    a, b, p = size(), size(), [rng.uniform(-1, 1) for _ in range(3)]
    k, r2 = a * b / (a + b), sum(x * x for x in p)
    return [[k * ((r2 if i == j else 0) - p[i] * p[j]) for j in range(3)] for i in range(3)]


def refused(what, make):
    bad = 0
    for _ in range(N):
        m = make()
        bad += not MassMatrix3d(1.0, Vector3d(m[0][0], m[1][1], m[2][2]), Vector3d(m[0][1], m[0][2], m[1][2])).is_valid()
    print(f'{what:78s} {bad:5d} of {N} refused')


def rod(t=0.0):
    a = size()
    return [t * a, a, a]


def plate(t=0.0):
    a = size()   # (two sides that differ by a factor of 100 at most: with a much smaller one, taking t off the largest makes a body that no real one can be)
    b = a * 10 ** rng.uniform(-2, 2)
    return [a, b, (a + b) * (1 - t)]


print('gz-math 7 (Gazebo Harmonic), MassMatrix3::IsValid; docs/v8.0.1/checks/gz_edge.py')
refused('a rod (0, a, a) along the axes', lambda: along(rod()))
refused('a plate (a, b, a + b) along the axes', lambda: along(plate()))
refused('a rod, turned', lambda: turned(rod()))
refused('a plate, turned', lambda: turned(plate()))
refused('two weights at points, anywhere', points)
for t in (1e-9, 1e-8, 1e-7, 1e-6, 1e-5):
    refused(f'a rod whose small moment is {t:g} of the others, turned', lambda: turned(rod(t)))
for t in (1e-9, 1e-8, 1e-7, 1e-6, 1e-5):
    refused(f'a plate whose large moment is {t:g} less than the other two, turned', lambda: turned(plate(t)))
for angle in (1e-7, 5e-7, 2e-6, 1e-4):
    refused(f'a rod, turned by {angle:g} rad only', lambda: slightly(angle, rod()))
