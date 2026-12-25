"""
Copy the good guesses, with a single random number.

Lay the weights end to end, and walk along them in n steps of the same length. Each step
copies the guess it lands on.
"""


def resample(particles, weights, rng):
    """As many copies as there were guesses, each about as often as its weight says."""
    n = len(particles)
    step = 1.0 / n
    target = rng.random() * step      # one random point in [0, 1/N)
    c = weights[0]
    i = 0
    out = []
    for _ in range(n):
        while target > c and i < n - 1:
            i += 1
            c += weights[i]
        out.append(particles[i])
        target += step
    return out
