"""
Copy the good guesses: resample() is yours to write.

Give back as many guesses as you got, each one a copy of an old one. A guess with weight w
gets about n * w copies. rng.random() is a number from 0 up to, but not including, 1.
"""


def resample(particles, weights, rng):
    """As many copies as there were guesses, each about as often as its weight says."""
    # TODO: this keeps every guess once, whatever its weight
    return list(particles)
