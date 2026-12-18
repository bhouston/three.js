"""Reproduce the historical temporal-spectrum row, then vary development seeds.

Usage: python temporal_spectrum_reproduction.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
    'results/temporal/E.json': '5b269c302d2d2b87fd7c09f37eb96a883c377e4106083dd95a48f7ec0b412d36',
}
for path, expected in files.items():
    raw = (root / path).read_bytes()
    if path.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Historical input differs: {path}')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402

frequencies = np.fft.rfftfreq(256)[1:]
ema = 0.1 ** 2 / (1 + 0.81 - 1.8 * np.cos(2 * np.pi * frequencies))


def measure(samples):
    values = samples.reshape(256, -1).astype(np.float64)
    result = {}
    for name, signal in [('value', values), ('step0.3', (values < 0.3).astype(np.float64))]:
        power = (np.abs(np.fft.rfft(signal - signal.mean(0), axis=0)) ** 2).mean(1)[1:]
        power /= power.sum()
        result[name] = {
            'lf': float(power[:15].sum()), 'lf32': float(power[:7].sum()),
            'ema_gain': float((power * ema).sum()),
        }
    return result


y, x = np.mgrid[0:64, 0:64]
x, y = x[None], y[None]
t = np.arange(256, dtype=np.int64)[:, None, None]
historical = {
    'hsn': measure(noises.hsn(x, y, t, 1)[0]),
    'white': measure(noises.white(x, y, t, 1)[0]),
    'fast': measure(noises.fast(x, y, t, 1)[0]),
}
reference = json.loads((root / 'results/temporal/E.json').read_text(encoding='utf-8'))
max_relative_differences = {}
for name, data in historical.items():
    differences = []
    for signal, metrics in data.items():
        for metric, value in metrics.items():
            expected = reference[name][signal][metric]
            differences.append(abs(value / expected - 1))
            if not np.isclose(value, expected, rtol=1e-12, atol=1e-15):
                raise AssertionError(f'{name} {signal} {metric}: {value} != {expected}')
    max_relative_differences[name] = max(differences)
seeded = {str(seed): measure(noises.hsn1(x, y, t, seed)) for seed in range(1, 5)}
print(json.dumps({
    'input_sha256': files,
    'protocol': 'Historical section E: 64x64 pixels, 256 frames, demean per pixel, average periodograms then normalize; scalar value and u<0.3; EMA alpha 0.1. FAST is one atlas and PCG uses historical salt 0.',
    'historical': historical, 'historical_max_relative_difference': max_relative_differences,
    'hsn_effective_development_seeds': seeded,
}, indent=2))
