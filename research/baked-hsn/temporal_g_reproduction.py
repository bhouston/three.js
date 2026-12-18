"""Reproduce one historical section G long-index sampler row.

Usage: python temporal_g_reproduction.py HSN_CHECKOUT {hsn,white,fast}
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

if len(sys.argv) != 3 or sys.argv[2] not in ('hsn', 'white', 'fast'):
    raise SystemExit('Expected HSN_CHECKOUT and hsn, white or fast')
root, sampler = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2]
files = {
    'analysis/temporal/run_all.py': '392b63a39580b19b4dbadd0beffe7b719da7d9bbdcfd68c05796b85726e8253e',
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    'results/temporal/G.json': 'daa879dca276ddf3fc84dd87f4588e2344d111d5ca5cefe8294d89b818a5fd7e',
}
for filename, expected in files.items():
    raw = (root / filename).read_bytes()
    if filename.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import run_all as original  # noqa: E402

result = {}
for dimensions in (1, 2):
    for start in original.G_STARTS:
        sample = original.samples(sampler, dimensions, 64, 64, start=start).reshape(dimensions, 64, -1)
        per = original.running_rmse(sample, dimensions)
        indices = original.groups(dimensions)['step' if dimensions == 1 else 'all']
        result[f'{dimensions}d/{start}'] = float(np.sqrt(np.mean([per[original.INTS[dimensions][i][0]][63] ** 2 for i in indices])))
        if dimensions == 1:
            result[f'distinct_t/{start}'] = float(np.mean([len(np.unique(sample[0, :, i])) for i in range(0, 4096, 16)]))
            result[f'distinct_s/{start}'] = int(len(np.unique(sample[0, 0])))
            result[f'repeat/{start}'] = float(np.mean(sample[0, 1:] == sample[0, :-1]))
archive = json.loads((root / 'results/temporal/G.json').read_text(encoding='utf8'))[sampler]
if result.keys() != archive.keys():
    raise ValueError('Unexpected historical field set')
maximum = 0.0
for key, actual in result.items():
    maximum = max(maximum, abs(actual - archive[key]))
    if not np.isclose(actual, archive[key], rtol=1e-11, atol=1e-14):
        raise AssertionError(f'{sampler} {key}: {actual} != {archive[key]}')
print(json.dumps({'sampler': sampler, 'input_sha256': files, 'checked_cells': len(result),
                  'max_absolute_difference': maximum, 'result': result,
                  'protocol': 'Historical section G: 64x64 pixels, 64-frame windows at original 10 start indices, scalar thresholds and two-value integrands, unfiltered, original mixed precision.'},
                 indent=2, allow_nan=False))
