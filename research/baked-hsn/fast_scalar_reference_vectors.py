"""Extract pinned FAST scalar B channel and playback reference vectors for Node.

Usage: python fast_scalar_reference_vectors.py HSN_CHECKOUT
"""
import base64
import hashlib
import json
import pathlib
import sys

import numpy as np

if len(sys.argv) != 2:
    raise SystemExit('Expected HSN_CHECKOUT')
root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'textures/fast/gauss1-ema01-spatio-temporal.png': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11',
}
for name, expected in files.items():
    raw = (root / name).read_bytes()
    if name.endswith('.py'):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Unexpected FAST reference input: {name}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import noises  # noqa: E402

atlas = noises._load_fast()
if atlas.shape != (32, 128, 256, 3) or atlas.dtype != np.uint8:
    raise ValueError('Unexpected FAST atlas layout')
scalar = np.ascontiguousarray(atlas[:, :, :128, 2])
frames = [0, 1, 31, 32, 33, 63, 64, 127, 4095, 4096, 0xffffffff]
coords = [(0, 0), (127, 127), (-1, -1), (128, 257), (37, 71)]
vectors = []
for frame in frames:
    for x, y in coords:
        t, px, py = noises._cyc(x, y, frame, 32)
        value = float(noises.fast(np.array(x), np.array(y), np.array(frame), 1)[0])
        vectors.append({'frame': frame, 'x': x, 'y': y, 'z': int(t), 'px': int(px), 'py': int(py),
                        'byte': int(scalar[t, py, px]), 'value': value})
print(json.dumps({'source_sha256': files, 'scalar_sha256': hashlib.sha256(scalar.tobytes()).hexdigest(),
                  'scalar_base64': base64.b64encode(scalar.tobytes()).decode('ascii'), 'vectors': vectors},
                 allow_nan=False))
