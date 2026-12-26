"""Every function the algorithm API's `math` offers, and `**`, against mpmath at 200 bits. usage: ulp.py [N]
Prints the largest error in units of the last place (ulp) and the point where it happens."""
import math as real, random, struct, sys
from mpmath import mp, mpf
import mpmath
from coco_lab import user_code
mp.prec = 260
N = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
m = user_code.load('import math\nM = math\ndef P(x, y):\n    return x ** y\ndef plan(a, b, c, d):\n    return None\n').namespace
M, P = m['M'], m['P']
rnd = random.Random(801)
def u(a, b): return lambda: rnd.uniform(a, b)
def ex(lo, hi, neg=True): return lambda: (rnd.choice((-1, 1)) if neg else 1) * 10 ** rnd.uniform(lo, hi)
def ulps(got, want):
    if want == 0: return 0.0 if got == 0 else float('inf')
    try: near = float(want)
    except OverflowError: return 0.0
    if real.isinf(near): return 0.0 if got == near else float('inf')
    return float(abs(mpf(got) - want) / mpf(real.ulp(near)))
def worst(name, f, g, points):
    w, at, bad, n, wrong = -1.0, None, None, 0, 0
    for p in points:
        try: got = f(*p)
        except Exception as e:
            bad = bad or (p, f'{type(e).__name__}: {e}'); wrong += 1; n += 1; continue
        want = g(*p); n += 1
        try: e = ulps(got, want)
        except Exception as x: e = float('inf')
        if e > 1: wrong += 1
        if e > w: w, at = e, p
    print(f'{name:22s} n={n:6d}  worst {w:12.4g} ulp at {at}   over 1 ulp: {wrong}' + (f'   REFUSED {bad}' if bad else ''))
one = lambda *gens: [tuple(g() for g in gens) for _ in range(N)]
mix = lambda *rs: [(r(),) for r in rs for _ in range(N // len(rs))]
F = mpmath
small = [(s * 10.0 ** -k,) for k in range(1, 20) for s in (1, -1, 3.3)]
if hasattr(M, 'sin'):
    worst('sin', M.sin, F.sin, mix(u(-7, 7), u(-400, 400), ex(-12, 0)))
    worst('cos', M.cos, F.cos, mix(u(-7, 7), u(-400, 400), ex(-12, 0)))
    worst('tan', M.tan, F.tan, mix(u(-1.5, 1.5), u(-7, 7), ex(-12, 0)))
    worst('asin', M.asin, F.asin, mix(u(-1, 1), ex(-12, 0), u(.97, 1)) + [(1.0,), (-1.0,), (.5,)])
    worst('acos', M.acos, F.acos, mix(u(-1, 1), ex(-12, 0), u(.97, 1)) + [(1.0,), (-1.0,), (.5,)])
    worst('atan', M.atan, F.atan, mix(u(-5, 5), ex(-12, 12)))
    worst('atan2', M.atan2, F.atan2, one(u(-9, 9), u(-9, 9)) + one(ex(-9, 9), ex(-9, 9)))
    worst('exp', M.exp, F.exp, mix(u(-5, 5), u(-700, 700), ex(-12, 0)))
    worst('log', M.log, F.log, mix(u(0.01, 5), ex(-300, 300, False), u(.99, 1.01)))
def lg(b): return lambda x: F.log(mpf(x)) / F.log(mpf(b))
worst('log2', M.log2, lg(2), mix(u(0.01, 5), ex(-300, 300, False), u(.99, 1.01)))
worst('log2(2**n)', M.log2, lg(2), [(2.0 ** k,) for k in range(-1074, 1024)])
worst('log10', M.log10, lg(10), mix(u(0.01, 5), ex(-300, 300, False), u(.99, 1.01)))
worst('log10(10**n)', M.log10, lambda x: F.log10(mpf(x)), [(float(f'1e{k}'),) for k in range(0, 23)])
worst('tanh', M.tanh, F.tanh, mix(u(-3, 3), u(-30, 30), ex(-12, 0)) + small)
for n, g, pts in (('sinh', F.sinh, mix(u(-3, 3), u(-700, 700), ex(-12, 0)) + small), ('cosh', F.cosh, mix(u(-3, 3), u(-700, 700), ex(-12, 0)) + small),
                  ('expm1', F.expm1, mix(u(-3, 3), u(-60, 700), ex(-16, 0)) + small), ('log1p', F.log1p, mix(u(-.99, 5), ex(-16, 0), ex(0, 300, False)) + small)):
    if hasattr(M, n): worst(n, getattr(M, n), g, pts)
    else: print(f'{n:22s} missing')
worst('hypot', M.hypot, F.hypot, one(u(-9, 9), u(-9, 9)))
worst('degrees', M.degrees, lambda x: mpf(x) * 180 / F.pi, mix(u(-9, 9)))
worst('radians', M.radians, lambda x: mpf(x) * F.pi / 180, mix(u(-400, 400)))
pw = lambda x, y: mpf(x) ** (int(y) if float(y).is_integer() else mpf(y))
worst('x ** 2', P, pw, one(u(-9, 9), lambda: 2))
worst('x ** 3', P, pw, one(u(-9, 9), lambda: 3))
worst('x ** n, |n| <= 64', P, pw, one(u(-9, 9), lambda: rnd.randint(-64, 64)))
worst('x ** n, |n| <= 300', P, pw, one(u(-9, 9), lambda: rnd.randint(-300, 300)))
worst('x ** y, x > 0', P, pw, one(u(0, 9), u(-9, 9)))
worst('x ** y, large', P, pw, one(ex(-30, 30, False), u(-9, 9)))
worst('n ** 1.5, squares', P, pw, [(k * k, 1.5) for k in range(1, 400)])
worst('n ** (1/3), cubes', P, pw, [(float(k ** 3), 1 / 3) for k in range(1, 400)])
