"""Matched-8-bit animated IGN development baseline.

Usage: python ign_baseline.py HSN_CHECKOUT
"""
import hashlib
import importlib.util
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'results/temporal/AB.json': 'd2f5611bbdcaa41dc58179f31004e2d7923e3eb24da817b672b45bcef1eb64d5',
}
for path, expected in files.items():
    raw = (root / path).read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {path}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import noises  # noqa: E402
import integrands  # noqa: E402

ages = (1, 2, 4, 8)
starts = (0, 8, 16, 24)
prefixes = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)


def samples(dims, quantized, x, y, frames):
    value = noises.ign_anim(x, y, frames, dims)
    return (np.floor(value * 256) + .5) / 256 if quantized else value


def prefix_metrics(dims, quantized=True):
    y, x = np.mgrid[:64, :64]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(dims, quantized, x[None], y[None], t).reshape(dims, 1024, -1)
    per = {}
    for name, _, f, truth in integrands.INTS[dims]:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    return {'mse_by_integrand': per,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


def reset_metrics(dims, start):
    y, x = np.mgrid[:128, :128]
    u = samples(dims, True, x[None], y[None], np.arange(start, start + 8)[:, None, None])
    per = {}
    for name, _, f, truth in integrands.INTS[dims]:
        v = f(u)
        acc = np.zeros((128, 128), dtype=np.float64)
        weight = 0.0
        mse = []
        for age in range(1, 9):
            acc = .9 * acc + .1 * v[age - 1]
            weight = .9 * weight + .1
            if age in ages:
                err = gaussian_filter(acc / weight - truth, 1, mode='wrap', truncate=4)
                mse.append(float(np.mean(err ** 2)))
        per[name] = mse
    return {'mse_by_integrand': per,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


results = {}
reference = json.loads((root / 'results/temporal/AB.json').read_text(encoding='utf-8'))
max_difference = 0.0
for dims in (1, 2):
    historical = prefix_metrics(dims, False)
    for name, values in historical['mse_by_integrand'].items():
        difference = abs(np.sqrt(values[8]) - reference[str(dims)]['ign']['per256'][name])
        max_difference = max(max_difference, difference)
        if difference > 1e-12:
            raise AssertionError(f'Historical IGN mismatch: {dims} {name}')
    results[str(dims)] = {
        'prefix': prefix_metrics(dims),
        'reset': [{'start': start, **reset_metrics(dims, start)} for start in starts],
    }

print(json.dumps({
    'input_sha256': files,
    'historical_per256_max_absolute_difference': max_difference,
    'protocol': 'Reference animated IGN on pixel centers with shift frame*5.588238; D2 uses fixed offset (5.588238, 3.14159) for second value and is correlated; quantized outputs to 8-bit bin centers. One deterministic sampler, starts 0,8,16,24. Prefix 64x64 no filter; reset 128x128 normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic.',
    'prefixes': prefixes, 'reset_ages': ages, 'results': results,
}, indent=2, allow_nan=False))
