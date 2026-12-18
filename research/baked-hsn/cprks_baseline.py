"""Matched-8-bit PCG-offset Weyl (CPRKS / Hash + R_d) development baseline.

Usage: python cprks_baseline.py HSN_CHECKOUT
"""
import hashlib
import importlib.util
import json
import pathlib
import sys
import subprocess

import numpy as np
from scipy.ndimage import gaussian_filter

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'src/noise/rd.js': '0cbc20c29bf89c3be01e3ff64285fc59448cde1cd6f6b43e338f778059647e6b',
    'src/noise/hashes.js': '01964eb48ce750c4ede03a69c2edb332028ded7909fe0de4a6cf984b20ad55fd',
    'src/noise/steps.js': '5b74d969f427f975bc59e3be4adf30b19689abd2a4babb8fd5610160f4ed9d29',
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


def raw_samples(dims, seed, x, y, frames):
    # Matches src/noise/rd.js hashRd(), including its independently seeded offset.
    xu, yu, nu = noises._u(x), noises._u(y), noises._u(frames)
    result = []
    for dimension, step in enumerate(noises._steps(dims)):
        salt = np.uint32(dimension + 7001 + 97 * seed)
        phase = noises.pcg(xu ^ noises.pcg(yu ^ noises.pcg(salt)))
        bits = phase + nu * np.uint32(step)
        result.append((bits >> np.uint32(8)).astype(np.float32) / np.float32(16777216))
    return np.stack(np.broadcast_arrays(*result))


def samples(dims, seed, x, y, frames):
    value = raw_samples(dims, seed, x, y, frames)
    return (np.floor(value * 256) + .5) / 256


# Check the separate pinned JavaScript reference at development seeds/coordinates.
vector_path = pathlib.Path(__file__).with_name('cprks_reference_vectors.mjs')
vectors = json.loads(subprocess.run(['node', str(vector_path), str(root)], check=True, capture_output=True, text=True, encoding='utf-8').stdout)
for v in vectors:
    actual = raw_samples(v['dimensions'], v['seed'], np.array([v['x']]), np.array([v['y']]), v['frame'])[v['dimension'], 0]
    if float(actual) != v['value']:
        raise AssertionError(f'CPRKS JS vector mismatch: {v}')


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
    'protocol': 'Pinned hashRd: PCG per-pixel phase salted by dimension + 7001 + 97*CPRKS seed; u32 Weyl golden for 1D, R2 for 2D; CPRKS seeds 1-4 are not HSN root seeds. 24-bit raw output quantized to 8-bit bin centers; original one/two-value integrands and continuous truth, starts 0,8,16,24. Prefix 64x64 no filter; reset 128x128 normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic.',
    'js_reference_vector_count': len(vectors), 'prefixes': prefixes, 'reset_ages': ages, 'results': results,
}, indent=2, allow_nan=False))
