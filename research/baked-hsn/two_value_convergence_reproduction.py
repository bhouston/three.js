"""Reproduce historical two-value per-pixel convergence on the development set.

Usage: python two_value_convergence_reproduction.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    'results/temporal/AB.json': 'd2f5611bbdcaa41dc58179f31004e2d7923e3eb24da817b672b45bcef1eb64d5',
}
for path, expected in files.items():
    raw = (root / path).read_bytes()
    if path.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Historical input differs: {path}')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402
import integrands  # noqa: E402

points = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024]
y, x = np.mgrid[0:64, 0:64]
x, y = x[None], y[None]
t = np.arange(1024, dtype=np.int64)[:, None, None]


def measure(samples):
    samples = samples.reshape(2, 1024, -1)
    per = {}
    for name, group, func, truth in integrands.INTS[2]:
        values = func(samples)
        running = np.cumsum(values, 0) / np.arange(1, values.shape[0] + 1)[:, None]
        per[name] = np.sqrt(np.mean(np.square(running - truth), 1))
    names = {group for _, group, _, _ in integrands.INTS[2]}
    names.add('all')
    curve = {}
    slopes = {}
    for group in sorted(names):
        members = [per[name] for name, category, _, _ in integrands.INTS[2] if group == 'all' or group == category]
        combined = np.sqrt(np.mean([v ** 2 for v in members], 0))
        curve[group] = [float(combined[n - 1]) for n in points]
        slopes[group] = float(np.polyfit(np.log(points[3:]), np.log([combined[n - 1] for n in points[3:]]), 1)[0])
    return {
        'curve': curve, 'slope': slopes,
        'per256': {name: float(v[255]) for name, v in per.items()},
        'per64': {name: float(v[63]) for name, v in per.items()},
    }


historical = {}
for name, sampler in [('hsn', noises.hsn), ('white', noises.white), ('fast', noises.fast)]:
    historical[name] = measure(sampler(x, y, t, 2))
reference = json.loads((root / 'results/temporal/AB.json').read_text(encoding='utf-8'))['2']
max_relative_differences = {}
for name, result in historical.items():
    differences = []
    for section, values in result.items():
        for key, actual in values.items():
            expected = reference[name][section][key]
            aa, ee = np.asarray(actual), np.asarray(expected)
            differences.append(float(np.max(np.abs(aa - ee) / np.maximum(np.abs(ee), 1e-300))))
            if not np.allclose(aa, ee, rtol=1e-11, atol=1e-14):
                raise AssertionError(f'{name} {section} {key}: {actual} != {expected}')
    max_relative_differences[name] = max(differences)
second_pair = np.stack([noises.hsn1(x, y, t, seed, noises.R2_STEPS[index])
                        for index, seed in enumerate((3, 4))])
paired = measure(second_pair)
print(json.dumps({
    'input_sha256': files,
    'protocol': 'Historical 2-value section AB: 64x64 pixels, 1024 starting frames, 14 integrands, per-pixel prefix RMSE then root-mean-square over integrands, no spatial filter. FAST uses one atlas; white uses historical PCG salt 0.',
    'historical': historical, 'historical_max_relative_difference': max_relative_differences,
    'hsn_development_seed_pairs': {'1,2': historical['hsn'], '3,4': paired},
}, indent=2))
