"""
Has COCO arrived? Close enough, and facing the right way.
"""
import math


def angle_diff(a, b):
    """a - b, wrapped into [-pi, pi]."""
    return math.atan2(math.sin(a - b), math.cos(a - b))


def goal_reached(pose, goal, xy_tolerance, yaw_tolerance):
    """True when pose is close enough to goal, and faces the same way."""
    dx, dy = pose[0] - goal[0], pose[1] - goal[1]
    if dx * dx + dy * dy > xy_tolerance * xy_tolerance:
        return False
    return abs(angle_diff(pose[2], goal[2])) <= yaw_tolerance
