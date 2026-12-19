"""Reproduce historical X5 HSN-versus-hash spatial phase experiment.

Usage: python temporal_x5_reproduction.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy import signal

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/run_all.py': '392b63a39580b19b4dbadd0beffe7b719da7d9bbdcfd68c05796b85726e8253e',
    'analysis/temporal/extras.py': 'f738412b04c958e93782024860bd899780086401cb16d0d869b1de8c6ea3b998',
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'results/temporal/X5.json': 'e0bbff9d173c1b314e9d597bfd66154f54b92d40a5f46e9bdbfc0c3711acc8b9',
}
for filename, expected in files.items():
    raw = (root / filename).read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import extras as original  # noqa: E402


def ema_both(fn, dimensions):
    """Same operations as original ema_blur, sharing the common EMA between filters."""
    x, y, frames = original.grid(original.W + 2 * original.PAD, original.T_EMA)
    samples = fn(x, y, frames, dimensions)
    per = {'box3': {}, 'gauss1': {}}
    for name, group, f, truth in original.INTS[dimensions]:
        v = (f(samples) - truth).astype(np.float32)
        errors = signal.lfilter([.1], [1, -.9], v, axis=0, zi=(.9 * v[:1]))[0][original.T0:].astype(np.float32)
        for fl in per:
            per[fl][name] = float(original.rms(original.spatial(errors, fl)))
    return [float(original.agg(per[fl], dimensions, 'all')) for fl in ('box3', 'gauss1')]


cases = [(1, name, [step]) for name, step in original.STEPS] + [
    (2, 'R2_STEPS', original.N.R2_STEPS),
    (2, 'R4_STEPS[0],[1] (PR VXGI)', original.N.R4_STEPS[:2]),
    (2, 'R4_STEPS[0],[3]', [original.N.R4_STEPS[0], original.N.R4_STEPS[3]]),
]
reference = json.loads((root / 'results/temporal/X5.json').read_text(encoding='utf-8'))
results = {}
max_abs = 0.
count = 0
for dimensions, name, steps in cases:
    key = f'{dimensions}d/{name}'
    values = {'hsn': ema_both(original.with_steps(steps), dimensions),
              'hash': ema_both(original.hash_steps(steps), dimensions)}
    for phase, actuals in values.items():
        for actual, expected in zip(actuals, reference[key][phase], strict=True):
            difference = abs(actual - expected)
            max_abs = max(max_abs, difference)
            if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
                raise AssertionError(f'Archive mismatch: {key} {phase}: {actual} vs {expected}')
            count += 1
    results[key] = values
print(json.dumps({'input_sha256': files, 'checked_cells': count, 'max_absolute_difference': max_abs,
                  'protocol': 'Historical X5: HSN effective dimension seeds 1..D versus unseeded PCG-offset phase d+7001, identical stated u32 temporal steps; 144² samples, alpha .1 EMA frames128–255 with 8-pixel crop, box3 and Gaussian sigma1 truncate3; all 10 scalar or 14 2D integrands pooled in quadrature; 24-bit output. Not HSN roots 5–8.',
                  'results': results}, indent=2, allow_nan=False))
