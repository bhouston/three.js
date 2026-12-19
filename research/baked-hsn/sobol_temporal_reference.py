"""Independent scrambled Sobol per-pixel temporal reference, development only.

Usage: python sobol_temporal_reference.py HSN_CHECKOUT
"""
import hashlib
import importlib.util
import json
import pathlib
import sys

import numpy as np
import scipy

ROOT = pathlib.Path(sys.argv[1]).resolve()
SOURCES = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'results/temporal/AB.json': 'd2f5611bbdcaa41dc58179f31004e2d7923e3eb24da817b672b45bcef1eb64d5',
}
for filename, expected in SOURCES.items():
    data = (ROOT / filename).read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')


def load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


noises = load('sobol_reference_noises', ROOT / 'analysis/temporal/noises.py')
integrands = load('sobol_reference_integrands', ROOT / 'analysis/temporal/integrands.py')
archived = json.loads((ROOT / 'results/temporal/AB.json').read_text(encoding='utf-8'))
lengths = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)
results = {}
max_diff = 0
for dimensions in (1, 2):
    samples = noises.sobol_bound(dimensions, 1024, 1024, seed=1234)
    variants = {'historical_float32': samples, 'matched_8bit': (np.floor(samples * 256) + .5) / 256}
    results[str(dimensions)] = {}
    for variant, u in variants.items():
        per_mse = {}
        for name, group, fn, truth in integrands.INTS[dimensions]:
            values = fn(u)
            running = np.cumsum(values, axis=0) / np.arange(1, 1025)[:, None]
            per_mse[name] = [float(np.mean((running[n - 1] - truth) ** 2)) for n in lengths]
        results[str(dimensions)][variant] = {
            'mse_by_integrand': per_mse,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per_mse.values())), axis=0)).tolist(),
        }
        if variant == 'historical_float32':
            for name, values in per_mse.items():
                for frame, key in [(64, 'per64'), (256, 'per256')]:
                    old = archived[str(dimensions)]['sobol'][key][name]
                    max_diff = max(max_diff, abs(np.sqrt(values[lengths.index(frame)]) - old))
print(json.dumps({'source_sha256': SOURCES, 'scipy': scipy.__version__, 'numpy': np.__version__,
                  'protocol': 'Original pinned noises.sobol_bound: scipy qmc.Sobol LMS+digital shift, scramble seeds 1234+i for 1024 pixels, 1024 frames, 1/2 dimensions, float32; historical output and equal 8-bit bin centers. Unfiltered prefixes and historical integrands; no spatial coordinates or scene. The Sobol randomization seed labels are not HSN root seeds.',
                  'historical_archive_max_absolute_difference_at_64_256': max_diff,
                  'prefixes': lengths, 'results': results}, indent=2, allow_nan=False))
