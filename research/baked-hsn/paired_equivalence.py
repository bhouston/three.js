"""Paired relative-equivalence calculation for prespecified independent units.

This tool does not select experiments, infer independence, or establish parity.
"""
import math
from scipy.stats import t


def paired_equivalence(candidate, baseline, *, minimum_baseline, margin=0.02, alpha=0.025):
    """Use a paired t interval on (candidate - baseline)/baseline per independent unit.

    The 100*(1-2*alpha)% two-sided CI is equivalent to two one-sided tests
    at level alpha. The interval must fit strictly inside +/- margin.
    """
    candidate, baseline = list(candidate), list(baseline)
    if len(candidate) != len(baseline) or len(candidate) < 3:
        raise ValueError('At least three paired independent units required')
    if not all(math.isfinite(x) for x in (minimum_baseline, margin, alpha)) or minimum_baseline <= 0 or not 0 < margin < 1 or not 0 < alpha < .5:
        raise ValueError('Invalid margin or alpha')
    if any(not math.isfinite(x) for x in candidate + baseline) or any(x < minimum_baseline for x in baseline):
        raise ValueError('Finite values and positive baselines required')
    differences = [(a - b) / b for a, b in zip(candidate, baseline)]
    if not all(math.isfinite(x) for x in differences):
        raise ValueError('Nonfinite relative differences')
    n = len(differences)
    try:
        mean = math.fsum(differences) / n
        variance = math.fsum((x - mean) ** 2 for x in differences) / (n - 1)
        critical = float(t.isf(alpha, n - 1))
        half = critical * math.sqrt(variance / n)
        lower, upper = mean - half, mean + half
    except OverflowError as exc:
        raise ValueError('Interval calculation overflowed') from exc
    if variance <= 0 or not all(math.isfinite(x) for x in (mean, variance, critical, half, lower, upper)):
        raise ValueError('Degenerate or nonfinite interval')
    return {'n': n, 'mean_relative_difference': mean, 'interval': [lower, upper],
            'interval_level': 1 - 2 * alpha, 'margin': margin, 'minimum_baseline': minimum_baseline,
            'equivalent': lower > -margin and upper < margin}
