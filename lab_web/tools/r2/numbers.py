"""
v8.0.1: every function and operator an algorithm file may calculate with, on numbers of every size.

Not a planner anybody would use: each result goes into the run's hash chain, so parity.mjs sees a
single bit that differs between native Python and the browser's.
"""
import math

ONE = (math.sin, math.cos, math.tan, math.asin, math.acos, math.atan, math.sinh, math.cosh, math.tanh,
       math.exp, math.expm1, math.log, math.log2, math.log10, math.log1p, math.sqrt, math.degrees,
       math.radians, math.fabs, math.floor, math.ceil, math.trunc, math.ulp)
TWO = (math.atan2, math.hypot, math.pow, math.fmod, math.remainder, math.copysign, math.dist,
       lambda a, b: a ** b, lambda a, b: a ** 3 - b ** -2, lambda a, b: abs(a) ** 1.5 + abs(b) ** 0.3,
       lambda a, b: pow(int(b * 1000), 77, 1009), lambda a, b: math.fsum((a, b, -a, b * b)))


def value(f, *args):
    try:
        return float(f(*args))
    except (ValueError, OverflowError, ZeroDivisionError):
        return -12345.0


def plan(costmap, start, goal, ctx):
    for i in range(300):
        x = ctx.rng.uniform(-9.0, 9.0) * 10.0 ** ctx.rng.randint(-14, 3)
        y = ctx.rng.uniform(-9.0, 9.0)
        a = [value(f, x) for f in ONE] + [value(f, y) for f in ONE]
        a += [value(f, [x, y], [y, 1.0]) if f is math.dist else value(f, x, y) for f in TWO]
        ctx.emit('path', points=[[v, v] for v in a])
    print(math.log10(1000), math.log2(2 ** 29), math.tanh(1e-9), (-2.0) ** 65, 1.1 ** 10, 2 ** 100)
    return None
