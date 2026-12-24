"""
Is this square a wall? Add up what each beam says, and keep the sum within its limits after
every one.
"""
L_OCC = 0.85
L_FREE = -0.4
L_MIN = -4.0
L_MAX = 4.0


def update(l, hits):
    """How sure COCO is after these beams (True: it ended here, False: it went through)."""
    for hit in hits:
        l += L_OCC if hit else L_FREE
        if l > L_MAX:
            l = L_MAX
        elif l < L_MIN:
            l = L_MIN
    return l
