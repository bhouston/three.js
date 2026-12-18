"""Recompute corrected-clock SSR statistics from captured raw float means and JSON."""
import hashlib
import json
import pathlib
import statistics
import sys

import numpy as np

root = pathlib.Path(sys.argv[1])
white_names = [f'white_head_s{i}' for i in range(1, 5)]
hsn_names = [f'hsn_r{i}' for i in range(3)]
fast_names = [f'h_r{i}' for i in range(3)]

def load(name):
    meta = json.loads((root / f'{name}.json').read_text())
    adapter, result = meta['adapter'], meta['result']
    if adapter['isFallbackAdapter'] is not False or adapter['vendor'] != 'nvidia':
        raise ValueError(f'{name}: adapter not verified NVIDIA hardware')
    if result['frameClock'] != 'manual-v1' or result['frameIndexAdvance'] != result['frames'] or result['nonFinite'] != 0:
        raise ValueError(f'{name}: invalid capture')
    filename = root / f'{name}_mean.f32'
    pixels = np.fromfile(filename, dtype=np.float32).astype(np.float64)
    if len(pixels) != result['width'] * result['height'] * 3 or not np.isfinite(pixels).all():
        raise ValueError(f'{name}: invalid pixel data')
    return meta, pixels, hashlib.sha256(filename.read_bytes()).hexdigest()

white = [load(name) for name in white_names]
reference = sum(x[1] for x in white) / len(white)
runs = []
for name in hsn_names + fast_names:
    meta, image, sha = load(name)
    result = meta['result']
    bias = float(np.sqrt(np.mean((image - reference) ** 2)))
    runs.append({'name': name, 'sampler': 'hsn' if name.startswith('hsn') else 'fast', 'bias': bias,
                 'rmse': float(np.sqrt(result['temporalVariance'] + bias ** 2)),
                 'flicker': float(np.sqrt(result['flickerMSE'])), 'mean_sha256': sha})
print(json.dumps({'reference': 'four 1024-frame white means on head',
                  'reference_mean_sha256': {name: item[2] for name, item in zip(white_names, white)},
                  'runs': runs, 'summary': {sampler: {'mean_rmse': statistics.mean(r['rmse'] for r in runs if r['sampler'] == sampler),
                      'min_rmse': min(r['rmse'] for r in runs if r['sampler'] == sampler),
                      'max_rmse': max(r['rmse'] for r in runs if r['sampler'] == sampler)} for sampler in ('hsn', 'fast')}}, indent=2))
