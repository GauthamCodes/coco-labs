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
World Spec v1: one versioned description of a world and its robot.

README section 5.1: geometry, bays, ramp zone, obstacles and the robot,
from which generators produce the Arena world (here) and, later, the
Gazebo SDF (designed for, not built: every 3D quantity the SDF needs --
box heights and centre heights, the ramp grade -- is carried and
validated, but nothing writes SDF in M1). ``docs/v2/WORLD_SPEC.md`` is the
reference; ``worlds/coco_arena_v1.yaml`` is the COCO arena.

The spec arrives as a parsed dict (YAML is parsed by the caller: this
module is standard-library only, so it runs under Pyodide unchanged).

- :func:`normalize` validates and returns the canonical form: every
  number a float except declared integers, keys in a fixed set, lists in
  their given order. Two YAML files that mean the same world give the same
  canonical form, and :func:`canonical_bytes` (Python's canonical JSON) is
  what ``run_id`` hashes (coco_schemas.runid).
- :func:`arena_map` rasterises the world into the :class:`LabMap` the
  Arena model drives in, in the MAP frame (world + ``world_to_map``), with
  exactly the rules ``gazebo_models/scripts/gen_navigation_world.py`` uses
  for the Stack's saved map, so the two agree cell for cell (tested).
"""

import copy
import json
from typing import Dict, List, Tuple

from .maps import FREE, LabMap, OCCUPIED, UNKNOWN
from .numerics import deterministic, math

SPEC_VERSION = 'coco.world_spec.v1'
#: World Spec v2 (M4.2; docs/v2/adr/0007-world-spec-elevation.md): v1's fields
#: unchanged, plus `elevation`, a list of ramp primitives. A v1 spec's canonical
#: form, and so every hash made from it, is exactly what it was.
SPEC_VERSION_V2 = 'coco.world_spec.v2'
SPEC_VERSIONS = (SPEC_VERSION, SPEC_VERSION_V2)
#: World Spec v3 (M6F.1; docs/v2/m6/WORLD_SPEC_V3.md): the level kit, validated and
#: lowered onto v2's boxes and elevation by coco_lab.worldspec_v3. v1 and v2 never reach it.
SPEC_VERSION_V3 = 'coco.world_spec.v3'
#: the versions with terrain (elevation): the Arena follows it on these
TERRAIN_SPEC_VERSIONS = (SPEC_VERSION_V2, SPEC_VERSION_V3)
BOX_KINDS = ('wall', 'obstacle', 'landmark', 'guard')
ELEVATION_KINDS = ('wedge', 'platform')


class SpecError(ValueError):
    """A World Spec that does not conform to v1."""


# -- validation ---------------------------------------------------------------

def _num(v, where: str, positive: bool = False, nonneg: bool = False) -> float:
    if isinstance(v, bool) or not isinstance(v, (int, float)) \
            or not math.isfinite(v):
        raise SpecError(f'{where}: expected a finite number, got {v!r}')
    if positive and not v > 0:
        raise SpecError(f'{where}: must be > 0, got {v!r}')
    if nonneg and not v >= 0:
        raise SpecError(f'{where}: must be >= 0, got {v!r}')
    return float(v)


def _int(v, where: str, minimum: int = 0) -> int:
    if isinstance(v, bool) or not isinstance(v, int) or v < minimum:
        raise SpecError(f'{where}: expected an int >= {minimum}, got {v!r}')
    return v


def _str(v, where: str) -> str:
    if not isinstance(v, str) or not v:
        raise SpecError(f'{where}: expected a non-empty string, got {v!r}')
    return v


def _vec(v, n: int, where: str) -> List[float]:
    if not isinstance(v, (list, tuple)) or len(v) != n:
        raise SpecError(f'{where}: expected {n} numbers, got {v!r}')
    return [_num(x, f'{where}[{i}]') for i, x in enumerate(v)]


def _keys(d, required, optional, where: str) -> dict:
    if not isinstance(d, dict):
        raise SpecError(f'{where}: expected a mapping, got {type(d).__name__}')
    missing = [k for k in required if k not in d]
    extra = [k for k in d if k not in required and k not in optional]
    if missing:
        raise SpecError(f'{where}: missing {missing}')
    if extra:
        raise SpecError(f'{where}: unknown keys {extra} (v1 refuses, never '
                        'ignores, what it does not define)')
    return d


def _sources(d, where):
    _keys(d, (), tuple(d) if isinstance(d, dict) else (), where)
    return {k: _str(v, f'{where}.{k}') for k, v in d.items()}


#: normalize's last answers, by the spec's exact text (``repr``: types, order
#: and every float's bits) and the numerics in force. The Arena, its maps, its
#: terrain and its hash each normalize the same spec; the checks of a large
#: world took a tenth of a second each time. Every caller gets its own copy.
_KEPT: Dict[tuple, Dict[str, object]] = {}
_KEEP = 8
_PLAIN = (str, int, float, bool, type(None))


def _plain(o) -> bool:
    """Return whether ``o`` is made of dicts with str keys, lists, tuples and scalars only."""
    t = type(o)
    if t is dict:
        return all(type(k) is str and _plain(v) for k, v in o.items())
    if t is list or t is tuple:
        return all(_plain(v) for v in o)
    return t in _PLAIN


def normalize(spec: Dict[str, object]) -> Dict[str, object]:
    """Validate ``spec`` and return its canonical form (a new dict)."""
    try:
        key = (repr(spec), deterministic()) if _plain(spec) else None
    except RecursionError:   # nested past Python's limit: checked as it is, never kept
        key = None
    if key is None:
        return _normalize(spec)
    kept = _KEPT.get(key)
    if kept is None:
        kept = _normalize(spec)
        if len(_KEPT) >= _KEEP:
            del _KEPT[next(iter(_KEPT))]
        _KEPT[key] = kept
    return _copy(kept)


def _copy(spec):
    """Return a deep copy of a normalized spec, built directly unless a part appears twice."""
    seen = set()

    def walk(o):
        t = type(o)
        if t is dict or t is list or t is tuple:
            if id(o) in seen:
                raise LookupError
            seen.add(id(o))
            if t is dict:
                return {k: walk(v) for k, v in o.items()}
            return [walk(v) for v in o] if t is list else tuple(walk(v) for v in o)
        if t in _PLAIN:
            return o
        raise LookupError

    try:
        return walk(spec)
    except (LookupError, RecursionError):
        # shared parts or other types: copy.deepcopy keeps them as they are
        return copy.deepcopy(spec)


def _normalize(spec: Dict[str, object]) -> Dict[str, object]:
    version = spec.get('spec_version') if isinstance(spec, dict) else None
    if version == SPEC_VERSION_V3:
        from .worldspec_v3 import normalize_v3
        return normalize_v3(spec)
    if version not in SPEC_VERSIONS:
        raise SpecError(f'spec_version is {version!r}, this reader '
                        f'knows {SPEC_VERSIONS!r}')
    v2 = version == SPEC_VERSION_V2
    s = _keys(spec, ('spec_version', 'id', 'title', 'frame', 'world_to_map',
                     'bounds', 'boxes', 'ramps', 'robot', 'start', 'arena')
              + (('elevation',) if v2 else ()),
              ('sources', 'notes'), 'spec')
    out: Dict[str, object] = {
        'spec_version': version,
        'id': _str(s['id'], 'id'),
        'title': _str(s['title'], 'title'),
    }
    if s.get('frame') != 'world':
        raise SpecError('frame: v1 geometry is in the Gazebo world frame '
                        '("world")')
    out['frame'] = 'world'
    out['world_to_map'] = _vec(s['world_to_map'], 2, 'world_to_map')
    b = _keys(s['bounds'], ('x_min', 'x_max', 'y_min', 'y_max'), (), 'bounds')
    bounds = {k: _num(b[k], f'bounds.{k}') for k in ('x_min', 'x_max',
                                                     'y_min', 'y_max')}
    if not (bounds['x_min'] < bounds['x_max']
            and bounds['y_min'] < bounds['y_max']):
        raise SpecError(f'bounds: empty or inverted {bounds}')
    out['bounds'] = bounds

    if not isinstance(s['boxes'], list) or not s['boxes']:
        raise SpecError('boxes: expected a non-empty list')
    boxes, ids = [], set()
    for i, bx in enumerate(s['boxes']):
        w = f'boxes[{i}]'
        _keys(bx, ('id', 'kind', 'center', 'size', 'z', 'height'), (), w)
        bid = _str(bx['id'], f'{w}.id')
        if bid in ids:
            raise SpecError(f'{w}.id: {bid!r} used twice')
        ids.add(bid)
        if bx['kind'] not in BOX_KINDS:
            raise SpecError(f'{w}.kind: {bx["kind"]!r} not in {BOX_KINDS}')
        size = _vec(bx['size'], 2, f'{w}.size')
        if min(size) <= 0:
            raise SpecError(f'{w}.size: must be > 0, got {size}')
        boxes.append({'id': bid, 'kind': bx['kind'],
                      'center': _vec(bx['center'], 2, f'{w}.center'),
                      'size': size,
                      'z': _num(bx['z'], f'{w}.z', nonneg=True),
                      'height': _num(bx['height'], f'{w}.height',
                                     positive=True)})
    out['boxes'] = boxes

    r = _keys(s['ramps'], ('angle_deg', 'foot_x', 'run', 'platform_length',
                           'width', 'centres_y'), (), 'ramps')
    centres = r['centres_y']
    if not isinstance(centres, list) or not centres:
        raise SpecError('ramps.centres_y: expected a non-empty list')
    out['ramps'] = {
        'angle_deg': _num(r['angle_deg'], 'ramps.angle_deg', positive=True),
        'foot_x': _num(r['foot_x'], 'ramps.foot_x'),
        'run': _num(r['run'], 'ramps.run', positive=True),
        'platform_length': _num(r['platform_length'],
                                'ramps.platform_length', positive=True),
        'width': _num(r['width'], 'ramps.width', positive=True),
        'centres_y': [_num(c, f'ramps.centres_y[{i}]')
                      for i, c in enumerate(centres)],
    }
    if out['ramps']['angle_deg'] >= 90:
        raise SpecError('ramps.angle_deg: must be < 90')

    rb = _keys(s['robot'], ('wheel_radius', 'wheel_separation', 'radius',
                            'ground_clearance', 'limits', 'lidar'), (),
               'robot')
    lim = _keys(rb['limits'], ('teleop_linear', 'teleop_angular',
                               'auto_linear', 'auto_angular',
                               'linear_accel', 'angular_accel'), (),
                'robot.limits')
    li = _keys(rb['lidar'], ('mount', 'samples', 'angle_min', 'angle_max',
                             'range_min', 'range_max'), (), 'robot.lidar')
    lidar = {'mount': _vec(li['mount'], 3, 'robot.lidar.mount'),
             'samples': _int(li['samples'], 'robot.lidar.samples', 1),
             'angle_min': _num(li['angle_min'], 'robot.lidar.angle_min'),
             'angle_max': _num(li['angle_max'], 'robot.lidar.angle_max'),
             'range_min': _num(li['range_min'], 'robot.lidar.range_min',
                               nonneg=True),
             'range_max': _num(li['range_max'], 'robot.lidar.range_max',
                               positive=True)}
    if not lidar['angle_min'] <= lidar['angle_max']:
        raise SpecError('robot.lidar: angle_min > angle_max')
    if not lidar['range_min'] < lidar['range_max']:
        raise SpecError('robot.lidar: range_min >= range_max')
    out['robot'] = {
        'wheel_radius': _num(rb['wheel_radius'], 'robot.wheel_radius',
                             positive=True),
        'wheel_separation': _num(rb['wheel_separation'],
                                 'robot.wheel_separation', positive=True),
        'radius': _num(rb['radius'], 'robot.radius', positive=True),
        'ground_clearance': _num(rb['ground_clearance'],
                                 'robot.ground_clearance', nonneg=True),
        'limits': {k: _num(lim[k], f'robot.limits.{k}', positive=True)
                   for k in ('teleop_linear', 'teleop_angular',
                             'auto_linear', 'auto_angular', 'linear_accel',
                             'angular_accel')},
        'lidar': lidar,
    }
    st = _keys(s['start'], ('x', 'y', 'theta'), (), 'start')
    out['start'] = {k: _num(st[k], f'start.{k}') for k in ('x', 'y', 'theta')}
    ar = _keys(s['arena'], ('resolution', 'margin', 'dt', 'unknown'), (),
               'arena')
    if ar['unknown'] not in ('blocked',):
        raise SpecError('arena.unknown: v1 knows only "blocked" (the Stack '
                        'runs Nav2 with allow_unknown false)')
    out['arena'] = {'resolution': _num(ar['resolution'], 'arena.resolution',
                                       positive=True),
                    'margin': _num(ar['margin'], 'arena.margin', nonneg=True),
                    'dt': _num(ar['dt'], 'arena.dt', positive=True),
                    'unknown': ar['unknown']}
    if v2:
        out['elevation'] = _elevation(s['elevation'])
    if 'sources' in s:
        out['sources'] = _sources(s['sources'], 'sources')
    if 'notes' in s:
        out['notes'] = _str(s['notes'], 'notes')
    return out


def _elevation(items) -> List[Dict[str, object]]:
    """v2's ramp primitives (ADR 0007), in the world frame: wedges and platforms."""
    if not isinstance(items, list) or not items:
        raise SpecError('elevation: expected a non-empty list')
    out, ids = [], set()
    for i, e in enumerate(items):
        w = f'elevation[{i}]'
        if not isinstance(e, dict) or e.get('kind') not in ELEVATION_KINDS:
            raise SpecError(f'{w}.kind: expected one of {ELEVATION_KINDS}')
        if e['kind'] == 'wedge':
            # a right triangular prism: its foot edge at `foot` (a point on the edge's
            # midline), rising along `yaw` over `run` to `rise`, `width` across
            _keys(e, ('id', 'kind', 'foot', 'yaw', 'run', 'rise', 'width'), (), w)
            item = {'id': _str(e['id'], f'{w}.id'), 'kind': 'wedge',
                    'foot': _vec(e['foot'], 2, f'{w}.foot'),
                    'yaw': _num(e['yaw'], f'{w}.yaw'),
                    'run': _num(e['run'], f'{w}.run', positive=True),
                    'rise': _num(e['rise'], f'{w}.rise', positive=True),
                    'width': _num(e['width'], f'{w}.width', positive=True)}
        else:
            # a flat-topped box standing on the ground, axis-aligned: its top is size[2]
            _keys(e, ('id', 'kind', 'center', 'size'), (), w)
            size = _vec(e['size'], 3, f'{w}.size')
            if min(size) <= 0:
                raise SpecError(f'{w}.size: must be > 0, got {size}')
            item = {'id': _str(e['id'], f'{w}.id'), 'kind': 'platform',
                    'center': _vec(e['center'], 2, f'{w}.center'), 'size': size}
        if item['id'] in ids:
            raise SpecError(f'{w}.id: {item["id"]!r} used twice')
        ids.add(item['id'])
        out.append(item)
    return out


def canonical_bytes(spec: Dict[str, object]) -> bytes:
    """Return the canonical bytes of a spec (normalised first)."""
    return json.dumps(normalize(spec), sort_keys=True, separators=(',', ':'),
                      ensure_ascii=True, allow_nan=False).encode('ascii')


# -- the Arena world ------------------------------------------------------------

def scan_height(spec: Dict[str, object]) -> float:
    """Return the LiDAR beam height above the ground (m)."""
    rb = spec['robot']
    return rb['ground_clearance'] + rb['lidar']['mount'][2]


def ramp_rectangles(spec) -> List[Tuple[float, float, float, float]]:
    """
    Return each ramp bay's footprint at the LiDAR scan height.

    A flat-ground beam hits the up-ramp where the ramp is as high as the
    beam, ``inset = scan_height / tan(angle)`` past the foot, and the
    down-ramp the same distance before its far foot. ``(x0, x1, y0, y1)``
    in the world frame.
    """
    r = spec['ramps']
    inset = scan_height(spec) / math.tan(math.radians(r['angle_deg']))
    x0 = r['foot_x'] + inset
    x1 = r['foot_x'] + 2 * r['run'] + r['platform_length'] - inset
    return [(x0, x1, y - r['width'] / 2, y + r['width'] / 2)
            for y in r['centres_y']]


def box_rectangles(spec) -> List[Tuple[float, float, float, float]]:
    """Return every box's footprint ``(x0, x1, y0, y1)``, world frame."""
    out = []
    for b in spec['boxes']:
        (x, y), (sx, sy) = b['center'], b['size']
        out.append((x - sx / 2, x + sx / 2, y - sy / 2, y + sy / 2))
    return out


def arena_map(spec: Dict[str, object], map_id: str = '') -> LabMap:
    """
    Rasterise the world into the Arena's LabMap, in the MAP frame.

    The rules are ``gen_navigation_world.py``'s, so the result equals the
    Stack's saved map: cells inside the bounds are free; a ramp's scan-height
    footprint is occupied on its one-cell rim and unknown inside (the scan
    sees the silhouette, not the interior); every cell a box's collision
    rectangle touches (conservatively, half a cell grown) is occupied; the
    ``margin`` outside the bounds is unknown. Unknown is non-traversable
    (``arena.unknown == "blocked"``).
    """
    spec = normalize(spec)
    b, res = spec['bounds'], spec['arena']['resolution']
    m = spec['arena']['margin']
    ox, oy = b['x_min'] - m, b['y_min'] - m
    width = round((b['x_max'] - b['x_min'] + 2 * m) / res)
    height = round((b['y_max'] - b['y_min'] + 2 * m) / res)
    dx, dy = spec['world_to_map']
    if spec['spec_version'] in TERRAIN_SPEC_VERSIONS:
        return terrain_map(spec, map_id, scan_only=False)
    occ = _rasterise(b, res, ox, oy, width, height, ramp_rectangles(spec),
                     box_rectangles(spec))
    return LabMap(width, height, bytes(occ), map_id=map_id or spec['id'],
                  resolution=res, origin=(ox + dx, oy + dy), frame='map',
                  meta={'world_spec': spec['id']})


def terrain_map(spec: Dict[str, object], map_id: str = '', scan_only: bool = False) -> LabMap:
    """
    Rasterise a World Spec v2 arena (M4.3; ADR 0007), in the MAP frame.

    The ramps are not obstacles here: the robot drives up them
    (coco_lab.terrain). Boxes are rasterised as in v1. Unless
    ``scan_only``, each cell where the surface drops by more than
    no slope explains (``Terrain.drop_threshold``) to a neighbour -- the sides
    of a wedge or a platform --
    is occupied: the robot cannot drive off (or onto) a ledge. The LiDAR
    scans the ``scan_only`` map (boxes alone) and meets the ramps
    analytically, wherever the surface stands above its beam.
    """
    from .terrain import Terrain
    spec = normalize(spec)
    b, res = spec['bounds'], spec['arena']['resolution']
    m = spec['arena']['margin']
    ox, oy = b['x_min'] - m, b['y_min'] - m
    width = round((b['x_max'] - b['x_min'] + 2 * m) / res)
    height = round((b['y_max'] - b['y_min'] + 2 * m) / res)
    occ = _rasterise(b, res, ox, oy, width, height, [], box_rectangles(spec))
    if not scan_only:
        # the solids in the WORLD frame, where this grid is built
        t = Terrain(dict(spec, world_to_map=[0.0, 0.0]))
        drop = t.drop_threshold(res)
        for x0, x1, y0, y1 in t.bounds():
            c0 = max(1, math.floor((x0 - ox) / res) - 2)
            c1 = min(width - 2, math.ceil((x1 - ox) / res) + 2)
            r0 = max(1, math.floor(height - (y1 - oy) / res) - 2)
            r1 = min(height - 2, math.ceil(height - (y0 - oy) / res) + 2)
            for r in range(r0, r1 + 1):
                y = oy + (height - r - 0.5) * res
                for col in range(c0, c1 + 1):
                    x = ox + (col + 0.5) * res
                    hc = t.height(x, y)
                    if any(abs(hc - t.height(x + ex, y + ey)) > drop
                           for ex, ey in ((res, 0.0), (-res, 0.0), (0.0, res), (0.0, -res))) \
                            and occ[r * width + col] == FREE:
                        occ[r * width + col] = OCCUPIED
    dx, dy = spec['world_to_map']
    return LabMap(width, height, bytes(occ), map_id=map_id or spec['id'],
                  resolution=res, origin=(ox + dx, oy + dy), frame='map',
                  meta={'world_spec': spec['id'], 'terrain': 'scan' if scan_only else 'drive'})


def _rasterise(b, res, ox, oy, width, height, ramps, boxes) -> bytearray:
    """
    Apply arena_map's rules, visiting each rectangle's cells only (M1.5).

    The same per-cell tests, in the same order (bounds, then each ramp in
    turn, then any box), with the same cell centres, so the output is
    identical to testing every cell against every rectangle -- only the
    cells a rectangle cannot touch are skipped (timings:
    docs/v2/data/m1/coldstart/).
    """
    h = res / 2
    xs = [ox + (col + 0.5) * res for col in range(width)]
    ys = [oy + (height - row - 0.5) * res for row in range(height)]
    inside = bytes(FREE if b['x_min'] < x < b['x_max'] else UNKNOWN
                   for x in xs)
    unknown_row = bytes([UNKNOWN]) * width
    occ = bytearray(width * height)
    for row, y in enumerate(ys):
        occ[row * width:(row + 1) * width] = (
            inside if b['y_min'] < y < b['y_max'] else unknown_row)

    def cols(lo, hi):
        c0 = max(0, math.floor((lo - ox) / res - 0.5) - 1)
        c1 = min(width - 1, math.ceil((hi - ox) / res - 0.5) + 1)
        return [c for c in range(c0, c1 + 1) if lo < xs[c] < hi]

    def rows(lo, hi):
        r0 = max(0, math.floor(height - 0.5 - (hi - oy) / res) - 1)
        r1 = min(height - 1, math.ceil(height - 0.5 - (lo - oy) / res) + 1)
        return [r for r in range(r0, r1 + 1) if lo < ys[r] < hi]

    for a, bb, c, d in ramps:
        cs = cols(a - h, bb + h)
        for r in rows(c - h, d + h):
            y, base = ys[r], r * width
            for col in cs:
                x = xs[col]
                occ[base + col] = (OCCUPIED if min(abs(x - a), abs(x - bb),
                                                   abs(y - c), abs(y - d))
                                   <= res else UNKNOWN)
    for a, bb, c, d in boxes:
        cs = cols(a - h, bb + h)
        for r in rows(c - h, d + h):
            base = r * width
            for col in cs:
                occ[base + col] = OCCUPIED
    return occ


def to_map_frame(spec, x: float, y: float) -> Tuple[float, float]:
    """Convert a world-frame point into the map frame."""
    dx, dy = spec['world_to_map']
    return (x + dx, y + dy)
