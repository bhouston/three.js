"""Summarize seed means and atlas windows separately; ranges are descriptive."""
import json
import statistics
import sys

with open(sys.argv[1], encoding='utf-8-sig') as stream:
    data = json.load(stream)
print('| Filter | Integrand | Frames | HSN seed mean [range] | FAST window mean [range] |')
print('| --- | --- | ---: | ---: | ---: |')
for flt in ('gaussian2', 'binomial3'):
    for name in ('threshold_0.3', 'threshold_0.5', 'box_0.3_0.6'):
        for frames in (1, 2, 4, 8):
            rows = [r for r in data['results'] if r['filter'] == flt and r['integrand'] == name and r['frames'] == frames]
            hsn = [statistics.mean(r['rmse'] for r in rows if r['sampler'] == 'hsn' and r['seed'] == seed) for seed in range(1, 5)]
            fast = [r['rmse'] for r in rows if r['sampler'] == 'fast']
            assert len(fast) == 4 and all(sum(r['sampler'] == 'hsn' and r['seed'] == seed for r in rows) == 4 for seed in range(1, 5))
            show = lambda a: f'{statistics.mean(a):.5f} [{min(a):.5f}, {max(a):.5f}]'
            print(f'| {flt} | {name} | {frames} | {show(hsn)} | {show(fast)} |')
