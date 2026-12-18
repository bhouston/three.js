"""Reproduce a historical four-value temporal C/H row.

Usage: python temporal_c_four_reproduction.py HSN_CHECKOUT {hsn,white,fast}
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
    'results/temporal/C.json': 'efddafa2cd3c53dee4572f61201093ceed0ae3226d28e968d4ce0299b0031319',
}
for filename, expected in files.items():
    raw = (root / filename).read_bytes()
    if filename.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import run_all as original  # noqa: E402

pixels = np.random.default_rng(42).choice(4096, 128, replace=False)
sizes = [4, 8, 16, 32, 64, 128, 256, 512, 1024]
s = original.samples(sampler, 4, 64, 1024).reshape(4, 1024, -1)
disc = np.mean([original.l2_star(s[:, :, i].T.astype(np.float64), sizes) for i in pixels], 0)
sp = original.samples(sampler, 4, 128, 16).reshape(4, 16, -1)
result = {'disc': disc.tolist(), 't_r': {}, 't_chi': {}, 's_r': {}, 's_chi': {}}
for i, j in original.PAIRS:
    pair = f'{i + 1}-{j + 1}'
    result['t_r'][pair] = float(np.abs(original.pearson(s[i], s[j])).mean())
    result['t_chi'][pair] = original.chi2_pair(s[i], s[j], 8)
    result['s_r'][pair] = float(np.abs(original.pearson(sp[i].T, sp[j].T)).mean())
    result['s_chi'][pair] = original.chi2_pair(sp[i].T, sp[j].T, 16)
b = np.minimum((s * 4).astype(np.int64), 3)
idx = ((b[0] * 4 + b[1]) * 4 + b[2]) * 4 + b[3] + np.arange(4096)[None] * 256
h = np.bincount(idx.ravel(), minlength=4096 * 256).reshape(4096, 256)
result['t_chi4'] = float((((h - 4.0) ** 2 / 4.0).sum(1) / 255).mean())
archive = json.loads((root / 'results/temporal/C.json').read_text(encoding='utf8'))['4'][sampler]
count = 0
maximum = 0.0

def check(actual, expected):
    global count, maximum
    if isinstance(actual, dict):
        if actual.keys() != expected.keys():
            raise ValueError('Unexpected dictionary fields')
        for key in actual:
            check(actual[key], expected[key])
    elif isinstance(actual, list):
        if len(actual) != len(expected):
            raise ValueError('Unexpected array length')
        for a, e in zip(actual, expected):
            check(a, e)
    else:
        maximum = max(maximum, abs(actual - expected))
        if not np.isclose(actual, expected, rtol=1e-11, atol=1e-14):
            raise AssertionError(f'{actual} != {expected}')
        count += 1

check(result, archive)
print(json.dumps({'sampler': sampler, 'input_sha256': files, 'checked_cells': count,
                  'max_absolute_difference': maximum, 'result': result,
                  'protocol': 'Historical temporal C/H four-value: 128 pixel prefixes through 1024 frames, pair correlations and chi-square in time and space; original mixed precision.'},
                 indent=2, allow_nan=False))
