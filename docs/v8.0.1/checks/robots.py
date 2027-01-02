"""
Other people's robots in Build (Part 2, line 12). Run with -I: the files are not ours.

pack NAME URDF ROOT OUT.zip     a ZIP as a visitor would make it: the URDF and the mesh files it names, found under ROOT
truth URDF OUT.json             what the file says, read here with nothing but an XML parser: links, joints, limits; and for a dozen settings of all joints
                                where every link stands, multiplied out joint by joint (Rodrigues' formula; roll, pitch and yaw as ROS defines them),
                                with mimic joints following theirs. lab_web/tools/v801/robots_check.mjs compares the page with it.
"""
import json
import math
from pathlib import Path
import random
import sys
import xml.etree.ElementTree as ET
import zipfile

import numpy as np

cmd = sys.argv[1]


def read(path):
    return ET.fromstring(Path(path).read_bytes())


if cmd == 'pack':
    name, urdf, root, out = sys.argv[2], Path(sys.argv[3]), Path(sys.argv[4]).resolve(), sys.argv[5]
    seen, lost = set(), []
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr(f'{name}/urdf/{name}.urdf', urdf.read_bytes())
        for m in read(urdf).iter('mesh'):
            f = m.get('filename', '')
            if f in seen:
                continue
            seen.add(f)
            rel = f.split('://', 1)[-1]
            tail = rel.split('/')
            hits = []
            for k in range(len(tail)):      # the longest end of the path that is there
                hits = [p for p in root.rglob(tail[-1]) if p.as_posix().endswith('/' + '/'.join(tail[k:]))]
                if hits:
                    break
            if not hits:
                lost.append(f)
                continue
            z.write(sorted(hits)[0], rel if '://' in f else f'{name}/urdf/{rel}')
    print(f'{name}: {len(seen)} mesh files named, {len(lost)} not found {lost[:3]}, {Path(out).stat().st_size / 1e6:.1f} MB')
else:
    r = read(sys.argv[2])
    v = lambda e, k, d='0 0 0': [float(x) for x in (e.get(k) if e is not None and e.get(k) else d).split()]

    def turn(axis, a):
        x, y, z = np.array(axis) / (np.linalg.norm(axis) or 1)
        K = np.array([[0, -z, y], [z, 0, -x], [-y, x, 0]])
        return np.eye(3) + math.sin(a) * K + (1 - math.cos(a)) * K @ K
    J = {}
    for j in r.findall('joint'):
        o, l, m = j.find('origin'), j.find('limit'), j.find('mimic')
        J[j.get('name')] = {'type': j.get('type'), 'parent': j.find('parent').get('link'), 'child': j.find('child').get('link'), 'xyz': v(o, 'xyz'), 'rpy': v(o, 'rpy'), 'axis': v(j.find('axis'), 'xyz', '1 0 0'),
                            'limit': [float(l.get('lower', 0)), float(l.get('upper', 0))] if l is not None else None, 'mimic': [m.get('joint'), float(m.get('multiplier', 1)), float(m.get('offset', 0))] if m is not None else None}
    links = [l.get('name') for l in r.findall('link')]
    up = {j['child']: (n, j) for n, j in J.items()}

    def pose(link, q):
        chain = []
        while link in up:
            n, j = up[link]
            chain.append((n, j))
            link = j['parent']
        R, t = np.eye(3), np.zeros(3)
        for n, j in reversed(chain):
            t = t + R @ np.array(j['xyz'])
            a, b, c = j['rpy']
            R = R @ turn((0, 0, 1), c) @ turn((0, 1, 0), b) @ turn((1, 0, 0), a)
            k = q.get(n, 0.0)
            if j['mimic']:
                k = q.get(j['mimic'][0], 0.0) * j['mimic'][1] + j['mimic'][2]
            if j['type'] in ('revolute', 'continuous'):
                R = R @ turn(j['axis'], k)
            elif j['type'] == 'prismatic':
                t = t + R @ (np.array(j['axis']) / (np.linalg.norm(j['axis']) or 1) * k)
        return R, t
    rng = random.Random(801)
    free = {n: (j['limit'] if j['limit'] and j['type'] != 'continuous' else [-3.0, 3.0]) for n, j in J.items() if j['type'] in ('revolute', 'continuous', 'prismatic') and not j['mimic']}
    sets = []
    for i in range(12):
        q = {n: (lo if i == 0 else hi if i == 1 else rng.uniform(lo, hi)) for n, (lo, hi) in free.items()}
        sets.append({'q': q, 'at': {l: [*(p := pose(l, q))[1].tolist(), *p[0].ravel().tolist()] for l in links}})
    Path(sys.argv[3]).write_text(json.dumps({'links': links, 'joints': {n: {'type': j['type'], 'limit': j['limit'], 'mimic': j['mimic']} for n, j in J.items()}, 'meshes': len({m.get('filename') for m in r.iter('mesh')}), 'sets': sets}))
    print(f"{sys.argv[2].split('/')[-1]}: {len(links)} links, {len(J)} joints, {sum(j['type'] == 'prismatic' for j in J.values())} prismatic, {sum(bool(j['mimic']) for j in J.values())} mimic")
