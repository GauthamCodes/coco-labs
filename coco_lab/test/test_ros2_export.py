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

"""R2.7: "Run in ROS 2" -- the exported package (coco_lab.ros2_export; no ROS needed here)."""

from pathlib import Path
import re
import xml.etree.ElementTree as ET

from coco_lab.ros2_export import export, ExportError, main
import pytest

TEMPLATES = Path(__file__).resolve().parents[1] / 'coco_lab' / 'templates'


@pytest.mark.parametrize('tmpl,kind', [('planner_astar', 'planner'),
                                       ('controller_pure_pursuit', 'controller'),
                                       ('localiser_particle_filter', 'localiser')])
def test_package_is_complete(tmpl, kind):
    src = (TEMPLATES / f'{tmpl}.py').read_text()
    files = export(src, 'mine', 'A. Person', 'Apache-2.0')
    pkg = 'coco_user_mine'
    assert files[f'{pkg}/{pkg}/algorithm.py'] == src          # the user's file, unchanged
    for rel, text in files.items():
        if rel.endswith('.py'):
            compile(text, rel, 'exec')                         # every Python file parses
        assert '{{' not in text, rel
    xml = ET.fromstring(files[f'{pkg}/package.xml'])
    assert xml.find('name').text == pkg and xml.find('license').text == 'Apache-2.0'
    assert xml.find('export/build_type').text == 'ament_python'
    node = files[f'{pkg}/{pkg}/node.py']
    assert f"KIND = '{kind}'" in node and 'load(src)' in node
    launch = files[f'{pkg}/launch/{pkg}.launch.py']
    bt = files.get(f'{pkg}/bt/navigate_to_pose.xml')
    if kind == 'planner':
        assert 'server_name="user_compute_path_to_pose"' in bt
        assert 'server_name="user_follow_path"' not in bt
    elif kind == 'controller':
        assert 'server_name="user_follow_path"' in bt and "'/cmd_vel_nav'" in node
    else:
        assert bt is None and 'navigation_launch.py' in launch and 'map_server' in launch
    if bt:
        # Nav2 gives a server 20 ms to say that it has taken a goal, and a Python node on a busy
        # computer needs longer now and then: two of two drives ended like that (v8.0.1)
        asks, = [e for e in ET.fromstring(bt).iter() if 'server_name' in e.attrib]
        assert asks.get('server_timeout') == '2000'


ALL = [('planner_astar', 'planner'), ('controller_pure_pursuit', 'controller'),
       ('localiser_particle_filter', 'localiser')]


@pytest.mark.parametrize('tmpl,kind', ALL)
def test_the_package_s_words_are_true(tmpl, kind):
    """What a student read in the package and could not use (docs/v8.0.1/STUDENTS.md)."""
    files = export((TEMPLATES / f'{tmpl}.py').read_text(), 'mine')
    readme = files['coco_user_mine/README.md']
    # a shell writes out ~ only at the start of a word: map:=~/gen/... is looked for as it stands
    assert ':=~' not in readme
    # whichever kind this is, the comments give each action its own name
    for rel in ('coco_user_mine/node.py', 'launch/coco_user_mine.launch.py'):
        lines = files[f'coco_user_mine/{rel}'].splitlines()
        for word, action in (('planner', 'user_compute_path_to_pose'),
                             ('controller', 'user_follow_path')):
            said = next(i for i, x in enumerate(lines) if x.startswith(f'  {word}  '))
            assert action in ' '.join(lines[said:said + 2]), (rel, word)
    # Nav2 plans anew every second, and what a controller kept from its first call is then old
    if kind == 'controller':
        assert 'once a second' in readme and 'ctx.memory' in readme


def test_controller_feeds_the_arbiter_never_the_wheels():
    files = export((TEMPLATES / 'controller_pure_pursuit.py').read_text(), 'pp')
    text = '\n'.join(files.values())
    assert '/diff_drive_controller/cmd_vel' not in text.replace(
        "'/diff_drive_controller/odom'", '')
    assert 'cmd_vel_arbiter' in text


def test_refusals(tmp_path):
    with pytest.raises(ExportError):
        export('def plan(c, s, g, ctx):\n    return None\n', 'Bad-Name')
    with pytest.raises(ExportError):
        export('def plan(c, s, g, ctx):\n    return None\n', 'ok', licence='GPL-3.0')
    f = tmp_path / 'a.py'
    f.write_text('def plan(c, s, g, ctx):\n    return None\n')
    assert main([str(f), '--name', 'tiny', '--out', str(tmp_path / 'out')]) == 0
    assert (tmp_path / 'out' / 'coco_user_tiny' / 'setup.py').exists()


REPO = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize('tmpl,kind', ALL)
def test_path_b_brings_coco_up_as_the_stack_runs_did(tmpl, kind):
    """v8.0.1: path B started COCO at Gazebo's spawn, outside the Depot, uncalibrated."""
    files = export((TEMPLATES / f'{tmpl}.py').read_text(), 'mine')
    readme = files['coco_user_mine/README.md']
    b = readme.split('### B.')[1].split('\n## ')[0]
    # the level package's bring-up puts COCO at the level's start, loads the odometry calibration
    # and gives a localiser its start (COCO_INITIAL_POSE), as tools/m6/m6f8_run.sh did
    assert 'ros2 launch coco_level_<level> level.launch.py user_package:=coco_user_mine' in b
    assert 'full_world_robo' not in b
    level_launch = (REPO / 'coco_lab/coco_lab/level_package/launch.py.tmpl').read_text()
    bringup = (REPO / 'coco_lab/coco_lab/level_package/bringup.py.tmpl').read_text()
    assert "os.environ['COCO_INITIAL_POSE']" in level_launch
    assert 'set_pose' in bringup and 'wheel_separation_multiplier' in bringup
    # gen_level.py writes a level to <out>/<id>/: any path the README names after it is there
    for m in re.finditer(r'gen_level\.py \S*?(\w+)\.yaml --out (\S+)', readme):
        lid, out = m.group(1), m.group(2).replace('~', '$HOME').rstrip('/')
        for path in re.findall(r'\$HOME/gen\S*', readme[m.end():]):
            assert path.startswith(f'{out}/{lid}/'), path


def test_the_readme_names_the_site_s_own_buttons():
    files = export((TEMPLATES / 'planner_astar.py').read_text(), 'mine')
    readme = files['coco_user_mine/README.md']
    named = set(re.findall(r'\("([^"]+)"\)', readme))
    pages = {'lab_web/src/editor/WorldEditor.tsx', 'lab_web/src/drive/Data.tsx',
             'lab_web/src/studio/StudioTab.tsx'}
    site = ''.join((REPO / p).read_text(encoding='utf-8') for p in pages)
    assert named, 'the README names no button'
    for label in named:
        assert f'>{label}</button>' in site, label


@pytest.mark.parametrize('tmpl,kind', ALL)
def test_package_xml_names_what_the_package_runs(tmpl, kind):
    files = export((TEMPLATES / f'{tmpl}.py').read_text(), 'mine')
    text = files['coco_user_mine/package.xml']
    assert 'schematypens="http://www.w3.org/2001/XMLSchema"' in text
    deps = {e.text for e in ET.fromstring(text).findall('exec_depend')}
    for need in ('launch', 'launch_ros', 'ament_index_python', 'nav2_common', 'nav2_bringup'):
        assert need in deps, need
    if kind == 'localiser':
        assert {'nav2_map_server', 'nav2_lifecycle_manager'} <= deps
