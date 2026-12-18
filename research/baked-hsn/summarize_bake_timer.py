"""Summarize synthetic WebGPU timing probe results, not bHSN bake times."""
import json
import pathlib
import sys

root = pathlib.Path(sys.argv[1])
print('| Session | Run | Queue wall ms | Mapped wall ms | GPU pass ms |')
print('| --- | ---: | ---: | ---: | ---: |')
for label, directory in (('initial', root), ('runner validation', root / 'runner-validation'), ('extended', root / 'extended')):
    for i in range(3):
        data = json.loads((directory / f'run{i}.json').read_text())
        r = data['result']
        if r['adapter']['vendor'] != 'nvidia' or r['adapter']['isFallbackAdapter'] is not False or r['validatedValues'] != 65536 or not r['timestampQuery']:
            raise ValueError('Invalid probe')
        stamps = list(map(int, r['timestampNs']))
        if stamps[1] < stamps[0] or abs((stamps[1] - stamps[0]) / 1e6 - r['gpuMs']) > 1e-9:
            raise ValueError('Invalid timestamp delta')
        mapped = f'{r["mappedWallMs"]:.2f}' if 'mappedWallMs' in r else 'not recorded'
        print(f'| {label} | {i + 1} | {r["wallMs"]:.2f} | {mapped} | {r["gpuMs"]:.6f} |')
