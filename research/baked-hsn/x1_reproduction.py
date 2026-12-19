"""Reproduce one historical X1 two-value ablation row.

Usage: python x1_reproduction.py HSN_CHECKOUT {standard,bitrev,white,fast}
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

names = {'standard': 'HSN, R2 steps (standard, independent seeds)',
         'bitrev': 'HSN, R2 steps, bit-reversed rank pairing',
         'white': 'White (PCG hash)', 'fast': 'FAST 128x128x32 texture'}
if len(sys.argv) != 3 or sys.argv[2] not in names:
    raise SystemExit('Expected HSN_CHECKOUT and standard, bitrev, white or fast')
root, kind = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2]
files = {
    'analysis/temporal/run_all.py': '392b63a39580b19b4dbadd0beffe7b719da7d9bbdcfd68c05796b85726e8253e',
    'analysis/temporal/extras.py': 'f738412b04c958e93782024860bd899780086401cb16d0d869b1de8c6ea3b998',
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    'results/temporal/X1.json': '1b6fbeaa9db114afb8af9163ab15224528acd2698f8f48390b2eaf2d5559e952',
}
for filename, expected in files.items():
    raw = (root / filename).read_bytes()
    if filename.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import noises  # noqa: E402
import extras  # noqa: E402

fn = {'standard': noises.hsn, 'bitrev': extras.hsn_bitrev,
      'white': noises.white, 'fast': noises.fast}[kind]
single = extras.single_frame(fn)
result = {
    'per_pixel': extras.per_pixel(fn, 2, [1, 4, 16, 64, 256]),
    'single': {flt: float(extras.agg(values, 2)) for flt, values in single.items()},
    'single_groups': {group: {flt: float(extras.agg(values, 2, group)) for flt, values in single.items()}
                      for group in ('smooth', 'edge', 'render')},
    'single_per': single,
    'ema': {flt: extras.ema_blur(fn, 2, flt) for flt in ('none', 'box3', 'gauss1')},
}
reference = json.loads((root / 'results/temporal/X1.json').read_text(encoding='utf8'))[names[kind]]
count = 0
max_abs = max_rel = 0.0

def check(actual, expected, key=''):
    global count, max_abs, max_rel
    if isinstance(actual, dict):
        if actual.keys() != expected.keys():
            raise ValueError(f'Unexpected keys: {key}')
        for name in actual:
            check(actual[name], expected[name], f'{key}/{name}')
    elif isinstance(actual, list):
        if len(actual) != len(expected):
            raise ValueError(f'Unexpected array length: {key}')
        for index, (a, e) in enumerate(zip(actual, expected)):
            check(a, e, f'{key}/{index}')
    else:
        delta = abs(actual - expected)
        max_abs = max(max_abs, delta)
        max_rel = max(max_rel, delta / max(abs(expected), 1e-300))
        if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
            raise AssertionError(f'{key}: {actual} != {expected}')
        count += 1

check(result, reference)
print(json.dumps({'sampler': kind, 'archived_row': names[kind], 'input_sha256': files,
                  'checked_cells': count, 'max_absolute_difference': max_abs,
                  'max_relative_difference': max_rel, 'result': result,
                  'protocol': 'Original X1 two-value: historical HSN dimension seeds 1/2; 5 unfiltered prefixes, 16 single-frame spatial measurements, and steady-state EMA; original sampler precisions.'},
                 indent=2, allow_nan=False))
