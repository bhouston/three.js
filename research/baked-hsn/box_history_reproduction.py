"""Reproduce the historical scalar five-window box-history subset of section D.

Usage: python box_history_reproduction.py HSN_CHECKOUT SAMPLER
"""
import hashlib
import json
import pathlib
import sys
import time

import numpy as np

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

samples = original.samples(sampler, 1, original.W + 2 * original.PAD, original.T_EMA)
per = {}
for name, group, f, truth in original.INTS[1]:
    values = (f(samples) - truth).astype(np.float32)
    results = {}
    for length in original.BOX_N:
        windows = np.stack([values[st:st + length].mean(0) for st in original.BOX_STARTS])
        for flt in original.FILTERS:
            results[f'box{length}/{flt}'] = float(original.rms(original.spatial(windows, flt)))
    per[name] = results
agg = {}
for group, indices in original.groups(1).items():
    agg[group] = {key: float(np.sqrt(np.mean([per[original.INTS[1][i][0]][key] ** 2 for i in indices])))
                  for key in next(iter(per.values()))}
archive = json.loads((root / 'results/temporal/D.json').read_text(encoding='utf8'))[sampler]['1']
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
                  'protocol': 'Historical scalar D: 144x144 padded input, 256 frames; 5 box-average windows starting at 3,44,85,126,167; lengths 1,4,8,16,32; central 128x128 and none/box3/gauss1/gauss2, original mixed sampler precisions.',
                  'elapsed_seconds_excluding_interpreter_start_and_json_serialization': time.monotonic() - start},
                 indent=2, allow_nan=False))
