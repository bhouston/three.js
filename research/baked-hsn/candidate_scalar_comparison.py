"""Compare candidate scalar threshold reset error to fixed FAST development atlas.

Usage: python candidate_scalar_comparison.py CANDIDATE_FLATFIELD.json
"""
import json
import math
import pathlib
import sys

from candidate_flatfield import HERE, SEEDS, STARTS, AGES, INTEGRANDS_SHA, normalized_hash

REFERENCE_SHA = '93b2c037e6e08128f33dfcc34af165e806963d299659aa08251382bfc829f9fe'
PROTOCOL = 'Development roots 1–4; 64² unfiltered prefixes 1 through 1024; reset starts 0/8/16/24, 128², 8-bit bin centers, historical 1D/2D integrands, normalized EMA alpha .1 and periodic Gaussian sigma 1 truncate 4; ages 1/2/4/8. Candidate module is responsible for recording and validating its own extra sources and data.'
THRESHOLDS = ('u<0.1000', 'u<0.2500', 'u<0.3183', 'u<0.5000', 'u<0.7071', 'u<0.7500', 'u<0.9000')
SCALAR_NAMES = ('u', 'u^2', '0.5+0.5cos(2 pi u)', *THRESHOLDS)


def threshold_rmse(row, index):
    per = row['mse_by_integrand']
    if set(per) != set(SCALAR_NAMES) or any(len(values) != len(AGES) for values in per.values()):
        raise ValueError('Scalar integrands or ages differ')
    values = [v for row_values in per.values() for v in row_values]
    if any(not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0 for v in values):
        raise ValueError('Invalid MSE')
    pooled = row['pooled_rmse']
    if len(pooled) != len(AGES) or any(not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0 for v in pooled):
        raise ValueError('Invalid pooled RMSE')
    for i in range(len(AGES)):
        if not math.isclose(pooled[i], math.sqrt(sum(per[name][i] for name in SCALAR_NAMES) / len(SCALAR_NAMES)), rel_tol=1e-12, abs_tol=1e-15):
            raise ValueError('Pooled RMSE differs from integrand MSEs')
    return math.sqrt(sum(per[name][index] for name in THRESHOLDS) / len(THRESHOLDS))


def compare(candidate, reference):
    if candidate.get('protocol') != PROTOCOL or candidate.get('integrands_normalized_sha256') != INTEGRANDS_SHA:
        raise ValueError('Candidate protocol or integrands hash differs')
    plugin_hash = candidate.get('plugin_normalized_sha256')
    if not isinstance(plugin_hash, str) or len(plugin_hash) != 64 or any(c not in '0123456789abcdef' for c in plugin_hash):
        raise ValueError('Candidate plugin provenance is missing')
    expected_all = {(d, s, st) for d in (1, 2) for s in SEEDS for st in STARTS}
    all_rows = {}
    for row in candidate['results']:
        key = (row['dimensions'], row['root_seed'], row['start'])
        if key in all_rows:
            raise ValueError('Duplicate candidate condition')
        all_rows[key] = row
    if set(all_rows) != expected_all:
        raise ValueError('Candidate conditions incomplete or outside development split')
    fast = {}
    for row in reference['reset_results']:
        if row['sampler'] != 'fast':
            continue
        start = row['start']
        if start in fast or row['root_seed'] is not None:
            raise ValueError('Duplicate or incorrectly seeded FAST reference')
        fast[start] = row
    if set(fast) != set(STARTS) or reference['reset_ages'] != list(AGES):
        raise ValueError('FAST conditions incomplete')
    conditions, root_summaries = [], []
    for age_index, age in enumerate(AGES):
        for seed in SEEDS:
            a_values, b_values = [], []
            for start in STARTS:
                a = threshold_rmse(all_rows[(1, seed, start)], age_index)
                b = threshold_rmse(fast[start], age_index)
                if b <= 0:
                    raise ValueError('Zero FAST reference cannot form relative error')
                conditions.append({'root_seed': seed, 'start': start, 'frames': age,
                                   'candidate_threshold_rmse': a, 'fast_threshold_rmse': b,
                                   'relative_difference': (a - b) / b})
                a_values.append(a)
                b_values.append(b)
            avg_a, avg_b = sum(a_values) / len(a_values), sum(b_values) / len(b_values)
            root_summaries.append({'root_seed': seed, 'frames': age,
                                   'candidate_mean_over_starts': avg_a, 'fast_mean_over_starts': avg_b,
                                   'relative_difference_of_means': (avg_a - avg_b) / avg_b})
    return {'scope': 'Development scalar seven-threshold reset error vs one fixed FAST atlas. Overlapping windows are correlated; candidate roots are not independent FAST realizations. No confidence interval or parity claim.',
            'plugin_normalized_sha256': plugin_hash, 'threshold_integrands': THRESHOLDS,
            'conditions': conditions, 'root_summaries': root_summaries}


def main(candidate_path):
    path = pathlib.Path(candidate_path).resolve()
    baseline = HERE / 'one-value-quantized.json'
    if normalized_hash(baseline) != REFERENCE_SHA:
        raise ValueError('FAST scalar baseline differs from pinned reference')
    candidate = json.loads(path.read_text(encoding='utf-8-sig'))
    reference = json.loads(baseline.read_text(encoding='utf-8-sig'))
    result = compare(candidate, reference)
    result['candidate_json_normalized_sha256'] = normalized_hash(path)
    result['reference_json_normalized_sha256'] = REFERENCE_SHA
    return result


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1]), indent=2, allow_nan=False))
