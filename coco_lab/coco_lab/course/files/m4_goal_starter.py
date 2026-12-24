"""
Has COCO arrived? goal_reached() is yours to write.

pose and goal are [x, y, heading], in metres and radians.
"""
import math


def angle_diff(a, b):
    """a - b, wrapped into [-pi, pi]."""
    return math.atan2(math.sin(a - b), math.cos(a - b))


def goal_reached(pose, goal, xy_tolerance, yaw_tolerance):
    """True when pose is close enough to goal, and faces the same way."""
    # TODO: how far apart are they, and how differently do they face? (use angle_diff)
    return False
