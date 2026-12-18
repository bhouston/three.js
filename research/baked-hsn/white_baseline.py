"""Matched-8-bit PCG white development baseline.

Usage: python white_baseline.py HSN_CHECKOUT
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


def samples(dims, seed, x, y, frames):
    value = noises.white(x, y, frames, dims, salt=seed)
    return (np.floor(value * 256) + .5) / 256


def prefix_metrics(dims, seed):
    y, x = np.mgrid[:64, :64]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(dims, seed, x[None], y[None], t).reshape(dims, 1024, -1)
    per = {}
    for name, _, f, truth in integrands.INTS[dims]:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    return {'mse_by_integrand': per,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


def reset_metrics(dims, seed, start):
    y, x = np.mgrid[:128, :128]
    u = samples(dims, seed, x[None], y[None], np.arange(start, start + 8)[:, None, None])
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
for dims in (1, 2):
    results[str(dims)] = [
        {'seed': seed, 'prefix': prefix_metrics(dims, seed),
         'reset': [{'start': start, **reset_metrics(dims, seed, start)} for start in starts]}
        for seed in range(1, 5)
    ]

print(json.dumps({
    'input_sha256': files,
    'protocol': 'PCG white reference scalar/vector hashes, development salt seeds 1–4, quantized to 8-bit bin centers; original one/two-value integrands, starts 0,8,16,24. Prefix 64x64 no filter; reset 128x128 normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic.',
    'prefixes': prefixes, 'reset_ages': ages, 'results': results,
}, indent=2, allow_nan=False))
