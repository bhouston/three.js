"""Development flat-field candidate plug-in evaluator.

Usage: python candidate_flatfield.py HSN_CHECKOUT PLUGIN.py [--check-hsn]
"""
import hashlib
import importlib.util
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

HERE = pathlib.Path(__file__).resolve().parent
INTEGRANDS_SHA = 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348'
AGES = (1, 2, 4, 8)
STARTS = (0, 8, 16, 24)
SEEDS = (1, 2, 3, 4)
PREFIXES = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)


def normalized_hash(path):
    return hashlib.sha256(path.read_bytes().replace(b'\r\n', b'\n')).hexdigest()


def load_module(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    if spec is None or spec.loader is None:
        raise ValueError(f'Cannot load Python module: {path}')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def quantized_samples(sampler, dimensions, seed, x, y, frames):
    if dimensions not in (1, 2) or seed not in SEEDS:
        raise ValueError('Only dimensions 1–2 and development root seeds 1–4 are allowed')
    shape = (dimensions, *np.broadcast_shapes(np.shape(x), np.shape(y), np.shape(frames)))
    values = np.asarray(sampler(dimensions, seed, x, y, frames))
    if values.shape != shape:
        raise ValueError(f'Candidate shape {values.shape}, expected {shape}')
    if values.dtype.kind != 'f' or not np.isfinite(values).all() or (values < 0).any() or (values >= 1).any():
        raise ValueError('Candidate must return finite floating-point samples in [0, 1)')
    return (np.floor(values * 256) + .5) / 256


def reset_metrics(sampler, probes, dimensions, seed, start):
    if start not in STARTS:
        raise ValueError('Unexpected development start')
    y, x = np.mgrid[:128, :128]
    u = quantized_samples(sampler, dimensions, seed, x[None], y[None], np.arange(start, start + 8)[:, None, None])
    per = {}
    for name, _, f, truth in probes:
        v = f(u)
        accumulator = np.zeros((128, 128), dtype=np.float64)
        weight = 0.0
        mse = []
        for age in range(1, 9):
            accumulator = .9 * accumulator + .1 * v[age - 1]
            weight = .9 * weight + .1
            if age in AGES:
                error = gaussian_filter(accumulator / weight - truth, 1, mode='wrap', truncate=4)
                mse.append(float(np.mean(error ** 2)))
        per[name] = mse
    return {'mse_by_integrand': per, 'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


def prefix_metrics(sampler, probes, dimensions, seed):
    y, x = np.mgrid[:64, :64]
    frames = np.arange(1024, dtype=np.int64)[:, None, None]
    u = quantized_samples(sampler, dimensions, seed, x[None], y[None], frames).reshape(dimensions, 1024, -1)
    per = {}
    for name, _, f, truth in probes:
        v = f(u)
        running = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((running[n - 1] - truth) ** 2)) for n in PREFIXES]
    return {'mse_by_integrand': per, 'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


def evaluate(root, plugin, check_hsn=False):
    root, plugin = pathlib.Path(root).resolve(), pathlib.Path(plugin).resolve()
    integrands_path = root / 'analysis/temporal/integrands.py'
    if normalized_hash(integrands_path) != INTEGRANDS_SHA:
        raise ValueError('Integrands source differs from pinned version')
    integrands = load_module(integrands_path, 'candidate_dev_integrands')
    module = load_module(plugin, 'candidate_dev_plugin')
    sampler = module.make_sampler(root)
    if not callable(sampler):
        raise ValueError('make_sampler must return a callable')
    results = []
    prefixes = []
    for dimensions in (1, 2):
        for seed in SEEDS:
            prefixes.append({'dimensions': dimensions, 'root_seed': seed,
                             **prefix_metrics(sampler, integrands.INTS[dimensions], dimensions, seed)})
            for start in STARTS:
                results.append({'dimensions': dimensions, 'root_seed': seed, 'start': start,
                                **reset_metrics(sampler, integrands.INTS[dimensions], dimensions, seed, start)})
    if check_hsn:
        for dimensions, name in ((1, 'one-value-quantized.json'), (2, 'two-value-quantized.json')):
            reference = json.loads((HERE / name).read_text(encoding='utf-8-sig'))
            for row in (r for r in prefixes if r['dimensions'] == dimensions):
                matching = [r for r in reference['prefix_results'] if r['sampler'] == 'hsn' and r['root_seed'] == row['root_seed']]
                if len(matching) != 1 or any(row[key] != matching[0][key] for key in ('mse_by_integrand', 'pooled_rmse')):
                    raise ValueError(f'HSN prefix reference mismatch: dimensions={dimensions}, root={row["root_seed"]}')
            for row in (r for r in results if r['dimensions'] == dimensions):
                matching = [r for r in reference['reset_results'] if r['sampler'] == 'hsn' and r['root_seed'] == row['root_seed'] and r['start'] == row['start']]
                if len(matching) != 1 or any(row[key] != matching[0][key] for key in ('mse_by_integrand', 'pooled_rmse')):
                    raise ValueError(f'HSN reference mismatch: dimensions={dimensions}, root={row["root_seed"]}, start={row["start"]}')
    return {'plugin_path': plugin.name, 'plugin_normalized_sha256': normalized_hash(plugin),
            'integrands_normalized_sha256': INTEGRANDS_SHA, 'hsn_reference_checked': check_hsn,
            'protocol': 'Development roots 1–4; 64² unfiltered prefixes 1 through 1024; reset starts 0/8/16/24, 128², 8-bit bin centers, historical 1D/2D integrands, normalized EMA alpha .1 and periodic Gaussian sigma 1 truncate 4; ages 1/2/4/8. Candidate module is responsible for recording and validating its own extra sources and data.',
            'prefix_lengths': PREFIXES, 'prefix_results': prefixes, 'results': results}


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4) or (len(sys.argv) == 4 and sys.argv[3] != '--check-hsn'):
        raise SystemExit(__doc__)
    print(json.dumps(evaluate(sys.argv[1], sys.argv[2], len(sys.argv) == 4), indent=2, allow_nan=False))
