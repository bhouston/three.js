"""Historical X4 HSN and hash-phase subset, development only.

Usage: python temporal_x4_reproduction.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/run_all.py': '392b63a39580b19b4dbadd0beffe7b719da7d9bbdcfd68c05796b85726e8253e',
    'analysis/temporal/extras.py': 'f738412b04c958e93782024860bd899780086401cb16d0d869b1de8c6ea3b998',
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'results/temporal/X4.json': '016f6fd999e7446f0c6c53c44b13bd2ab35620d4852c0a692b594fe68281c1db',
}
for filename, expected in files.items():
    raw = (root / filename).read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import extras as original  # noqa: E402

reference = json.loads((root / 'results/temporal/X4.json').read_text(encoding='utf-8'))
results = {}
max_abs = 0.
count = 0
for dimensions, group in [(1, 'step'), (2, 'all'), (4, 'all')]:
    key = str(dimensions)
    results[key] = {}
    for name, fn in [('HSN', original.N.hsn), ('A. Hash + R_d', original.hash_rd)]:
        history = original.short_history(fn, dimensions, group)
        prefix = original.per_pixel(fn, dimensions, [16, 64, 256], group)
        for metric, actual in history.items():
            expected = reference[key][name][metric]
            max_abs = max(max_abs, abs(actual - expected))
            if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
                raise AssertionError(f'Archive mismatch: {key} {name} {metric}: {actual} vs {expected}')
            count += 1
        for actual, expected in zip(prefix, reference[key]['per_pixel'][name], strict=True):
            max_abs = max(max_abs, abs(actual - expected))
            if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
                raise AssertionError(f'Archive prefix mismatch: {key} {name}: {actual} vs {expected}')
            count += 1
        results[key][name] = {'history': history, 'per_pixel': prefix}
print(json.dumps({'input_sha256': files, 'checked_cells': count, 'max_absolute_difference': max_abs,
                  'protocol': 'Historical X4 HSN root0 versus unseeded hash+R_d d+7001, original u32 golden/R2/R4 steps and 24-bit outputs. One value uses 7 threshold integrands; 2/4 values use all 14/19. 144² input, EMA alpha .1 frames128–255 and five box windows 3/44/85/126/167, lengths 1/4/8/16, central 128², no/box3/Gaussian sigma1/2 truncate3. Per-pixel 64² prefix at 16/64/256; no held-out roots or scenes.',
                  'results': results}, indent=2, allow_nan=False))
