"""Summarize the pooled two-value threshold experiment."""
import json
import statistics
import sys

with open(sys.argv[1], encoding='utf-8-sig') as stream:
    data = json.load(stream)
print('| Frames | HSN seed mean [seed range] | FAST window mean [window range] |')
print('| ---: | ---: | ---: |')
for frames in (1, 2, 4, 8):
    rows = [r for r in data['results'] if r['frames'] == frames]
    hsn = [statistics.mean(r['pooled_rmse'] for r in rows if r['sampler'] == 'hsn' and r['seed'] == seed) for seed in range(1, 5)]
    fast = [r['pooled_rmse'] for r in rows if r['sampler'] == 'fast']
    if len(fast) != 4 or any(sum(r['sampler'] == 'hsn' and r['seed'] == seed for r in rows) != 4 for seed in range(1, 5)):
        raise ValueError('Incomplete crossed design')
    values = [f'{statistics.mean(v):.5f} [{min(v):.5f}, {max(v):.5f}]' for v in (hsn, fast)]
    print(f'| {frames} | {values[0]} | {values[1]} |')
