"""Reproduce historical spatial threshold-error filter sweep on development seeds.

Usage: python spatial_threshold_sweep.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys
import numpy as np
from scipy.ndimage import gaussian_filter, uniform_filter

root = pathlib.Path(sys.argv[1]).resolve()
files = {'analysis/spatial/noises.py': '75179d7bcc8ba8d7c60dad7c011754fd134bccd0f2c877ae3dbdc140f390fa95',
         'results/spatial/results.json': 'edcc72823149a76ef6bd36da136c3f6267b6dc80d77106122bb090f9375ecbe9',
         'textures/fast/gauss1-ema01-spatial.png': '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a'}
for name, expected in files.items():
    data = (root / name).read_bytes()
    if name.endswith(('.py', '.json')):
        data = data.replace(b'\r\n', b'\n')
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError(f'Historical input differs: {name}')
sys.path.insert(0, str(root / 'analysis/spatial'))
import noises

pad, n = 32, 256
span = np.arange(-pad, n + pad)
x, y = np.meshgrid(1024 + span, 1024 + span)
sigmas = [.5, .75, 1, 1.5, 2, 3, 4, 6, 8]
boxes = [3, 5]
fast = noises.load_fast(slices=range(0, 16, 4))
reference = json.loads((root / 'results/spatial/results.json').read_text(encoding='utf8'))
results = {}
for name in ('hsn', 'white', 'fast'):
    fields = np.stack([noises.hsn(x, y, seed=i + 1) if name == 'hsn' else
                       noises.white_pcg(x, y, seed=i + 1) if name == 'white' else
                       noises.tile(fast[i])(x, y) for i in range(4)])
    mse = []
    for i in range(16):
        threshold = (i + .5) / 16
        mask = (fields < threshold).astype(np.float32)
        filtered = [gaussian_filter(mask, (0, sigma, sigma), mode='wrap', truncate=4) for sigma in sigmas]
        filtered += [uniform_filter(mask, (1, box, box), mode='wrap') for box in boxes]
        mse.append([float(np.mean((value[:, pad:pad+n, pad:pad+n].astype(np.float64) - threshold) ** 2)) for value in filtered])
    error = np.sqrt(mse)
    pooled = np.sqrt(np.mean(mse, axis=0))
    if not np.allclose(error, reference[name]['thresh_err_by_t'], rtol=1e-12, atol=1e-15):
        raise AssertionError(f'{name}: per-threshold mismatch')
    if not np.allclose(pooled, reference[name]['thresh_err'], rtol=1e-12, atol=1e-15):
        raise AssertionError(f'{name}: pooled mismatch')
    results[name] = {'pooled_rmse': pooled.tolist(), 'per_threshold_rmse': error.tolist()}
print(json.dumps({'input_sha256': files, 'matched_raw_cells': 3 * (11 + 16 * 11),
                  'protocol': 'Historical section E: 256² crop at (1024,1024) with 32 padding, HSN/PCG seeds 1–4 and FAST spatial slices 0,4,8,12; 16 thresholds, nine Gaussian sigma values and 3x3/5x5 boxes; original float32 filters and mixed sampler precision.',
                  'gaussian_sigmas': sigmas, 'box_widths': boxes, 'results': results}, indent=2, allow_nan=False))
