"""Development-only scalar spectrum using the pinned HSN sampler and FAST atlas."""
import hashlib
import json
import pathlib
import sys

import numpy as np

root = pathlib.Path(sys.argv[1]).resolve()
noise_file = root / 'analysis' / 'temporal' / 'noises.py'
asset = root / 'textures' / 'fast' / 'gauss1-ema01-spatio-temporal.png'
noise_sha = hashlib.sha256(noise_file.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
asset_sha = hashlib.sha256(asset.read_bytes()).hexdigest()
if noise_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' or asset_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
    raise ValueError('HSN sampler or FAST atlas differs from the pinned revision')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402

n = 128
y, x = np.mgrid[:n, :n]
k = np.fft.fftfreq(n) * n
ky, kx = np.meshgrid(k, k, indexing='ij')
frequency = np.hypot(kx, ky)
low_bins = (frequency > 0) & (frequency <= 0.1 * n / 2)
white_variance = (1 - 1 / 256 ** 2) / 12
results = []
for seed, start in zip(range(1, 5), (0, 8, 16, 24)):
    for frame in range(start, start + 8):
        for sampler in ('hsn', 'fast'):
            if sampler == 'hsn':
                values = noises.hsn(x, y, frame, 1, seed=seed)[0]
                values = (np.floor(values * 256) + .5) / 256
            else:
                values = noises.fast(x, y, frame, 1)[0]
            values = values.astype(np.float64)
            power = np.abs(np.fft.fft2(values)) ** 2
            # Parseval check guards the FFT normalization used below.
            if not np.isclose(power.sum() / n ** 2, np.square(values.astype(float)).sum(), rtol=1e-10):
                raise AssertionError('Parseval check failed')
            ratio = float(power[low_bins].mean() / (n ** 2 * white_variance))
            results.append({'seed': seed, 'start': start, 'frame': frame, 'sampler': sampler,
                            'low_frequency_db': 10 * np.log10(ratio)})
print(json.dumps({'size': n, 'low_bins': int(low_bins.sum()), 'white_variance': white_variance,
                  'sampler_sha256': noise_sha, 'fast_sha256': asset_sha, 'results': results}, indent=2))
