"""Summarize the isolated 4K completed-frame throughput records."""
import json
import pathlib
import statistics
import sys

root = pathlib.Path(sys.argv[1])
print('| Pass | Mean fps [range] | Completed frames / seconds by round |')
print('| --- | ---: | --- |')
for label, variant in (('Output only', 'baseline'), ('HSN scalar', 'hsn1'), ('FAST scalar', 'fast1'), ('HSN four values', 'hsn4'), ('FAST four values', 'fast4')):
    values = []
    details = []
    for i in range(3):
        data = json.loads((root / f'noise4k_{variant}_{i}.json').read_text())
        adapter, r = data['adapter'], data['result']
        if adapter['isFallbackAdapter'] is not False or adapter['vendor'] != 'nvidia':
            raise ValueError('Not verified NVIDIA hardware')
        if r['frameClock'] != 'manual-v1' or r['frameIndexAdvance'] != r['frames'] or r['seconds'] < 5:
            raise ValueError('Invalid completed-frame measurement')
        fps = r['frames'] / r['seconds']
        if abs(fps - r['fps']) > 1e-9:
            raise ValueError('Invalid fps')
        values.append(fps)
        details.append(f'{r["frames"]} / {r["seconds"]:.4f}')
    print(f'| {label} | {statistics.mean(values):.2f} [{min(values):.2f}, {max(values):.2f}] | {", ".join(details)} |')
