"""Descriptive slopes and Pearson correlations, with paired bird bootstraps."""

from itertools import combinations
import numpy as np
from .data import MEASURES, SPECIES, SEED


def statistics(x, y):
    dx = x - x.mean(axis=-1, keepdims=True)
    dy = y - y.mean(axis=-1, keepdims=True)
    xy = (dx * dy).sum(axis=-1)
    xx = (dx * dx).sum(axis=-1)
    yy = (dy * dy).sum(axis=-1)
    return xy / np.sqrt(xx * yy), xy / xx


def line(frame, x_name, y_name, rng, draws):
    x, y = frame[x_name].to_numpy(), frame[y_name].to_numpy()
    r, slope = statistics(x, y)
    sample = rng.integers(0, len(x), size=(draws, len(x)))
    br, bs = statistics(x[sample], y[sample])
    return {
        "n": len(x),
        "r": r,
        "slope": slope,
        "intercept": y.mean() - slope * x.mean(),
        "x_range": [x.min(), x.max()],
        "r_ci95": np.quantile(br, [0.025, 0.975]).tolist(),
        "slope_ci95": np.quantile(bs, [0.025, 0.975]).tolist(),
    }


def analyze_pairs(birds):
    draws = 4000
    rng = np.random.default_rng(SEED)
    pairs = []
    for x, y in combinations(MEASURES, 2):
        pooled = line(birds, x, y, rng, draws)
        groups = {s: line(birds[birds.species == s], x, y, rng, draws) for s in SPECIES}
        pairs.append(
            {
                "x": x,
                "y": y,
                "pooled": pooled,
                "species": groups,
                "turns_around": all(v["slope"] * pooled["slope"] < 0 for v in groups.values()),
            }
        )
    return {
        "bootstrap_draws": draws,
        "seed": SEED,
        "interval": "95% percentile by bird",
        "pairs": pairs,
    }
