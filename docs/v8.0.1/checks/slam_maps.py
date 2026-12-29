"""
v8.0.1: the maps that slam_toolbox and Cartographer drew of COCO's two recorded tours (Recordings, "Two drives to make maps from"), scored once more.

The page gives each map a score of 100 and says how far off its place was. Here both come from the raw files of the runs (~/coco_lab_runs/lab3*, only read, not in the
repository): the map the program published last, its corrections and the wheels' count, and where COCO really was. The walls are those of Gazebo's world file at the height
of the laser (0.2135 m by the URDF), and the four ramps where they reach that height. Nothing here comes from coco_lab.

A map's score, as the page's table means it: how many of its walls are within 10 cm of a real one, how many real ones that COCO could see have one within 10 cm, and the
harmonic mean of the two. The place: the root of the mean square after the one turn and shift that fit best. "10 cm" can be measured in two ways: from the middle of a drawn
square to the middle of a real one, wherever the drawn one lies ("exactly"), or after the drawn map has been laid on the squares of the real one ("by squares"), as the stored
scores were. Then two squares count as 10 cm, although up to 12.5 lie between them.

    python3 docs/v8.0.1/checks/slam_maps.py > docs/v8.0.1/data/slam_maps.txt
"""
import gzip
import json
import math
from pathlib import Path
import xml.etree.ElementTree as ET

import numpy as np
from scipy.ndimage import distance_transform_edt, label
from scipy.spatial import cKDTree

REPO, RUNS = Path(__file__).resolve().parents[3], Path.home() / 'coco_lab_runs'
W, H, RES, X0, Y0, UP = 500, 380, 0.05, -6.5, -9.5, 0.0135 + 0.20
xs, ys = X0 + (np.arange(W) + .5) * RES, Y0 + (np.arange(H) + .5) * RES


def walls():
    """Every square of the floor whose middle is inside something at the laser's height, in the map's frame (the world's, two metres on)."""
    m = np.zeros((H, W), bool)

    def paint(x0, x1, y0, y1):
        m[np.ix_((ys >= y0) & (ys <= y1), (xs >= x0) & (xs <= x1))] = True
    for model in ET.parse(REPO / 'gazebo_models/worlds/coco_navigation.world').getroot().iter('model'):
        for link in model.findall('link'):
            for c in link.findall('collision'):
                size = c.findtext('geometry/box/size')
                if size:
                    x, y, z = (sum(float((e.findtext('pose') or '0 0 0 0 0 0').split()[i]) for e in (model, link, c)) for i in range(3))
                    sx, sy, sz = map(float, size.split())
                    if abs(z - UP) <= sz / 2:
                        paint(x - sx / 2 + 2, x + sx / 2 + 2, y - sy / 2, y + sy / 2)
    inset = UP / math.tan(math.radians(18))
    for y in (-6, -2, 2, 6):
        paint(1 + inset + 2, 1 + 4 + 1.2 - inset + 2, y - 1.25, y + 1.25)
    return m


def then(a, b):
    """Pose b, seen from pose a."""
    c, s = np.cos(a[:, 2]), np.sin(a[:, 2])
    return np.stack([a[:, 0] + c * b[:, 0] - s * b[:, 1], a[:, 1] + s * b[:, 0] + c * b[:, 1], a[:, 2] + b[:, 2]], 1)


def fit(p, q):
    """The turn and the shift that bring the places p closest to q."""
    a, b = p - p.mean(0), q - q.mean(0)
    th = math.atan2((a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum(), (a * b).sum())
    R = np.array([[math.cos(th), -math.sin(th)], [math.sin(th), math.cos(th)]])
    return R, q.mean(0) - R @ p.mean(0)


WALL = walls()
real = cKDTree(np.stack([xs[np.nonzero(WALL)[1]], ys[np.nonzero(WALL)[0]]], 1))


def score(drive, run):
    rows = drive['rows']
    truth, odom, t = (np.array([r[k] for r in rows], float) for k in ('truth', 'odom', 't'))
    rec = json.loads((run / 'record.json').read_text())
    m2o = np.array(sorted(rec['map_to_odom'], key=lambda r: r[0]), float)
    k = np.searchsorted(m2o[:, 0], t + 1e-9, side='right') - 1
    est = then(np.where(k[:, None] >= 0, m2o[np.maximum(k, 0)][:, 2:5], 0.0), odom)
    R, d = fit(est[:, :2], truth[:, :2])
    off = np.linalg.norm(est[:, :2] @ R.T + d - truth[:, :2], axis=1)
    g = rec['final_map']
    data = np.array(g['data']).reshape(g['height'], g['width'])
    r, c = np.nonzero(data >= 65)
    drawn = np.stack([g['origin'][0] + (c + .5) * g['resolution'], g['origin'][1] + (r + .5) * g['resolution']], 1) @ R.T + d
    parts, _ = label(~WALL)
    reach = parts == parts[int((truth[0, 1] - Y0) / RES), int((truth[0, 0] - X0) / RES)]
    seen = np.zeros_like(WALL)
    seen[1:] |= reach[:-1]; seen[:-1] |= reach[1:]; seen[:, 1:] |= reach[:, :-1]; seen[:, :-1] |= reach[:, 1:]
    sr, sc = np.nonzero(seen & WALL)
    good = (real.query(drawn)[0] <= .1 + 1e-9).mean()
    found = (cKDTree(drawn).query(np.stack([xs[sc], ys[sr]], 1))[0] <= .1 + 1e-9).mean()
    # the same after laying the drawn map on the real one's squares: each takes what is drawn at its middle
    X, Y = np.meshgrid(xs, ys)
    back = (np.stack([X.ravel(), Y.ravel()], 1) - d) @ R
    i, j = (np.floor((back[:, a] - g['origin'][a]) / g['resolution']).astype(int) for a in (0, 1))
    there = (i >= 0) & (j >= 0) & (i < g['width']) & (j < g['height'])
    laid = np.zeros(W * H, bool)
    laid[there] = data[j[there], i[there]] >= 65
    laid = laid.reshape(H, W)
    good2, found2 = ((distance_transform_edt(~a)[b] <= 2 + 1e-9).mean() for a, b in ((WALL, laid), (laid, seen & WALL)))
    return 2 * good * found / (good + found), 2 * good2 * found2 / (good2 + found2), math.sqrt((off ** 2).mean())


drives = {}
print(f'{"program":13}{"tour":9}{"round":7}{"recognises places":19}{"score: stored":>14}{"here, by squares":>18}{"exactly":>9}{"place off, cm: stored":>24}{"here":>7}')
worst = [0, 0, 0]
for b in json.loads((REPO / 'docs/data/lab3/results.json').read_text())['backends']:
    root = RUNS / {'r1': 'lab3', 'r2': 'lab3_r2', 'sync': 'lab3_sync'}[b['round']]
    if b['drive'] not in drives:
        with gzip.open(RUNS / 'lab3/drives' / b['drive'] / 'drive.json.gz', 'rt') as f:
            drives[b['drive']] = json.load(f)
    exact, f1, ate = score(drives[b['drive']], root / 'backends' / f'{b["drive"]}_{b["backend"]}_{b["arm"]}')
    worst = [max(worst[0], abs(f1 - b['f1'])), max(worst[1], abs(ate - b['ate_online_rmse'])), max(worst[2], b['f1'] - exact)]
    print(f'{b["backend"]:13}{b["drive"]:9}{b["round"]:7}{"yes" if b["arm"] == "loop" else "no":19}{100 * b["f1"]:14.1f}{100 * f1:18.1f}{100 * exact:9.1f}{100 * b["ate_online_rmse"]:24.1f}{100 * ate:7.1f}', flush=True)
print(f'\nLargest difference: {100 * worst[0]:.2f} points of 100 by squares, {1000 * worst[1]:.2f} mm. Measured exactly the scores are up to {100 * worst[2]:.1f} points lower.')
