"""Exploratory reset-history comparison using the pinned HSN research checkout.

Run: python reset_history.py PATH_TO_HSN_CHECKOUT > reset-history.json
The FAST atlas is read from that checkout; no held-out seeds or scenes are used.
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

root = pathlib.Path(sys.argv[1]).resolve()
noise_file = root / 'analysis' / 'temporal' / 'noises.py'
asset = root / 'textures' / 'fast' / 'gauss1-ema01-spatio-temporal.png'
noise_sha = hashlib.sha256(noise_file.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
asset_sha = hashlib.sha256(asset.read_bytes()).hexdigest()
if noise_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' or asset_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
    raise ValueError('HSN sampler or FAST atlas differs from the pinned revision')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402

N = 128
ALPHA = 0.1
FRAMES = (1, 2, 4, 8)
STARTS = (0, 8, 16, 24)
y, x = np.mgrid[:N, :N]

# No oracle estimated from the sample: every expectation is analytical.
integrands = {
    'threshold_0.3': (1, lambda u: (u[0] < 0.3).astype(float), 0.3),
    'threshold_0.5': (1, lambda u: (u[0] < 0.5).astype(float), 0.5),
    'square': (1, lambda u: u[0].astype(float) ** 2, 1 / 3),
    'box_0.3_0.6': (2, lambda u: ((u[0] < 0.3) & (u[1] < 0.6)).astype(float), 0.18),
}

results = []
crossed = '--crossed' in sys.argv[2:]
design = [(seed, start) for seed in range(1, 5) for start in STARTS] if crossed else list(zip(range(1, 5), STARTS))
for seed, start in design:
    for sampler in ('hsn', 'fast'):
        # FAST has one deterministic atlas, so do not duplicate its windows.
        if crossed and sampler == 'fast' and seed != 1:
            continue
        for name, (dims, fn, truth) in integrands.items():
            # Reset means no prior history. Normalize EMA weights so a constant
            # integrand has no initial dark bias.
            accumulator = np.zeros((N, N), dtype=np.float64)
            weight = 0.0
            for age in range(1, max(FRAMES) + 1):
                frame = start + age - 1
                if sampler == 'hsn':
                    u = noises.hsn(x, y, frame, dims, seed=seed)
                    # Match the 8-bit FAST texture's bin-center representation.
                    u = (np.floor(u * 256) + 0.5) / 256
                else:
                    u = noises.fast(x, y, frame, dims)
                accumulator = (1 - ALPHA) * accumulator + ALPHA * fn(u)
                weight = (1 - ALPHA) * weight + ALPHA
                if age in FRAMES:
                    error = gaussian_filter(accumulator / weight - truth, 1, mode='wrap', truncate=4)
                    results.append({'seed': seed, 'start': start, 'sampler': sampler, 'integrand': name,
                                    'frames': age, 'rmse': float(np.sqrt(np.mean(error ** 2)))})
print(json.dumps({'hsn_commit': '2eaaf62332f1f8c8abe7c9c39ca74f821dfeaa45',
                  'sampler_sha256': noise_sha, 'fast_sha256': asset_sha,
                  'design': 'crossed' if crossed else 'paired',
                  'size': N, 'alpha': ALPHA, 'quantization': '8-bit bin centers',
                  'filter': 'gaussian sigma=1, periodic, radius=4', 'results': results}, indent=2))
