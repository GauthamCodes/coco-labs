"""The room beside COCO's body, worked out from the walls themselves (rectangles of the World Spec), against the number the
site reports (min_clearance_m). Planning: the path's points. Control: COCO's true pose at every tick."""
import json, math, sys
import numpy as np
from coco_lab import experiments as E
i0, of = int(sys.argv[1]), int(sys.argv[2])
W = 'coco_arena_v1'; w = E.world(W); s = w.spec; ox, oy = s['world_to_map']; R = s['robot']['radius']
rect = []
for b in s['boxes']:
    c = b['center']; z = b['size']; rect.append((c[0] + ox, c[1] + oy, z[0] / 2, z[1] / 2, b.get('yaw', 0.0), b.get('id')))
ra = s['ramps']
rect = np.array([r[:5] for r in rect], float)
def room(x, y):
    dx, dy = x - rect[:, 0], y - rect[:, 1]; c, q = np.cos(rect[:, 4]), np.sin(rect[:, 4])
    u, v = np.abs(c * dx + q * dy) - rect[:, 2], np.abs(-q * dx + c * dy) - rect[:, 3]
    out = np.hypot(np.maximum(u, 0), np.maximum(v, 0)); ins = np.minimum(np.maximum(u, v), 0)
    return float((out + ins).min()) - R
m = w.lab_map; occ = np.frombuffer(bytes(m.occupancy), np.uint8).reshape(m.height, m.width)
rr, cc = np.nonzero(occ != 0); X = m.origin[0] + (cc + .5) * m.resolution; Y = m.origin[1] + (m.height - 1 - rr + .5) * m.resolution
def room_squares(x, y):
    dx, dy = np.maximum(np.abs(X - x) - m.resolution / 2, 0), np.maximum(np.abs(Y - y) - m.resolution / 2, 0)
    return float(np.hypot(dx, dy).min()) - R
if i0 == 0: print('ramps', json.dumps(ra)[:300], file=sys.stderr); print('box yaws', sorted({b.get('yaw', 0.0) for b in s['boxes']}), file=sys.stderr)
fam = {'planning': ('astar',), 'control': ('dwa', 'rpp')}
for f, names in fam.items():
    for name in names:
        p = E.plan({'schema': E.SCHEMA, 'family': f, 'world': W, 'algorithms': [{'name': name}], 'scenarios': {'kind': 'suite', 'id': 'arena-nav-50'}, 'limits': {'max_ticks': 3000}})
        for i in range(i0, 50 if f == 'planning' else 20, of):
            pts = []
            if f == 'planning': r = E.run_one(p['runs'][i], sink=lambda row: pts.append(m.cell_centre(row[1], row[2])) if row[0] == 3 else None)
            else: r = E.run_one(p['runs'][i], on_tick=lambda a, t: pts.append(t.pose[:2]))
            if not pts or r['metrics']['min_clearance_m'] is None: continue
            print(f, name, i, r['status'], r['metrics'].get('contacts'), round(r['metrics']['min_clearance_m'], 4), round(min(room_squares(*q) for q in pts), 4), round(min(room(*q) for q in pts), 4))
