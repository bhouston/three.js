"""Produce exploratory LDR-FLIP scores from development SSR captures."""
import hashlib
import json
import pathlib
import re
import subprocess
import sys

import numpy as np
from PIL import Image

raw, output, flip = map(pathlib.Path, sys.argv[1:4])
output.mkdir(parents=True, exist_ok=True)
version = subprocess.run([str(flip), '-h'], text=True, capture_output=True, check=True).stdout.splitlines()[0]
if version.strip() != 'FLIP v1.7.':
    raise ValueError(f'Expected FLIP v1.7, got {version}')
names = [f'white_head_s{i}' for i in range(1, 5)]

def read(name, suffix):
    meta = json.loads((raw / f'{name}.json').read_text())
    adapter, capture = meta['adapter'], meta['result']
    if adapter['isFallbackAdapter'] is not False or adapter['vendor'] != 'nvidia':
        raise ValueError(f'{name}: adapter is not verified NVIDIA hardware')
    if capture['frameClock'] != 'manual-v1' or capture['frameIndexAdvance'] != capture['frames'] or capture['nonFinite'] != 0:
        raise ValueError(f'{name}: invalid capture')
    image = np.fromfile(raw / f'{name}_{suffix}.f32', dtype='<f4').reshape(720, 960, 3).astype(np.float64)
    if not np.isfinite(image).all():
        raise ValueError(f'{name}: non-finite image')
    return image

def save_ldr(name, image):
    # A single, fixed display transform is applied to every image: clamp to
    # nonnegative linear light, Reinhard, sRGB transfer, then 8-bit rounding.
    linear = np.maximum(image, 0)
    mapped = linear / (1 + linear)
    srgb = np.where(mapped <= 0.0031308, mapped * 12.92, 1.055 * mapped ** (1 / 2.4) - 0.055)
    png = output / f'{name}.png'
    Image.fromarray(np.round(np.clip(srgb, 0, 1) * 255).astype(np.uint8)).save(png)
    return png

ref = save_ldr('reference', sum(read(n, 'mean') for n in names) / len(names))
results = []
for method, prefix in (('hsn', 'hsn'), ('fast', 'h')):
    for i in range(3):
        name = f'{prefix}_r{i}'
        image = save_ldr(name, read(name, 'last'))
        command = [str(flip), '-r', str(ref), '-t', str(image), '-v', '1', '-nerm']
        completed = subprocess.run(command, text=True, capture_output=True, check=True)
        match = re.search(r'Mean:\s*([0-9.]+)', completed.stdout)
        if not match:
            raise ValueError(f'Could not parse FLIP output: {completed.stdout}')
        results.append({'name': name, 'sampler': method, 'mean_flip': float(match.group(1)),
                        'test_sha256': hashlib.sha256(image.read_bytes()).hexdigest()})
print(json.dumps({'transform': 'clamp >= 0, Reinhard, sRGB, round to 8-bit',
                  'reference_sha256': hashlib.sha256(ref.read_bytes()).hexdigest(),
                  'flip_version': '1.7', 'viewing_conditions': 'FLIP default (0.7m, 0.7m-wide 4K)',
                  'results': results}, indent=2))
