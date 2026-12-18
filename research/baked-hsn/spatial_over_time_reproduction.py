"""Reproduce the historical spatial-over-time metrics, development set only.

Usage: python spatial_over_time_reproduction.py HSN_CHECKOUT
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
    'results/temporal/F.json': '0eb08dfadbf29258ea3bfe44b537847a4504e648becb60c677d653f7ee8e3506',
}
for path, expected in files.items():
    raw = (root / path).read_bytes()
    if path.endswith(('.py', '.json')):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Historical input differs: {path}')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402

size = 128
y, x = np.mgrid[0:size, 0:size]
x, y = x[None], y[None]
fy, fx = np.meshgrid(np.fft.fftfreq(size), np.fft.fftfreq(size), indexing='ij')
low = np.hypot(fx, fy) < 1 / 8
hann = np.outer(np.hanning(size), np.hanning(size))
thresholds = (0.1, 0.3, 0.5)


def lf_fraction(field):
    power = np.abs(np.fft.fft2((field - field.mean()) * hann)) ** 2
    power[0, 0] = 0
    return float(power[low].sum() / power.sum())


def measure(sample):
    result = {}
    for frame in (0, 1, 7, 100, 10 ** 6):
        u = sample(np.array([frame], dtype=np.int64)[:, None, None])[0]
        result[f'frame{frame}'] = float(np.mean([lf_fraction((u < tau).astype(np.float64)) for tau in thresholds]))
        result[f'frame{frame}/value'] = lf_fraction(u.astype(np.float64))
    frames = sample(np.arange(64, dtype=np.int64)[:, None, None])
    for count in (4, 16, 64):
        errors = [(frames[:count] < tau).mean(0) - tau for tau in thresholds]
        result[f'avg{count}/lf'] = float(np.mean([lf_fraction(error) for error in errors]))
        result[f'avg{count}/rms'] = float(np.sqrt(np.mean([np.mean(error ** 2) for error in errors])))
    differences = np.mod(frames[:, :, 1:].astype(np.float64) - frames[:, :, :-1] + 0.5, 1.0) - 0.5
    relative = np.mod(differences - differences[:1] + 0.5, 1.0) - 0.5
    result['rigid'] = float(np.sqrt(np.mean(relative ** 2)))
    masks = (frames < 0.3).astype(np.float64).reshape(64, -1)
    result['mask_corr'] = float(np.mean([np.corrcoef(masks[i], masks[i + 1])[0, 1] for i in range(63)]))
    return result


historical = {
    'hsn': measure(lambda t: noises.hsn(x, y, t, 1)[0]),
    'white': measure(lambda t: noises.white(x, y, t, 1)[0]),
    'fast': measure(lambda t: noises.fast(x, y, t, 1)[0]),
}
reference = json.loads((root / 'results/temporal/F.json').read_text(encoding='utf-8'))
max_absolute_differences = {}
for name, values in historical.items():
    differences = []
    for metric, value in values.items():
        expected = reference[name][metric]
        differences.append(abs(value - expected))
        if not np.isclose(value, expected, rtol=1e-12, atol=1e-15):
            raise AssertionError(f'{name} {metric}: {value} != {expected}')
    max_absolute_differences[name] = max(differences)
seeded = {str(seed): measure(lambda t: noises.hsn1(x, y, t, seed)) for seed in range(1, 5)}
print(json.dumps({
    'input_sha256': files,
    'protocol': 'Historical section F: 128x128 pixels, Hann-windowed spectral shares, thresholds .1/.3/.5, frames 0, 1, 7, 100 and 1000000; residual over 4/16/64 frames. FAST is one atlas, PCG historical salt 0.',
    'historical': historical, 'historical_max_absolute_difference': max_absolute_differences,
    'hsn_effective_development_seeds': seeded,
}, indent=2))
