"""Two-value threshold-grid reset histories under three spatial filters.

Usage: python two_value_filter_grid.py HSN_CHECKOUT
"""
import hashlib
import importlib.util
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import convolve, gaussian_filter

ROOT = pathlib.Path(sys.argv[1]).resolve()
FILES = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
}
for path, expected in FILES.items():
    data = (ROOT / path).read_bytes()
    if path.endswith('.py'):
        data = data.replace(b'\r\n', b'\n')
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Input differs: {path}')
spec = importlib.util.spec_from_file_location('pinned_hsn_noise_grid', ROOT / 'analysis/temporal/noises.py')
noise = importlib.util.module_from_spec(spec)
spec.loader.exec_module(noise)

N = 128
AGES = (1, 2, 4, 8)
STARTS = (0, 8, 16, 24)
THRESHOLDS = [(a, b) for a in (.2, .4, .6, .8) for b in (.2, .4, .6, .8)]
TRUTH = np.array([a * b for a, b in THRESHOLDS])[:, None, None]
KERNEL = np.outer([1, 2, 1], [1, 2, 1])[None] / 16
Y, X = np.mgrid[:N, :N]


def filtered(error, name):
    if name == 'gaussian1':
        return gaussian_filter(error, (0, 1, 1), mode='wrap', truncate=4)
    if name == 'gaussian2':
        return gaussian_filter(error, (0, 2, 2), mode='wrap', truncate=4)
    if name == 'binomial3':
        return convolve(error, KERNEL, mode='wrap')
    raise ValueError(name)


rows = []
for sampler in ('hsn', 'fast'):
    for seed in (range(1, 5) if sampler == 'hsn' else (None,)):
        for start in STARTS:
            accumulator = np.zeros((len(THRESHOLDS), N, N), dtype=np.float64)
            weight = 0.0
            for age in range(1, max(AGES) + 1):
                frame = start + age - 1
                if sampler == 'hsn':
                    u = noise.hsn(X, Y, frame, 2, seed=seed)
                    u = (np.floor(u * 256) + .5) / 256
                else:
                    u = noise.fast(X, Y, frame, 2)
                masks = np.stack([(u[0] < a) & (u[1] < b) for a, b in THRESHOLDS])
                accumulator = .9 * accumulator + .1 * masks
                weight = .9 * weight + .1
                if age in AGES:
                    for filter_name in ('gaussian1', 'gaussian2', 'binomial3'):
                        e = filtered(accumulator / weight - TRUTH, filter_name)
                        mse = np.mean(e ** 2, axis=(1, 2))
                        rows.append({'sampler': sampler, 'root_seed': seed, 'start': start,
                                     'frames': age, 'filter': filter_name,
                                     'mse_by_threshold': mse.tolist(),
                                     'pooled_rmse': float(np.sqrt(np.mean(mse)))})
print(json.dumps({
    'input_sha256': FILES, 'size': N, 'root_seeds': [1, 2, 3, 4], 'starts': STARTS,
    'thresholds': THRESHOLDS, 'ages': AGES, 'ema_alpha': .1,
    'quantization': '8-bit bin centers', 'boundary': 'periodic',
    'filters': {'gaussian1': 'sigma 1 truncate 4', 'gaussian2': 'sigma 2 truncate 4',
                'binomial3': 'outer([1,2,1],[1,2,1])/16'}, 'results': rows,
}, indent=2, allow_nan=False))
