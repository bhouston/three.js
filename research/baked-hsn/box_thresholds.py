"""Development-only pooled two-value box thresholds after history resets."""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

root = pathlib.Path(sys.argv[1]).resolve()
source = root / 'analysis' / 'temporal' / 'noises.py'
texture = root / 'textures' / 'fast' / 'gauss1-ema01-spatio-temporal.png'
source_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
texture_sha = hashlib.sha256(texture.read_bytes()).hexdigest()
if source_sha != 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d' or texture_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
    raise ValueError('Sampler or atlas differs from pinned revision')
sys.path.insert(0, str(source.parent))
import noises  # noqa: E402

n = 128
y, x = np.mgrid[:n, :n]
thresholds = [(a, b) for a in (.2, .4, .6, .8) for b in (.2, .4, .6, .8)]
truth = np.array([a * b for a, b in thresholds])[:, None, None]
results = []
for sampler in ('hsn', 'fast'):
    seeds = range(1, 5) if sampler == 'hsn' else (1,)
    for seed in seeds:
        for start in (0, 8, 16, 24):
            acc = np.zeros((len(thresholds), n, n), np.float64)
            weight = 0.0
            for age in range(1, 9):
                u = noises.hsn(x, y, start + age - 1, 2, seed=seed) if sampler == 'hsn' else noises.fast(x, y, start + age - 1, 2)
                if sampler == 'hsn':
                    u = (np.floor(u * 256) + .5) / 256
                masks = np.stack([(u[0] < a) & (u[1] < b) for a, b in thresholds])
                acc = .9 * acc + .1 * masks
                weight = .9 * weight + .1
                if age in (1, 2, 4, 8):
                    filtered = gaussian_filter(acc / weight - truth, (0, 1, 1), mode='wrap', truncate=4)
                    mse = np.mean(filtered ** 2, axis=(1, 2))
                    results.append({'sampler': sampler, 'seed': seed if sampler == 'hsn' else None,
                                    'start': start, 'frames': age, 'mse_by_threshold': mse.tolist(),
                                    'pooled_rmse': float(np.sqrt(mse.mean()))})
print(json.dumps({'thresholds': thresholds, 'size': n, 'alpha': .1, 'sigma': 1, 'source_sha256': source_sha,
                  'texture_sha256': texture_sha, 'results': results}, indent=2))
