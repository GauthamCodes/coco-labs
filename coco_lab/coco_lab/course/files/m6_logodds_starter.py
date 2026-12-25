"""
Is this square a wall? update() is yours to write.

l says how sure COCO is: 0 is no idea, more is a wall, less is free floor. These are the
numbers that COCO's own map uses.
"""
L_OCC = 0.85
L_FREE = -0.4
L_MIN = -4.0
L_MAX = 4.0


def update(l, hits):
    """How sure COCO is after these beams (True: it ended here, False: it went through)."""
    # TODO: go through hits, and keep l between L_MIN and L_MAX after every single one
    return l
