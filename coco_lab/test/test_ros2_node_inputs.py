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
v8.0.1: the generated ROS 2 node gives every call inputs of its own, as the browser does.

The node of a real package runs here with small stand-ins for ROS (none is needed to test its own
rules): what algorithm.py does to its map must not hide a collision from the node, and what it does
to its path, its goal or COCO's limits must not reach the next call or the wheels.
"""

import ast
from pathlib import Path
import re
import sys
import types

from coco_lab import experiments as E
from coco_lab.ros2_export import export
import pytest


class Stamp:
    """A time or a duration in nanoseconds."""

    def __init__(self, nanoseconds=0, seconds=0.0):
        self.nanoseconds = int(nanoseconds + round(seconds * 1e9))

    @staticmethod
    def from_msg(m):
        return Stamp(m.sec * 10**9 + m.nanosec)

    def __sub__(self, other):
        return Stamp(self.nanoseconds - other.nanoseconds)

    def __add__(self, other):
        return Stamp(self.nanoseconds + other.nanoseconds)

    def __ge__(self, other):
        return self.nanoseconds >= other.nanoseconds

    def __lt__(self, other):
        return self.nanoseconds < other.nanoseconds

    def to_msg(self):
        return Msg(sec=self.nanoseconds // 10**9, nanosec=self.nanoseconds % 10**9)


class Msg:
    """A message: the fields it was given; others appear when they are written to."""

    def __init__(self, **fields):
        self.__dict__.update(fields)

    def __getattr__(self, name):
        if name.startswith('__') or name.isupper():
            raise AttributeError(name)
        value = [] if name == 'poses' else Msg()
        setattr(self, name, value)
        return value


class Node:
    """The part of rclpy's Node that the generated node uses."""

    def __init__(self, name):
        self.params, self.said, self.sent, self.clock = {}, [], [], 0

    def declare_parameter(self, name, value):
        self.params[name] = value

    def get_parameter(self, name):
        return Msg(value=self.params[name])

    def get_logger(self):
        say = types.SimpleNamespace()
        say.info = say.warn = say.error = lambda text, **_: self.said.append(text)
        return say

    def get_clock(self):
        self.clock += 1
        return types.SimpleNamespace(now=lambda: Stamp(self.clock * 10**8))

    def create_subscription(self, *a, **k):
        pass

    def create_publisher(self, kind, topic, qos):
        return types.SimpleNamespace(publish=self.sent.append)


class Goal:
    """An action's goal handle."""

    is_cancel_requested = False

    def __init__(self, request):
        self.request, self.ended = request, None

    def abort(self):
        self.ended = 'aborted'

    def succeed(self):
        self.ended = 'succeeded'

    def publish_feedback(self, fb):
        pass


def action(**codes):
    return types.SimpleNamespace(Result=type('Result', (Msg,), codes), Feedback=Msg)


@pytest.fixture
def node_of(monkeypatch, tmp_path):
    """Return a function that makes the node of a file's own package."""
    def module(name, **names):
        m = types.ModuleType(name)
        m.__dict__.update(names)
        monkeypatch.setitem(sys.modules, name, m)
    ros = {'ticks': 10**9}

    def ok():
        ros['ticks'] -= 1
        return ros['ticks'] >= 0
    any_ = type('Anything', (), {'__init__': lambda self, *a, **k: None})
    module('geometry_msgs')
    module('geometry_msgs.msg', **{k: Msg for k in (
        'PoseStamped', 'PoseWithCovarianceStamped', 'TransformStamped', 'TwistStamped',
        'Quaternion')})
    module('nav2_msgs')
    module('nav2_msgs.action',
           ComputePathToPose=action(UNKNOWN=1, TF_ERROR=2, START_OCCUPIED=3, GOAL_OCCUPIED=4,
                                    NO_VALID_PATH=5, START_OUTSIDE_MAP=6, GOAL_OUTSIDE_MAP=7),
           FollowPath=action(INVALID_PATH=1, NO_VALID_CONTROL=2, UNKNOWN=3,
                             FAILED_TO_MAKE_PROGRESS=4))
    module('nav2_msgs.msg', Costmap=Msg)
    module('nav_msgs')
    module('nav_msgs.msg', OccupancyGrid=Msg, Odometry=Msg, Path=Msg)
    module('rclpy', ok=ok)
    module('rclpy.action', ActionServer=any_, CancelResponse=any_, GoalResponse=any_)
    module('rclpy.callback_groups', ReentrantCallbackGroup=any_)
    module('rclpy.duration', Duration=Stamp)
    module('rclpy.executors', MultiThreadedExecutor=any_)
    module('rclpy.node', Node=Node)
    module('rclpy.qos', DurabilityPolicy=Msg(TRANSIENT_LOCAL=1),
           ReliabilityPolicy=Msg(RELIABLE=1), QoSProfile=any_)
    module('rclpy.time', Time=Stamp)
    module('sensor_msgs')
    module('sensor_msgs.msg', LaserScan=Msg)
    module('tf2_ros', Buffer=any_, TransformBroadcaster=any_, TransformListener=any_)

    def make(source, ticks=10**9):
        ros['ticks'] = ticks
        files = export(source, 'mine')
        (tmp_path / 'algorithm.py').write_text(files['coco_user_mine/coco_user_mine/algorithm.py'])
        names = {'__name__': 'node', '__file__': str(tmp_path / 'node.py')}
        exec(compile(files['coco_user_mine/coco_user_mine/node.py'], 'node.py', 'exec'), names)
        return names['UserNode']()
    return make


#: what ROS 2 Jazzy's own Node keeps under a name (rclpy/node.py: its attributes and its methods)
KEPT_BY_ROS = set("""
_allow_undeclared_parameters _apply_descriptor _apply_descriptor_and_set _apply_descriptors
_apply_floating_point_range _apply_integer_range _call_post_set_parameters_callback
_call_pre_set_parameters_callback _check_undeclared_parameters _clients _clock _context
_count_clients_or_servers _count_publishers_or_subscribers _declare_parameter_common
_default_callback_group _descriptors _get_info_by_topic _guards _logger _logger_service
_parameter_event_publisher _parameter_overrides _parameter_service _parameters
_post_set_parameters_callbacks _pre_set_parameters_callbacks _publishers _rate_group
_services _set_parameters_atomically _set_parameters_atomically_common _subscriptions
_time_source _timers _type_description_service _validate_qos_or_depth_parameter
_validate_topic_or_service_name _wake_executor add_on_set_parameters_callback
add_post_set_parameters_callback add_pre_set_parameters_callback add_waitable clients
context count_clients count_publishers count_services count_subscribers create_client
create_guard_condition create_publisher create_rate create_service create_subscription
create_timer declare_parameter declare_parameters default_callback_group describe_parameter
describe_parameters destroy_client destroy_guard_condition destroy_node destroy_publisher
destroy_rate destroy_service destroy_subscription destroy_timer executor
get_client_names_and_types_by_node get_clock get_fully_qualified_name
get_fully_qualified_node_names get_logger get_name get_namespace get_node_names
get_node_names_and_namespaces get_node_names_and_namespaces_with_enclaves get_parameter
get_parameter_or get_parameter_type get_parameter_types get_parameters
get_parameters_by_prefix get_publisher_names_and_types_by_node get_publishers_info_by_topic
get_service_names_and_types get_service_names_and_types_by_node
get_subscriber_names_and_types_by_node get_subscriptions_info_by_topic
get_topic_names_and_types guards handle has_parameter list_parameters publishers
remove_on_set_parameters_callback remove_post_set_parameters_callback
remove_pre_set_parameters_callback remove_waitable resolve_service_name resolve_topic_name
services set_descriptor set_parameters set_parameters_atomically subscriptions timers
undeclare_parameter wait_for_node waitables
""".split())
RCLPY = Path('/opt/ros/jazzy/lib/python3.12/site-packages/rclpy/node.py')


@pytest.mark.parametrize('kind', ['planner', 'controller', 'localiser'])
def test_the_node_uses_no_name_that_ros_keeps_for_itself(kind):
    """A method called ``_context`` was hidden by the Node's own: the node ended as it began."""
    name = {'planner': 'planner_astar', 'controller': 'controller_pure_pursuit',
            'localiser': 'localiser_particle_filter'}[kind]
    source = (Path(E.__file__).parent / 'templates' / f'{name}.py').read_text()
    files = export(source, 'mine', 'A. Person', 'Apache-2.0')
    cls, = [n for n in ast.parse(files['coco_user_mine/coco_user_mine/node.py']).body
            if isinstance(n, ast.ClassDef)
            and any(getattr(b, 'id', '') == 'Node' for b in n.bases)]
    own = {n.name for n in cls.body if isinstance(n, ast.FunctionDef)} - {'__init__'}
    own |= {n.attr for n in ast.walk(cls) if isinstance(n, ast.Attribute)
            and isinstance(n.ctx, ast.Store) and getattr(n.value, 'id', '') == 'self'}
    assert len(own) > 10 and not own & KEPT_BY_ROS
    if RCLPY.is_file():   # where ROS 2 is, its own file says whether the list still holds
        real = RCLPY.read_text()
        assert set(re.findall(r'self\.(_?[A-Za-z]\w*)\s*(?::[^=\n]+)?=(?!=)', real)) <= KEPT_BY_ROS


def pose(x, y):
    return Msg(position=Msg(x=x, y=y, z=0.0), orientation=Msg(x=0.0, y=0.0, z=0.0, w=1.0))


STAMP = Msg(sec=0, nanosec=0)


COST = {'#': 254, 'o': 253, '?': 255, '.': 0}


def costmap(rows, resolution=1.0):
    """Return a nav2_msgs/Costmap; ``#`` a wall, ``o`` too close to one, ``?`` unknown."""
    return Msg(header=Msg(stamp=STAMP, frame_id='map'),
               metadata=Msg(map_load_time=STAMP, update_time=STAMP, layer='master',
                            resolution=resolution, size_x=len(rows[0]), size_y=len(rows),
                            origin=pose(0.0, 0.0)),
               data=[COST[c] for row in rows for c in row])


STRAIGHT = 'def plan(costmap, start, goal, ctx):\n    {}\n    return [start, goal]\n'


@pytest.mark.parametrize('does', ['pass', 'costmap.data = [0] * len(costmap.data)',
                                  'costmap.metadata.origin.position.y = 50.0'])
@pytest.mark.parametrize('rows,ended', [(('...#...', '...#...'), 'aborted'),
                                        (('.......', '...#...'), 'succeeded')])
def test_a_planner_cannot_hide_a_wall_from_the_node(node_of, does, rows, ended):
    node = node_of(STRAIGHT.format(does))
    node.costmap = costmap(rows)
    goal = Goal(Msg(use_start=True, start=Msg(pose=pose(0.5, 0.5)), goal=Msg(pose=pose(6.5, 0.5))))
    res = node._plan(goal)
    assert goal.ended == ended, node.said
    if ended == 'aborted':
        assert res.error_code == 5 and 'lethal' in node.said[-1]
    else:
        ys = {round(p.pose.position.y, 6) for p in res.path.poses}
        assert ys == {0.5}


def test_a_controller_cannot_change_its_path_its_goal_or_cocos_limits(node_of):
    node = node_of('from coco_lab.api import Twist\n'
                   'def control(state, scan, path, ctx):\n'
                   '    print(path, state.goal, ctx.robot, sorted(ctx.params))\n'
                   '    for p in path:\n'
                   '        p.x, p.y = p.x - state.pose.x, p.y - state.pose.y\n'
                   '    state.goal.x = state.pose.x\n'
                   '    state.goal.y = state.pose.y\n'
                   '    ctx.robot.max_linear = 9.0\n'
                   '    ctx.params["mine"] = 1\n'
                   '    return Twist.of(5.0, -7.0)\n', ticks=40)
    api = node._follow.__globals__['api']
    node._robot_pose = lambda: api.Pose2D(1.0, 1.0, 0.0)
    node.scan = Msg(header=Msg(stamp=STAMP, frame_id='lidar_link'), angle_min=0.0, angle_max=1.0,
                    angle_increment=1.0, time_increment=0.0, scan_time=0.1, range_min=0.1,
                    range_max=12.0, ranges=[1.0, 2.0], intensities=[])
    node.odom = Msg(twist=Msg(twist=Msg(linear=Msg(x=0.0), angular=Msg(z=0.0))))
    goal = Goal(Msg(path=Msg(poses=[Msg(pose=pose(x, 2.0)) for x in (1.0, 2.0, 3.0)])))
    node._follow(goal)
    said = [t for t in node.said if t.startswith('[Pose2D')]
    assert len(said) > 3 and len(set(said)) == 1, 'a later call got what an earlier one changed'
    assert goal.ended is None, 'the node took the robot for being at the goal'
    assert node.sent and all(m.twist.linear.x <= 0.3 and m.twist.angular.z >= -1.0
                             for m in node.sent)


def test_a_localiser_gets_its_start_and_its_map_anew(node_of):
    node = node_of('from coco_lab.api import PoseWithCovariance\n'
                   'def localise(odom, scan, map, ctx):\n'
                   '    print(ctx.initial_pose, map.info.resolution, len(map.data))\n'
                   '    p = ctx.initial_pose\n'
                   '    out = PoseWithCovariance.of(p.x, p.y, p.theta, 0.1, 0.1, 0.1)\n'
                   '    p.x = 99.0\n'
                   '    map.data = ()\n'
                   '    map.info.resolution = 7.0\n'
                   '    return out\n')
    node.start = (1.0, 2.0, 0.0)
    node.tfb = types.SimpleNamespace(sendTransform=lambda t: None)
    node.scan = Msg(header=Msg(stamp=STAMP, frame_id='lidar_link'), angle_min=0.0, angle_max=1.0,
                    angle_increment=1.0, time_increment=0.0, scan_time=0.1, range_min=0.1,
                    range_max=12.0, ranges=[1.0, 2.0], intensities=[])
    node.grid = Msg(header=Msg(stamp=STAMP, frame_id='map'), data=[0] * 6,
                    info=Msg(map_load_time=STAMP, resolution=0.05, width=3, height=2,
                             origin=pose(0.0, 0.0)))
    for tenth in range(1, 4):
        zero = Msg(x=0.0, y=0.0, z=0.0)
        node._odom(Msg(header=Msg(stamp=Msg(sec=tenth, nanosec=0), frame_id='odom'),
                       child_frame_id='base_footprint',
                       pose=Msg(pose=pose(0.0, 0.0), covariance=[0.0] * 36),
                       twist=Msg(twist=Msg(linear=zero, angular=zero), covariance=[0.0] * 36)))
    said = [t for t in node.said if t.startswith('Pose2D')]
    assert len(said) == 3 and len(set(said)) == 1, node.said
    assert [m.pose.pose.position.x for m in node.sent] == [1.0] * 3


def test_only_the_memory_stays_from_call_to_call(node_of):
    node = node_of('from coco_lab.api import Twist\n'
                   'def control(state, scan, path, ctx):\n'
                   '    n = ctx.memory["n"] = ctx.memory.get("n", 0) + 1\n'
                   '    print(ctx.dt, ctx.budget, ctx.rng is not None, sorted(ctx.params), n)\n'
                   '    ctx.dt, ctx.budget, ctx.rng, ctx.params["mine"] = 9.0, 3, None, n\n'
                   '    return Twist.of(0.0, 0.0)\n')
    for _ in range(3):
        node._call(None, None, None)
    said = [t.rsplit(' ', 1) for t in node.said if ' True ' in t or ' False ' in t]
    assert [n for _, n in said] == ['1', '2', '3']
    # the same step of time and the same budget as in the browser
    from coco_lab import exp_user
    assert {rest for rest, _ in said} == {f"0.1 {exp_user.BUDGETS['controller']} True []"}, said
    names = node._call.__globals__
    assert names['BUDGETS'] == exp_user.BUDGETS


@pytest.mark.parametrize('kind', ['planner', 'controller', 'localiser'])
def test_a_file_finds_the_settings_that_the_page_gives_it(node_of, monkeypatch, kind):
    """``ctx.config['cost_weight']`` works in Test your own method, so it works here."""
    source = {'planner': 'def plan(costmap, start, goal, ctx):\n'
                         '    print(sorted(ctx.config.items()))\n'
                         '    ctx.config.clear()\n'
                         '    return [start, goal]\n',
              'controller': 'from coco_lab.api import Twist\n'
                            'def control(state, scan, path, ctx):\n'
                            '    print(sorted(ctx.config.items()))\n'
                            '    ctx.config.clear()\n'
                            '    return Twist.of(0.0, 0.0)\n',
              'localiser': 'def localise(odom, scan, map, ctx):\n'
                           '    print(sorted(ctx.config.items()))\n'
                           '    ctx.config["mine"] = 1\n'
                           '    return ctx.initial_pose\n'}[kind]
    # what the browser hands over: one run of the same file there
    from coco_lab import exp_user, experiments
    family = {'planner': 'planning', 'controller': 'control', 'localiser': 'localisation'}[kind]
    spec = {'schema': 'coco.experiment.v1', 'family': family, 'world': 'coco_arena_v1',
            'algorithms': [{'name': 'user', 'code_sha256': exp_user.register(source)}],
            'scenarios': {'kind': 'inline', 'scenarios': [
                {'id': 'one', 'start': [2.0, 0.0, 0.0], 'goal': [4.0, 0.0], 'seed': 1}]},
            'limits': {'max_ticks': 10}}
    page = experiments.run_one(experiments.plan(spec)['runs'][0])['report']['console']
    page = page.splitlines()[0]
    assert page.startswith('[') and (kind == 'localiser' or 'robot_radius' in page)
    node = node_of(source)
    node.start = (1.0, 2.0, 0.0)
    for _ in range(2):          # a second call gets them again
        node._call(*[None] * {'planner': 3, 'controller': 3, 'localiser': 3}[kind])
    said = [t for t in node.said if t.startswith('[')]
    assert said == [page, page]


# A blocked start or goal. Until v8.0.1 the node moved it to the nearest free square however far
# that was, through walls and without a word: one goal in the Depot by 7.4 m, reported as reached
# (docs/v8.0.1/data/ros2_packages.txt).
ROOM = ['.' * 60 for _ in range(20)]


def room(*blocks):
    """Return 5 cm squares, 3 m by 1 m, with blocks ``(kind, x0, x1, y0, y1)`` of squares."""
    rows = [list(row) for row in ROOM]
    for kind, x0, x1, y0, y1 in blocks:
        for y in range(y0, y1):
            rows[y][x0:x1] = kind * (x1 - x0)
    return costmap([''.join(row) for row in rows], 0.05)


def asked(node, start, goal):
    handle = Goal(Msg(use_start=True, start=Msg(pose=pose(*start)), goal=Msg(pose=pose(*goal))))
    res = node._plan(handle)
    at = [(p.pose.position.x, p.pose.position.y) for p in res.path.poses]
    return handle.ended, res, at


def test_an_end_beside_a_wall_moves_a_little_and_the_node_says_so(node_of):
    node = node_of(STRAIGHT.format('pass'))
    node.costmap = room(('o', 50, 56, 0, 20), ('#', 56, 60, 0, 20))
    ended, _, at = asked(node, (0.525, 0.525), (2.625, 0.525))   # 4 squares into the band
    assert ended == 'succeeded', node.said
    assert at[-1] == pytest.approx((2.475, 0.525))
    assert any('goal' in t and '0.15 m' in t for t in node.said), node.said


@pytest.mark.parametrize('blocks,start,goal,code', [
    # deep in a part that the map does not know
    ([('?', 30, 60, 0, 20)], (0.525, 0.525), (2.525, 0.525), 4),
    ([('?', 0, 30, 0, 20)], (0.525, 0.525), (2.525, 0.525), 3),
    # inside a thing itself
    ([('#', 40, 60, 0, 20)], (0.525, 0.525), (2.025, 0.525), 4),
    # in a gap that is too narrow: the only free square nearby is behind the wall
    ([('o', 44, 60, 0, 20), ('#', 44, 45, 0, 20)], (0.525, 0.525), (2.375, 0.525), 4)])
def test_an_end_that_nothing_free_is_near_is_refused(node_of, blocks, start, goal, code):
    node = node_of(STRAIGHT.format('pass'))
    node.costmap = room(*blocks)
    ended, res, at = asked(node, start, goal)
    assert (ended, at) == ('aborted', [])
    assert res.error_code == code
    assert ('goal' if code == 4 else 'start') in node.said[-1], node.said


def test_free_ends_stay_where_they_are_and_nothing_is_said(node_of):
    node = node_of(STRAIGHT.format('pass'))
    node.costmap = room()
    said = len(node.said)
    ended, _, at = asked(node, (0.525, 0.525), (2.525, 0.525))
    assert ended == 'succeeded' and len(node.said) == said
    assert at[0] == pytest.approx((0.525, 0.525)) and at[-1] == pytest.approx((2.525, 0.525))
