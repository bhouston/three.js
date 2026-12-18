"""Matched-output V&C 64² + Weyl development baseline.

Usage: python vc_weyl_baseline.py HSN_CHECKOUT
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

# Generate the exact locally available MIT-licensed reference baseline, without
# consulting or mutating its unverified on-disk cache.
ranks = noises.void_and_cluster(size=64, sigma=1.5, seed=1)
if not np.array_equal(np.sort(ranks.ravel()), np.arange(4096)):
    raise ValueError('V&C output is not a permutation')
rank_sha = hashlib.sha256(ranks.astype('<u2').tobytes()).hexdigest()
if rank_sha != '41cb360e6555aed0d4936f02e5f07fd45e7c626341296cd78a5d5485ac59923c':
    raise ValueError('Generated V&C mask differs from the recorded baseline')
noises._VC = ((ranks + .5) / 4096).astype(np.float32)
ages = (1, 2, 4, 8)
starts = (0, 8, 16, 24)
prefixes = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)


def samples(dims, x, y, frames):
    value = noises.vc_golden(x, y, frames, dims) if dims == 1 else noises.vc_rd(x, y, frames, dims)
    # Equal output quantization, after analytic Weyl playback.
    return (np.floor(value * 256) + .5) / 256


def prefix_metrics(dims):
    y, x = np.mgrid[:64, :64]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(dims, x[None], y[None], t).reshape(dims, 1024, -1)
    per = {}
    for name, _, f, truth in integrands.INTS[dims]:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    return {'mse_by_integrand': per,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


def reset_metrics(dims, start):
    y, x = np.mgrid[:128, :128]
    u = samples(dims, x[None], y[None], np.arange(start, start + 8)[:, None, None])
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
    results[str(dims)] = {'prefix': prefix_metrics(dims),
                          'reset': [{'start': start, **reset_metrics(dims, start)} for start in starts]}
print(json.dumps({
    'input_sha256': files, 'rank_sha256_u16le': rank_sha,
    'protocol': 'MIT HSN reference V&C 64x64 sigma=1.5 generator seed 1. 12-bit rank centers, golden Weyl in 1D and R2 Weyl with spatial offsets in 2D; output quantized to 8-bit bin centers after playback. One deterministic mask, starts 0,8,16,24. Prefix 64x64, no spatial filter; reset 128x128 normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic.',
    'prefixes': prefixes, 'reset_ages': ages, 'results': results,
}, indent=2, allow_nan=False))
