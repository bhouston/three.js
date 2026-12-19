"""Compare a candidate threshold-grid evaluation with the fixed development FAST atlas.

Usage: python candidate_grid_comparison.py CANDIDATE_GRID.json
"""
import json
import math
import pathlib
import sys

from candidate_flatfield import HERE, SEEDS, STARTS, AGES, normalized_hash
from candidate_filter_grid import FILTERS, THRESHOLDS

REFERENCE_SHA = '15b9f5c2e587a2dbdf26f35ceb3c3b7a2cdbaabd1797cf36184396b5aa0e72f3'
EXPECTED_PROTOCOL = 'Development roots 1–4, starts 0/8/16/24; 128²; paired thresholds .2/.4/.6/.8; 8-bit bin centers, alpha .1 normalized EMA ages 1/2/4/8; periodic Gaussian sigma 1 or 2 truncate 4, or 3x3 binomial; truth a*b. Candidate transitive dependencies require separate provenance.'


def validate_row(row):
    mse = row['mse_by_threshold']
    pooled = row['pooled_rmse']
    if len(mse) != len(THRESHOLDS) or any(not isinstance(v, (int, float)) or not math.isfinite(v) or v < 0 for v in mse):
        raise ValueError('Invalid threshold MSE')
    if not isinstance(pooled, (int, float)) or not math.isfinite(pooled) or pooled < 0 or not math.isclose(pooled, math.sqrt(sum(mse) / len(mse)), rel_tol=1e-12, abs_tol=1e-15):
        raise ValueError('Invalid pooled RMSE')


def compare(candidate, reference):
    if candidate.get('protocol') != EXPECTED_PROTOCOL or candidate.get('thresholds') != [list(v) for v in THRESHOLDS]:
        raise ValueError('Candidate protocol or threshold grid differs')
    if reference['thresholds'] != [list(v) for v in THRESHOLDS]:
        raise ValueError('Reference threshold grid differs')
    plugin_hash = candidate.get('plugin_normalized_sha256')
    if not isinstance(plugin_hash, str) or len(plugin_hash) != 64 or any(c not in '0123456789abcdef' for c in plugin_hash):
        raise ValueError('Candidate plugin provenance is missing')
    if candidate.get('reference_json_normalized_sha256') != REFERENCE_SHA:
        raise ValueError('Candidate reference hash differs')
    data = {}
    for row in candidate['results']:
        key = (row['root_seed'], row['start'], row['frames'], row['filter'])
        if key in data:
            raise ValueError('Duplicate candidate condition')
        validate_row(row)
        data[key] = row
    expected = {(seed, start, age, fl) for seed in SEEDS for start in STARTS for age in AGES for fl in FILTERS}
    if set(data) != expected:
        raise ValueError('Candidate conditions incomplete or outside development split')
    fast = {}
    for row in reference['results']:
        if row['sampler'] != 'fast':
            continue
        key = (row['start'], row['frames'], row['filter'])
        if key in fast or row['root_seed'] is not None:
            raise ValueError('Duplicate or incorrectly seeded FAST reference')
        validate_row(row)
        if row['pooled_rmse'] <= 0:
            raise ValueError('Zero FAST reference cannot form relative error')
        fast[key] = row
    if set(fast) != {(start, age, fl) for start in STARTS for age in AGES for fl in FILTERS}:
        raise ValueError('FAST conditions incomplete')
    rows, summary = [], []
    for age in AGES:
        for fl in FILTERS:
            for seed in SEEDS:
                candidate_rmse, fast_rmse = [], []
                for start in STARTS:
                    actual = data[(seed, start, age, fl)]['pooled_rmse']
                    baseline = fast[(start, age, fl)]['pooled_rmse']
                    candidate_rmse.append(actual)
                    fast_rmse.append(baseline)
                    rows.append({'root_seed': seed, 'start': start, 'frames': age, 'filter': fl,
                                 'candidate_rmse': actual, 'fast_rmse': baseline,
                                 'relative_difference': (actual - baseline) / baseline})
                a = sum(candidate_rmse) / len(candidate_rmse)
                b = sum(fast_rmse) / len(fast_rmse)
                summary.append({'root_seed': seed, 'frames': age, 'filter': fl,
                                'candidate_mean_over_starts': a, 'fast_mean_over_starts': b,
                                'relative_difference_of_means': (a - b) / b})
    return {'scope': 'Development two-value threshold grid; conditionally compared to one fixed FAST atlas. Repeated windows overlap; roots are candidate realizations, not independently generated FAST atlases. No confidence interval or parity claim.',
            'plugin_normalized_sha256': candidate['plugin_normalized_sha256'],
            'candidate_reference_checked': candidate.get('hsn_reference_checked', False),
            'thresholds': candidate['thresholds'], 'conditions': rows, 'root_summaries': summary}


def main(candidate_path):
    path = pathlib.Path(candidate_path).resolve()
    reference_path = HERE / 'two-value-filter-grid.json'
    if normalized_hash(reference_path) != REFERENCE_SHA:
        raise ValueError('FAST baseline output differs from pinned development reference')
    candidate = json.loads(path.read_text(encoding='utf-8-sig'))
    reference = json.loads(reference_path.read_text(encoding='utf-8-sig'))
    output = compare(candidate, reference)
    output['candidate_json_normalized_sha256'] = normalized_hash(path)
    output['reference_json_normalized_sha256'] = REFERENCE_SHA
    return output


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1]), indent=2, allow_nan=False))
