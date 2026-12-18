"""Equal-8-bit development comparison for historical one-value integrands.

Usage: python one_value_quantized.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
}
for path, expected in files.items():
    raw = (root / path).read_bytes()
    if path.endswith('.py'):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {path}')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402
import integrands  # noqa: E402

ages = (1, 2, 4, 8)
starts = (0, 8, 16, 24)
prefixes = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)
probes = integrands.INTS[1]


def samples(method, seed, x, y, frames):
    if method == 'hsn':
        values = noise_value(seed, x, y, frames)
        return (np.floor(values * 256) + 0.5) / 256
    return noises.fast(x, y, frames, 1)


def noise_value(seed, x, y, frames):
    return noises.hsn(x, y, frames, 1, seed=seed)


def prefix_metrics(method, seed):
    y, x = np.mgrid[:64, :64]
    x, y = x[None], y[None]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(method, seed, x, y, t).reshape(1, 1024, -1)
    per = {}
    for name, _, f, truth in probes:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    pooled = np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()
    return {'mse_by_integrand': per, 'pooled_rmse': pooled}


def reset_metrics(method, seed, start):
    y, x = np.mgrid[:128, :128]
    u = samples(method, seed, x[None], y[None], np.arange(start, start + 8)[:, None, None])
    out = {}
    for name, _, f, truth in probes:
        v = f(u)
        accumulator = np.zeros((128, 128), dtype=np.float64)
        weight = 0.0
        mse = []
        for age in range(1, 9):
            accumulator = .9 * accumulator + .1 * v[age - 1]
            weight = .9 * weight + .1
            if age in ages:
                error = gaussian_filter(accumulator / weight - truth, 1, mode='wrap', truncate=4)
                mse.append(float(np.mean(error ** 2)))
        out[name] = mse
    return {'mse_by_integrand': out,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(out.values())), axis=0)).tolist()}


configurations = [('hsn', seed) for seed in range(1, 5)] + [('fast', None)]
prefix_results = []
reset_results = []
for method, seed in configurations:
    prefix_results.append({'sampler': method, 'root_seed': seed, **prefix_metrics(method, seed)})
    for start in starts:
        reset_results.append({'sampler': method, 'root_seed': seed, 'start': start,
                              **reset_metrics(method, seed, start)})

print(json.dumps({
    'input_sha256': files,
    'protocol': 'Development flat fields: HSN top 8 bits decoded at bin centers, FAST native 8-bit bin centers; 10 historical 1-value integrands, continuous-domain analytic/numerical truth; root seeds 1–4 map to effective seeds 5, 9, 13 and 17; fixed FAST atlas. Prefix: 64x64, no spatial filter. Reset: 128x128, normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic; starts 0,8,16,24.',
    'prefixes': prefixes, 'reset_ages': ages, 'prefix_results': prefix_results, 'reset_results': reset_results,
}, indent=2, allow_nan=False))
