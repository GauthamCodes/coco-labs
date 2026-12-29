"""How often the resampling page's check judges wrongly: right methods and wrong ones, on many draws. usage: resample_power.py SHARD OF GRADINGS"""
import json
import os
from pathlib import Path
import sys

REPO = Path(__file__).resolve().parents[3]
os.environ['COCO_WORLDS'] = str(REPO / 'worlds')
sys.path.insert(0, str(REPO / 'coco_lab/test'))
import test_course as T  # noqa: E402
from coco_lab import course as C  # noqa: E402

shard, of, n = map(int, sys.argv[1:4])
ONE = T.ONE_EACH
METHODS = {'right: one draw each': ONE, 'right: one draw per strip': T.PER_STRIP, 'right: the wheel': T.WHEEL, 'right: the page\'s own': C.file_text('m5_resample_solution'),
           'wrong: squared weights': T.SQUARED, 'wrong: moved guesses': T.NOISY, 'wrong: square roots of the weights': ONE.replace('total += w\n', 'total += w ** 0.5\n'),
           'wrong: every tenth copy at random': ONE.replace('return [particles[', 'return [particles[int(rng.random() * len(particles))] if rng.random() < 0.1 else particles['),
           'wrong: a fifth more for the heavy half': ONE.replace('total += w\n', 'total += w * (1.2 if w * len(weights) > 1 else 1.0)\n')}
out = {}
for name, code in METHODS.items():
    r = T.judge(code, range(shard, n, of))
    out[name] = [sum(r), len(r)]
print(json.dumps(out))
