"""Summarize recorded completed-frame SSR throughput without treating rounds as independent scenes."""
import json
import pathlib
import statistics
import sys

root = pathlib.Path(sys.argv[1])
print('| Sampler | Round | Completed frames | Seconds | Frames/s |')
print('| --- | ---: | ---: | ---: | ---: |')
for sampler, name in (('HSN', 'default'), ('FAST', 'h')):
    rates = []
    for i in range(3):
        data = json.loads((root / f'throughput_{name}_{i}.json').read_text())
        adapter, result = data['adapter'], data['result']
        if adapter['isFallbackAdapter'] is not False or adapter['vendor'] != 'nvidia':
            raise ValueError('Not verified NVIDIA hardware')
        if result['frameClock'] != 'manual-v1' or result['frameIndexAdvance'] != result['frames'] or result['seconds'] < 5:
            raise ValueError('Invalid completed-frame measurement')
        rate = result['frames'] / result['seconds']
        if not abs(rate - result['fps']) < 1e-9:
            raise ValueError('Invalid throughput calculation')
        rates.append(rate)
        print(f'| {sampler} | {i + 1} | {result["frames"]} | {result["seconds"]:.4f} | {rate:.3f} |')
    print(f'| {sampler} | mean [range] | - | - | {statistics.mean(rates):.3f} [{min(rates):.3f}, {max(rates):.3f}] |')
