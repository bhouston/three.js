"""Reproduce historical temporal stability at EMA alpha .1, development only.

Usage: python temporal_stability_reproduction.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy import ndimage, signal

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'analysis/temporal/run_all.py': '392b63a39580b19b4dbadd0beffe7b719da7d9bbdcfd68c05796b85726e8253e',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    'results/temporal/D.json': '8084383f0198cc005fb2554ba3d707a03dc01bf949647a612bca466df8b91d71',
}
for path, expected in files.items():
    raw = (root / path).read_bytes()
    if path.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {path}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import noises  # noqa: E402
import integrands  # noqa: E402


def rms(a):
    return np.sqrt(np.mean(np.square(a)))


y, x = np.mgrid[:144, :144]
t = np.arange(256, dtype=np.int64)[:, None, None]
reference = json.loads((root / 'results/temporal/D.json').read_text(encoding='utf-8'))
results, maxdiff = {}, {}
for name, sampler in [('hsn', noises.hsn), ('white', noises.white), ('fast', noises.fast)]:
    results[name], maxdiff[name] = {}, 0.0
    for dimensions in (1, 2, 4):
        samples = sampler(x[None], y[None], t, dimensions)
        per = {}
        for integrand, group, fn, truth in integrands.INTS[dimensions]:
            v = (fn(samples) - truth).astype(np.float32)
            e = signal.lfilter([.1], [1, -.9], v, axis=0, zi=(.9 * v[:1]))[0][128:].astype(np.float32)
            row = {}
            for fl in ('none', 'gauss1'):
                field = e if fl == 'none' else ndimage.gaussian_filter(e, (0, 1., 1.), mode='nearest', truncate=3.0)
                field = field[:, 8:-8, 8:-8]
                key = f'ema0.1/{fl}'
                row[key] = float(rms(field))
                row[key + '/flicker'] = float(rms(np.diff(field, axis=0)))
                row[key + '/fixed'] = float(rms(field.mean(0)))
            per[integrand] = row
        groups = sorted({group for _, group, _, _ in integrands.INTS[dimensions]} | {'all'})
        agg = {}
        for group in groups:
            members = [integrand for integrand, category, _, _ in integrands.INTS[dimensions] if group == 'all' or group == category]
            agg[group] = {key: float(np.sqrt(np.mean([per[integrand][key] ** 2 for integrand in members]))) for key in next(iter(per.values()))}
        result = {'agg': agg, 'per': per}
        for section, values in result.items():
            for key, cells in values.items():
                for metric, actual in cells.items():
                    expected = reference[name][str(dimensions)][section][key][metric]
                    difference = abs(actual - expected)
                    maxdiff[name] = max(maxdiff[name], difference)
                    if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
                        raise AssertionError(f'{name} {dimensions} {section} {key} {metric}: {actual} != {expected}')
        results[name][str(dimensions)] = result
print(json.dumps({'input_sha256': files,
                  'protocol': 'Historical temporal section D stability: root HSN 0, white salt 0, fixed FAST atlas; dimensions 1/2/4; 144² input with central 128² crop, frames 0-255, EMA alpha .1 initialized from frame 0, measure frames 128-255, no blur or Gaussian sigma 1 truncate 3 nearest boundary; report total/flicker/fixed per integrand and historical RMS groups. Native mixed precision: HSN/white 24-bit, FAST 8-bit. No held-out roots.',
                  'max_absolute_difference': maxdiff, 'results': results}, indent=2, allow_nan=False))
