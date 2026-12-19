"""Reproduce seed-free historical F1/G spatial rows.

Usage: python spatial_window_reproduction.py HSN_CHECKOUT {fast,ign,r2,bayer}
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

if len(sys.argv) != 3 or sys.argv[2] not in ('fast', 'ign', 'r2', 'bayer'):
    raise SystemExit('Expected HSN_CHECKOUT and fast, ign, r2 or bayer')
root, sampler = pathlib.Path(sys.argv[1]).resolve(), sys.argv[2]
files = {
    'analysis/spatial/run_all.py': '20f32a04ca6e27000cdcab41a63ef3fab32654b19d69d21db0e0e99045f562b8',
    'analysis/spatial/noises.py': '75179d7bcc8ba8d7c60dad7c011754fd134bccd0f2c877ae3dbdc140f390fa95',
    'analysis/spatial/vnc.py': 'cddc707a221be761c763f18b0ae98e321142ab4e5f4c5199288b8bed4c15b981',
    'results/spatial/results.json': 'edcc72823149a76ef6bd36da136c3f6267b6dc80d77106122bb090f9375ecbe9',
    'textures/fast/gauss1-ema01-spatial.png': '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a',
}
for filename, expected in files.items():
    raw = (root / filename).read_bytes()
    if filename.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {filename}')
sys.path.insert(0, str(root / 'analysis/spatial'))
import run_all as original  # noqa: E402

# These selected methods use deterministic crops or fixed atlas slices, never
# the seeded HSN, white, or generated V&C branches of fields().
f = original.fields(sampler)
pad, size, realizations = original.PAD, original.N, original.R
c = f[:, pad:pad + size, pad:pad + size]
ii = np.zeros((realizations, size + 2 * pad + 1, size + 2 * pad + 1))
ii[:, 1:, 1:] = f.cumsum(1).cumsum(2)
win = {}
for width in original.WINDOWS:
    a, b = slice(pad, pad + size), slice(pad + width, pad + size + width)
    err = (ii[:, b, b] - ii[:, a, b] - ii[:, b, a] + ii[:, a, a]) / (width * width) - .5
    e2 = (err ** 2).mean(0)
    offsets = np.sqrt(e2.reshape(size // 8, 8, size // 8, 8).mean(axis=(0, 2)))
    win[str(width)] = {'aligned': float(np.sqrt(e2[::width, ::width].mean())),
                       'any': float(np.sqrt(e2.mean())), 'worst_offset': float(offsets.max()),
                       'by_offset': offsets.tolist(), 'max_abs_aligned': float(np.abs(err[:, ::width, ::width]).max())}
mean, variance = c.mean(), c.var()
acorr = {}
for dx, dy in original.LAGS:
    shifted = f[:, pad + dy:pad + dy + size, pad + dx:pad + dx + size]
    acorr[f'{dx},{dy}'] = float(((c - mean) * (shifted - mean)).mean() / variance)
result = {'win': win, 'acorr': acorr}
archive = json.loads((root / 'results/spatial/results.json').read_text(encoding='utf8'))[sampler]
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

for section in result:
    check(result[section], archive[section])
print(json.dumps({'sampler': sampler, 'input_sha256': files, 'checked_cells': count,
                  'max_absolute_difference': maximum, 'result': result,
                  'protocol': 'Historical spatial F1/G: eight deterministic crops or fixed FAST slices, 256x256 padded domain, original mixed precision; no seeded samplers.'},
                 indent=2, allow_nan=False))
