"""Summarize the crossed seed-by-window experiment without pseudoreplication."""
import json
import statistics
import sys

with open(sys.argv[1], encoding='utf-8-sig') as stream:
    data = json.load(stream)
if data['design'] != 'crossed':
    raise ValueError('Expected crossed design')
print('| Integrand | Frames | HSN seed mean [seed range] | FAST window mean [window range] |')
print('| --- | ---: | ---: | ---: |')
for name in ('threshold_0.3', 'threshold_0.5', 'square', 'box_0.3_0.6'):
    for frames in (1, 2, 4, 8):
        rows = [r for r in data['results'] if r['integrand'] == name and r['frames'] == frames]
        seed_means = [statistics.mean(r['rmse'] for r in rows if r['sampler'] == 'hsn' and r['seed'] == seed) for seed in range(1, 5)]
        windows = [r['rmse'] for r in rows if r['sampler'] == 'fast']
        assert len(windows) == 4 and all(sum(r['sampler'] == 'hsn' and r['seed'] == seed for r in rows) == 4 for seed in range(1, 5))
        display = [f'{statistics.mean(v):.5f} [{min(v):.5f}, {max(v):.5f}]' for v in (seed_means, windows)]
        print(f'| {name} | {frames} | {display[0]} | {display[1]} |')
