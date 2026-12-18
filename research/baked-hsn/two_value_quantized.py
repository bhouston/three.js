"""Equal-8-bit development comparison for historical two-value integrands.

Usage: python two_value_quantized.py HSN_CHECKOUT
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
probes = integrands.INTS[2]


def samples(method, pair, x, y, frames):
    if method == 'hsn':
        values = np.stack([noises.hsn1(x, y, frames, seed, noises.R2_STEPS[index])
                           for index, seed in enumerate(pair)])
        return (np.floor(values * 256) + 0.5) / 256
    return noises.fast(x, y, frames, 2)


def prefix_metrics(method, pair):
    y, x = np.mgrid[:64, :64]
    x, y = x[None], y[None]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(method, pair, x, y, t).reshape(2, 1024, -1)
    per = {}
    for name, _, f, truth in probes:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    pooled = np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()
    return {'mse_by_integrand': per, 'pooled_rmse': pooled}


def reset_metrics(method, pair, start):
    y, x = np.mgrid[:128, :128]
    u = samples(method, pair, x[None], y[None], np.arange(start, start + 8)[:, None, None])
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


configurations = [('hsn', (4 * seed + 1, 4 * seed + 2), seed) for seed in range(1, 5)]
configurations += [('hsn', (1, 2), None), ('hsn', (3, 4), None), ('fast', None, None)]
prefix_results = []
reset_results = []
for method, pair, root_seed in configurations:
    prefix_results.append({'sampler': method, 'root_seed': root_seed, 'effective_seed_pair': pair, **prefix_metrics(method, pair)})
    for start in starts:
        reset_results.append({'sampler': method, 'root_seed': root_seed, 'effective_seed_pair': pair, 'start': start,
                              **reset_metrics(method, pair, start)})
print(json.dumps({
    'input_sha256': files,
    'protocol': 'Development flat fields: HSN top 8 bits decoded at bin centers, FAST native 8-bit bin centers; 14 historical 2-value integrands, continuous-domain analytic/numerical truth; root seeds 1–4 map to effective pairs (5,6), (9,10), (13,14), (17,18); supplementary pairs (1,2) and (3,4) are not root trials; fixed FAST atlas. Prefix: 64x64, no spatial filter. Reset: 128x128, normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic; starts 0,8,16,24.',
    'prefixes': prefixes, 'reset_ages': ages, 'prefix_results': prefix_results, 'reset_results': reset_results,
}, indent=2, allow_nan=False))
