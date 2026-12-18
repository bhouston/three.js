"""Reproduce the historical two-value steady-state EMA subset of section D.

Usage: python steady_ema_two_value_reproduction.py HSN_CHECKOUT SAMPLER
"""
import hashlib
import json
import pathlib
import sys
import time

import numpy as np
from scipy import signal

if len(sys.argv) != 3 or sys.argv[2] not in ('hsn', 'white', 'fast'):
    raise SystemExit('Expected HSN_CHECKOUT and one sampler: hsn, white, fast')
root, sampler = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2]
files = {
    'analysis/temporal/run_all.py': '392b63a39580b19b4dbadd0beffe7b719da7d9bbdcfd68c05796b85726e8253e',
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    'results/temporal/D.json': '8084383f0198cc005fb2554ba3d707a03dc01bf949647a612bca466df8b91d71',
}
start = time.monotonic()
for filename, expected in files.items():
    raw = (root / filename).read_bytes()
    if filename.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import run_all as original  # noqa: E402

samples = original.samples(sampler, 2, original.W + 2 * original.PAD, original.T_EMA)
per = {}
for name, group, f, truth in original.INTS[2]:
    values = (f(samples) - truth).astype(np.float32)
    results = {}
    for alpha in original.ALPHAS:
        errors = signal.lfilter([alpha], [1, -(1 - alpha)], values, axis=0,
                                zi=((1 - alpha) * values[:1]))[0][original.T0:].astype(np.float32)
        for flt in original.FILTERS:
            results[f'ema{alpha}/{flt}'] = float(original.rms(original.spatial(errors, flt)))
    per[name] = results
agg = {}
for group, indices in original.groups(2).items():
    agg[group] = {key: float(np.sqrt(np.mean([per[original.INTS[2][i][0]][key] ** 2 for i in indices])))
                  for key in next(iter(per.values()))}
archive = json.loads((root / 'results/temporal/D.json').read_text(encoding='utf8'))[sampler]['2']
max_abs = max_rel = 0.0
count = 0
for part, data in [('per', per), ('agg', agg)]:
    for name, values in data.items():
        for key, actual in values.items():
            expected = archive[part][name][key]
            delta = abs(actual - expected)
            max_abs = max(max_abs, delta)
            max_rel = max(max_rel, delta / max(abs(expected), 1e-300))
            if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
                raise AssertionError(f'{sampler} {part} {name} {key}: {actual} != {expected}')
            count += 1
print(json.dumps({'sampler': sampler, 'input_sha256': files, 'checked_cells': count,
                  'max_absolute_difference': max_abs, 'max_relative_difference': max_rel,
                  'per': per, 'agg': agg,
                  'protocol': 'Historical two-value D: 144x144 padded input, 256 frames; initialized EMA, retain frames 128-255, central 128x128; alphas .05/.1/.2 and none/box3/gauss1/gauss2, original mixed sampler precisions.',
                  'elapsed_seconds_excluding_interpreter_start_and_json_serialization': time.monotonic() - start},
                 indent=2, allow_nan=False))
