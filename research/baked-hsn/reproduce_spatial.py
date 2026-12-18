"""Reproduce the published four-realization spatial threshold metric without held-out seeds."""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

root = pathlib.Path(sys.argv[1]).resolve()
source = root / 'analysis' / 'spatial' / 'noises.py'
source_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
asset_sha = hashlib.sha256((root / 'textures' / 'fast' / 'gauss1-ema01-spatial.png').read_bytes()).hexdigest()
if source_sha != '75179d7bcc8ba8d7c60dad7c011754fd134bccd0f2c877ae3dbdc140f390fa95' or asset_sha != '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a':
    raise ValueError('Spatial sampler or FAST atlas differs from the pinned revision')
sys.path.insert(0, str(source.parent))
import noises  # noqa: E402

pad, n = 32, 256
span = np.arange(-pad, n + pad)
x, y = np.meshgrid(1024 + span, 1024 + span)
fast = noises.load_fast(slices=range(0, 16, 4))
results = {}
for name in ('hsn', 'white', 'fast'):
    realizations = []
    for i in range(4):
        if name == 'hsn':
            field = noises.hsn(x, y, seed=i + 1)
        elif name == 'white':
            field = noises.white_pcg(x, y, seed=i + 1)
        else:
            field = noises.tile(fast[i])(x, y)
        errors = []
        for index in range(16):
            threshold = (index + .5) / 16
            mask = (field < threshold).astype(np.float32)
            filtered = gaussian_filter(mask, 1, mode='wrap', truncate=4)[pad:pad+n, pad:pad+n].astype(np.float64)
            errors.append(float(np.mean((filtered - threshold) ** 2)))
        realizations.append(errors)
    results[name] = {'mse_by_realization_and_threshold': realizations,
                     'pooled_rmse': float(np.sqrt(np.mean(realizations)))}
# Published threshold values use these same four realizations.
reference = {'hsn': 0.07114892434656629, 'white': 0.11511410470450119, 'fast': 0.04362322074378498}
for name in results:
    results[name]['published_rmse'] = reference[name]
    results[name]['relative_difference_percent'] = (results[name]['pooled_rmse'] / reference[name] - 1) * 100
print(json.dumps({'source_sha256': source_sha, 'fast_sha256': asset_sha, 'size': n, 'pad': pad, 'sigma': 1,
                  'results': results}, indent=2))
