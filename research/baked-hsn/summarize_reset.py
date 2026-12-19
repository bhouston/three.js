"""Summarize four development observations and their empirical range."""
import collections
import json
import statistics
import sys

with open(sys.argv[1], encoding='utf-8-sig') as stream:
    data = json.load(stream)
rows = collections.defaultdict(dict)
for row in data['results']:
    rows[(row['integrand'], row['frames'], row['seed'])][row['sampler']] = row['rmse']
print('| Integrand | Frames | HSN mean [range] | FAST mean [range] |')
print('| --- | ---: | ---: | ---: |')
for name in ('threshold_0.3', 'threshold_0.5', 'square', 'box_0.3_0.6'):
    for frames in (1, 2, 4, 8):
        pairs = [rows[(name, frames, seed)] for seed in range(1, 5)]
        values = [[p[sampler] for p in pairs] for sampler in ('hsn', 'fast')]
        formatted = [f'{statistics.mean(v):.5f} [{min(v):.5f}, {max(v):.5f}]' for v in values]
        print(f'| {name} | {frames} | {formatted[0]} | {formatted[1]} |')
