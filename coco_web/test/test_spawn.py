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

"""V7.2: a visitor's URDF spawns only if it is primitive shapes; the result says how it settled."""

import math

from coco_web import control, protocol, spawn
import pytest

BOX = ('<robot name="cart"><link name="base"><inertial><mass value="1"/>'
       '<inertia ixx="0.1" iyy="0.1" izz="0.1" ixy="0" ixz="0" iyz="0"/></inertial>'
       '<visual><geometry><box size="0.4 0.3 0.1"/></geometry>'
       '<material name="m"><color rgba="1 0 0 1"/></material></visual>'
       '<collision><geometry><box size="0.4 0.3 0.1"/></geometry></collision></link>'
       '<link name="wheel"><visual><geometry>'
       '<cylinder radius="0.05" length="0.02"/></geometry></visual></link>'
       '<joint name="j" type="continuous"><parent link="base"/><child link="wheel"/>'
       '<origin xyz="0 0.2 0"/><axis xyz="0 1 0"/></joint></robot>')

MESH = ('<robot><link name="a"><visual><geometry>'
        '<mesh filename="package://x/m.stl"/></geometry></visual></link></robot>')
TEXTURE = ('<robot><link name="a"><visual><material name="m">'
           '<texture filename="/etc/passwd"/></material></visual></link></robot>')


def test_a_primitive_robot_is_accepted():
    assert spawn.check_urdf(BOX).tag == 'robot'


@pytest.mark.parametrize('urdf, code', [
    ('', 'empty'),
    ('<robot>' + 'x' * (spawn.MAX_BYTES + 1) + '</robot>', 'too_large'),
    ('<!DOCTYPE r [<!ENTITY a "aaaa">]><robot><link name="a"/></robot>', 'doctype'),
    ('<robot><link name="a">', 'not_xml'),
    ('<sdf><model name="a"/></sdf>', 'not_urdf'),
    ('<robot name="r"/>', 'no_links'),
    (MESH, 'element'),
    ('<robot><link name="a"/><gazebo><plugin name="p" filename="libevil.so"/></gazebo></robot>',
     'element'),
    ('<robot><link name="a"/><gazebo reference="a"><sensor type="camera"/></gazebo></robot>',
     'element'),
    ('<robot><link name="a"/><transmission name="t"/></robot>', 'element'),
    (TEXTURE, 'element'),
    ('<robot name="file:///etc/passwd"><link name="a"/></robot>', 'reference'),
    ('<robot><link name="https://evil.example/x"/></robot>', 'reference'),
    ('<robot><link name="../../x"/></robot>', 'reference'),
    ('<robot>' + '<link name="l"/>' * (spawn.MAX_LINKS + 1) + '</robot>', 'too_many_links'),
])
def test_anything_that_could_load_code_or_files_is_refused(urdf, code):
    with pytest.raises(spawn.SpawnRefused) as exc:
        spawn.check_urdf(urdf)
    assert exc.value.code == code
    assert exc.value.reason


def test_names_are_prefixed_safe_and_never_reused():
    assert spawn.spawn_name('cart', set()) == 'visitor_cart'
    assert spawn.spawn_name('coco', set()) == 'visitor_coco'
    assert spawn.spawn_name('../../evil', set()) == 'visitor_robot'
    assert spawn.spawn_name('cart', {'visitor_cart'}) == 'visitor_cart_2'
    assert spawn.spawn_name('cart', {'visitor_cart', 'visitor_cart_2'}) == 'visitor_cart_3'


def test_map_points_become_world_points():
    assert spawn.world_xy(1.0, 2.0, (-0.5, 3.0)) == (0.5, 5.0)
    assert spawn.world_xy(1.0, 2.0, None) == (1.0, 2.0)


def test_tilt_and_verdict():
    assert spawn.tilt_deg(0, 0, 0, 1) == pytest.approx(0.0)
    yaw = (0, 0, math.sin(0.7), math.cos(0.7))
    assert spawn.tilt_deg(*yaw) == pytest.approx(0.0, abs=1e-6)
    half = math.radians(90) / 2
    assert spawn.tilt_deg(math.sin(half), 0, 0, math.cos(half)) == pytest.approx(90.0)
    verdicts = [spawn.verdict(t) for t in (2.0, 30.0, 80.0, None)]
    assert verdicts == ['upright', 'leaning', 'tipped', 'unknown']


class FakeSpawner:
    """Stands in for GzSpawner: says whether Gazebo created it and how it settled."""

    def __init__(self, created=True, settled=(0.05, 3.2)):
        self.created, self.settled, self.calls = created, settled, []

    def create(self, urdf, name, x, y):
        self.calls.append((name, x, y))
        return self.created

    def settle(self, name, seconds):
        return self.settled


def test_spawn_and_settle_reports_how_it_settled():
    assert spawn.spawn_and_settle(FakeSpawner(), BOX, 'visitor_cart', 1.0, 2.0) == {
        'ok': True, 'name': 'visitor_cart', 'verdict': 'upright', 'tilt_deg': 3.2,
        'z_m': 0.05, 'settle_s': 3.0}
    unknown = spawn.spawn_and_settle(FakeSpawner(settled=(None, None)), BOX, 'v', 0, 0)
    assert unknown['verdict'] == 'unknown'
    assert spawn.spawn_and_settle(FakeSpawner(created=False), BOX, 'v', 0, 0) == {
        'ok': False, 'name': 'v', 'detail': 'Gazebo did not create the model'}


def test_the_intent_is_additive_validated_and_driver_only():
    frame = protocol.decode(
        '{"type": "spawn_urdf", "id": 7, "urdf": "<robot/>", "x": 1, "y": -2}')
    assert frame == {'type': 'spawn_urdf', 'id': 7, 'urdf': '<robot/>', 'name': 'robot',
                     'x': 1.0, 'y': -2.0}
    for bad in ('{"type": "spawn_urdf", "urdf": 3, "x": 0, "y": 0}',
                '{"type": "spawn_urdf", "urdf": "<robot/>", "x": 1e999, "y": 0}',
                '{"type": "spawn_urdf", "urdf": "<robot/>", "x": 0, "y": 0, "path": "/"}'):
        with pytest.raises(protocol.ProtocolError):
            protocol.decode(bad)
    assert 'spawn_urdf' in control.COMMAND_INTENTS
    assert protocol.spawn_result(7, {'ok': True}) == {'type': 'spawn_result', 'id': 7, 'ok': True}
