"""
What a square near a wall costs, in Nav2.

The wall first, then "too close for COCO", then "far enough", and what is left lies in
between. int() cuts off what comes after the point, as Nav2's single byte does.
"""
import math


def inflation_cost(distance, robot_radius, inflation_radius, cost_scaling_factor):
    """What a square costs that is ``distance`` metres from the nearest wall."""
    if distance == 0:
        return 254
    if distance > inflation_radius:
        return 0
    if distance <= robot_radius:
        return 253
    return int(252 * math.exp(-cost_scaling_factor * (distance - robot_radius)))
