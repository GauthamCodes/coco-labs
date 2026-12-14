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
V7.2: spawn a visitor's URDF in Gazebo, safely.

A URDF from a browser is untrusted. Gazebo loads plugins named in
``<plugin>`` and files named in ``<mesh filename=...>``, so this module
accepts only a robot made of primitive shapes: no meshes, no ``<gazebo>``
extensions, no plugins, sensors or transmissions, no DOCTYPE or entities,
and no URL or file reference anywhere. Anything else is refused with a
reason a person can read; nothing is rewritten. The checked text then goes
to Gazebo's ``/world/<w>/create`` service unchanged (sdformat reads URDF).
"""

import math
import re
import xml.etree.ElementTree as ET

#: The largest URDF accepted, in bytes of UTF-8.
MAX_BYTES = 64 * 1024
#: The most links a spawned robot may have.
MAX_LINKS = 50
#: Spawned names carry this prefix, so a visitor never replaces COCO or the world.
PREFIX = 'visitor_'
#: How many robots one gateway may spawn.
MAX_PER_SESSION = 5

#: Every element a primitive-shape URDF needs, and nothing that loads code or files.
ALLOWED = frozenset({
    'robot', 'link', 'joint', 'inertial', 'origin', 'mass', 'inertia', 'visual',
    'collision', 'geometry', 'box', 'cylinder', 'sphere', 'material', 'color',
    'parent', 'child', 'axis', 'limit', 'dynamics', 'safety_controller',
    'calibration', 'mimic',
})

#: Attribute values that could name a file or a URL.
_REF = re.compile(r'(://|^/|^~|\.\.|\\\\|file:|package:|model:|https?:)', re.I)
_NAME = re.compile(r'^[a-z0-9_]{1,32}$')


class SpawnRefused(ValueError):
    """A URDF this gateway will not hand to Gazebo, with a code and a reason."""

    def __init__(self, code, reason):
        super().__init__(reason)
        self.code = code
        self.reason = reason


def check_urdf(text):
    """
    Return the parsed root of a URDF that is safe to spawn, or raise SpawnRefused.

    Checked before parsing: size, and no DOCTYPE or ENTITY (entity expansion
    is the classic XML attack, and URDF never needs it). Checked after: every
    element is in ALLOWED, no attribute names a file or URL, the root is
    <robot>, and there are 1..MAX_LINKS links.
    """
    if not isinstance(text, str) or not text.strip():
        raise SpawnRefused('empty', 'the URDF is empty')
    if len(text.encode('utf-8')) > MAX_BYTES:
        raise SpawnRefused('too_large', f'the URDF is over {MAX_BYTES // 1024} KB')
    if re.search(r'<!\s*(DOCTYPE|ENTITY)', text, re.I):
        raise SpawnRefused('doctype', 'a DOCTYPE or ENTITY is not allowed')
    try:
        root = ET.fromstring(text)
    except ET.ParseError as e:
        raise SpawnRefused('not_xml', f'not well-formed XML ({e})') from None
    if root.tag != 'robot':
        raise SpawnRefused('not_urdf', 'the root element must be <robot>')
    links = 0
    for el in root.iter():
        tag = el.tag if isinstance(el.tag, str) else ''
        if tag not in ALLOWED:
            what = 'meshes' if tag == 'mesh' else f'<{tag}>'
            raise SpawnRefused(
                'element',
                f'{what} cannot be spawned here: use box, cylinder and sphere only')
        for key, value in el.attrib.items():
            if _REF.search(value or ''):
                raise SpawnRefused(
                    'reference', f'{tag} {key}="{value[:40]}" names a file or URL')
        if tag == 'link':
            links += 1
    if links == 0:
        raise SpawnRefused('no_links', 'the robot has no links')
    if links > MAX_LINKS:
        raise SpawnRefused('too_many_links', f'more than {MAX_LINKS} links')
    return root


def spawn_name(requested, taken):
    """Return PREFIX + a safe, unused name (a suffix is added when it is taken)."""
    ok = isinstance(requested, str) and _NAME.match(requested)
    base = requested if ok else 'robot'
    name = PREFIX + base
    n = 2
    while name in taken:
        name = f'{PREFIX}{base}_{n}'
        n += 1
    return name


def world_xy(map_x, map_y, origin):
    """Return the world point for a map point: map = world - origin (map_origin)."""
    ox, oy = origin if origin else (0.0, 0.0)
    return map_x + ox, map_y + oy


def tilt_deg(qx, qy, qz, qw):
    """Return how far a body's up axis leans from vertical, in degrees."""
    n = math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) or 1.0
    qx, qy = qx / n, qy / n
    # the z component of the rotated up axis: 1 - 2(qx^2 + qy^2)
    up_z = max(-1.0, min(1.0, 1.0 - 2.0 * (qx * qx + qy * qy)))
    return math.degrees(math.acos(up_z))


def verdict(tilt):
    """Say how the robot settled: upright under 15 degrees, tipped over 45."""
    if tilt is None:
        return 'unknown'
    return 'upright' if tilt < 15.0 else 'tipped' if tilt > 45.0 else 'leaning'


class GzSpawner:
    """Gazebo's create service and pose topic, over gz-transport (as actor_node.GzWorld)."""

    def __init__(self, world):
        """Import gz-transport lazily, so the gateway and its tests run without it."""
        from gz.msgs10.boolean_pb2 import Boolean
        from gz.msgs10.entity_factory_pb2 import EntityFactory
        from gz.msgs10.pose_v_pb2 import Pose_V
        from gz.transport13 import Node as GzNode
        self._types = (Boolean, EntityFactory, Pose_V)
        self._node = GzNode()
        self.world = world

    def create(self, urdf, name, x, y, z=0.3, timeout_ms=8000):
        """Spawn a checked URDF at a world point; return True if Gazebo created it."""
        Boolean, EntityFactory, _ = self._types
        req = EntityFactory()
        req.sdf = urdf
        req.name = name
        req.allow_renaming = False
        req.pose.position.x, req.pose.position.y, req.pose.position.z = x, y, z
        ok, rep = self._node.request(
            f'/world/{self.world}/create', req, EntityFactory, Boolean, timeout_ms)
        return bool(ok and rep.data)

    def settle(self, name, seconds=3.0):
        """Watch the model for ``seconds``; return its last (z, tilt), or (None, None)."""
        import threading
        import time
        _, _, Pose_V = self._types
        last = {}
        lock = threading.Lock()

        def on_poses(msg):
            for pose in msg.pose:
                if pose.name == name:
                    o = pose.orientation
                    with lock:
                        last['z'] = pose.position.z
                        last['tilt'] = tilt_deg(o.x, o.y, o.z, o.w)

        topic = f'/world/{self.world}/pose/info'
        self._node.subscribe(Pose_V, topic, on_poses)
        try:
            time.sleep(seconds)
        finally:
            self._node.unsubscribe(topic)
        with lock:
            return last.get('z'), last.get('tilt')


def spawn_and_settle(spawner, urdf, name, x, y, seconds=3.0):
    """Spawn and watch it settle; return the ``spawn_result`` document."""
    if not spawner.create(urdf, name, x, y):
        return {'ok': False, 'name': name, 'detail': 'Gazebo did not create the model'}
    z, tilt = spawner.settle(name, seconds)
    return {'ok': True, 'name': name, 'verdict': verdict(tilt),
            'tilt_deg': None if tilt is None else round(tilt, 1),
            'z_m': None if z is None else round(z, 3), 'settle_s': seconds}
