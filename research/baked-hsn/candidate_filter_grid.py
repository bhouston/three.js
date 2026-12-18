"""Candidate two-value threshold-grid reset histories, development roots only.

Usage: python candidate_filter_grid.py HSN_CHECKOUT PLUGIN.py [--check-hsn]
"""
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import convolve, gaussian_filter

from candidate_flatfield import HERE, SEEDS, STARTS, AGES, load_module, normalized_hash, quantized_samples

SIZE = 128
THRESHOLDS = [(a, b) for a in (.2, .4, .6, .8) for b in (.2, .4, .6, .8)]
TRUTH = np.array([a * b for a, b in THRESHOLDS])[:, None, None]
KERNEL = np.outer([1, 2, 1], [1, 2, 1])[None] / 16
FILTERS = ('gaussian1', 'gaussian2', 'binomial3')


def filtered(error, name):
    if name == 'gaussian1':
        return gaussian_filter(error, (0, 1, 1), mode='wrap', truncate=4)
    if name == 'gaussian2':
        return gaussian_filter(error, (0, 2, 2), mode='wrap', truncate=4)
    if name == 'binomial3':
        return convolve(error, KERNEL, mode='wrap')
    raise ValueError(f'Unknown filter: {name}')


def reset_grid(sampler, seed, start):
    if seed not in SEEDS or start not in STARTS:
        raise ValueError('Only development roots and starts are allowed')
    y, x = np.mgrid[:SIZE, :SIZE]
    accumulator = np.zeros((len(THRESHOLDS), SIZE, SIZE), dtype=np.float64)
    weight = 0.0
    rows = []
    for age in range(1, max(AGES) + 1):
        u = quantized_samples(sampler, 2, seed, x, y, start + age - 1)
        masks = np.stack([(u[0] < a) & (u[1] < b) for a, b in THRESHOLDS])
        accumulator = .9 * accumulator + .1 * masks
        weight = .9 * weight + .1
        if age in AGES:
            for filter_name in FILTERS:
                error = filtered(accumulator / weight - TRUTH, filter_name)
                mse = np.mean(error ** 2, axis=(1, 2))
                rows.append({'root_seed': seed, 'start': start, 'frames': age, 'filter': filter_name,
                             'mse_by_threshold': mse.tolist(), 'pooled_rmse': float(np.sqrt(np.mean(mse)))})
    return rows


def evaluate(root, plugin, check_hsn=False):
    root, plugin = pathlib.Path(root).resolve(), pathlib.Path(plugin).resolve()
    module = load_module(plugin, 'candidate_grid_plugin')
    sampler = module.make_sampler(root)
    if not callable(sampler):
        raise ValueError('make_sampler must return a callable')
    results = [row for seed in SEEDS for start in STARTS for row in reset_grid(sampler, seed, start)]
    reference_path = HERE / 'two-value-filter-grid.json'
    reference_hash = normalized_hash(reference_path)
    if check_hsn:
        if reference_hash != '15b9f5c2e587a2dbdf26f35ceb3c3b7a2cdbaabd1797cf36184396b5aa0e72f3':
            raise ValueError('Pinned HSN grid reference differs')
        reference = json.loads(reference_path.read_text(encoding='utf-8-sig'))
        if reference['thresholds'] != [list(pair) for pair in THRESHOLDS]:
            raise ValueError('Reference threshold grid changed')
        old = [r for r in reference['results'] if r['sampler'] == 'hsn']
        if len(old) != len(results):
            raise ValueError('HSN reference condition count differs')
        for row in results:
            matches = [r for r in old if all(r[k] == row[k] for k in ('root_seed', 'start', 'frames', 'filter'))]
            if len(matches) != 1 or any(matches[0][k] != row[k] for k in ('mse_by_threshold', 'pooled_rmse')):
                raise ValueError(f'HSN grid reference mismatch: {row}')
    return {'plugin_name': plugin.name, 'plugin_normalized_sha256': normalized_hash(plugin),
            'reference_json_normalized_sha256': reference_hash, 'hsn_reference_checked': check_hsn,
            'protocol': 'Development roots 1–4, starts 0/8/16/24; 128²; paired thresholds .2/.4/.6/.8; 8-bit bin centers, alpha .1 normalized EMA ages 1/2/4/8; periodic Gaussian sigma 1 or 2 truncate 4, or 3x3 binomial; truth a*b. Candidate transitive dependencies require separate provenance.',
            'thresholds': THRESHOLDS, 'results': results}


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4) or (len(sys.argv) == 4 and sys.argv[3] != '--check-hsn'):
        raise SystemExit(__doc__)
    print(json.dumps(evaluate(sys.argv[1], sys.argv[2], len(sys.argv) == 4), indent=2, allow_nan=False))
