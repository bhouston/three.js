"""STBN matched-output development baseline.

Usage: python stbn_baseline.py HSN_CHECKOUT STBN_ARCHIVE
"""
import hashlib
import io
import json
import pathlib
import sys
import zipfile

import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    'results/temporal/AB.json': 'd2f5611bbdcaa41dc58179f31004e2d7923e3eb24da817b672b45bcef1eb64d5',
}
for path, expected in files.items():
    raw = (root / path).read_bytes().replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {path}')
sys.path.insert(0, str(root / 'analysis/temporal'))
import noises  # noqa: E402
import integrands  # noqa: E402

archive = pathlib.Path(sys.argv[2]).resolve()
archive_bytes = archive.read_bytes()
archive_sha = hashlib.sha256(archive_bytes).hexdigest()
if archive_sha != 'f262aaa79704b913ad1ac22b11674931c5c16a788688f8ce49ec43d59eb5c747':
    raise ValueError('STBN archive differs from the pinned research asset')
with zipfile.ZipFile(io.BytesIO(archive_bytes)) as z:
    entries = {}
    for name in z.namelist():
        base = pathlib.PurePosixPath(name).name
        if base in noises.STBN_FILES:
            if base in entries:
                raise ValueError(f'Duplicate archive entry: {base}')
            entries[base] = name
    if set(entries) != set(noises.STBN_FILES):
        raise ValueError('STBN archive lacks required slices')
    scalar, vector = [], []
    for i in range(64):
        for prefix, output, mode in [('stbn_scalar_2Dx1Dx1D_128x128x64x1_', scalar, 'L'),
                                     ('stbn_vec2_2Dx1D_128x128x64_', vector, 'RGBA')]:
            name = entries[f'{prefix}{i}.png']
            with Image.open(io.BytesIO(z.read(name))) as im:
                if im.size != (128, 128) or im.mode != mode:
                    raise ValueError(f'Unexpected dimensions or mode for {name}')
                value = np.asarray(im.convert('L' if mode == 'L' else 'RGB'))
                output.append(value if mode == 'L' else value[..., :2])
    noises._TEX['stbn'] = (np.stack(scalar), np.stack(vector))
ages = (1, 2, 4, 8)
starts = (0, 8, 16, 24)
prefixes = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)


def samples(dims, x, y, frames):
    # The reference loader decodes native 8-bit texture values at bin centers.
    return noises.stbn(x, y, frames, dims)


def prefix_metrics(dims):
    y, x = np.mgrid[:64, :64]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(dims, x[None], y[None], t).reshape(dims, 1024, -1)
    per = {}
    for name, _, f, truth in integrands.INTS[dims]:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    return {'mse_by_integrand': per,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


def reset_metrics(dims, start):
    y, x = np.mgrid[:128, :128]
    u = samples(dims, x[None], y[None], np.arange(start, start + 8)[:, None, None])
    per = {}
    for name, _, f, truth in integrands.INTS[dims]:
        v = f(u)
        acc = np.zeros((128, 128), dtype=np.float64)
        weight = 0.0
        mse = []
        for age in range(1, 9):
            acc = .9 * acc + .1 * v[age - 1]
            weight = .9 * weight + .1
            if age in ages:
                err = gaussian_filter(acc / weight - truth, 1, mode='wrap', truncate=4)
                mse.append(float(np.mean(err ** 2)))
        per[name] = mse
    return {'mse_by_integrand': per,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()}


results = {}
for dims in (1, 2):
    results[str(dims)] = {'prefix': prefix_metrics(dims),
                          'reset': [{'start': start, **reset_metrics(dims, start)} for start in starts]}
reference = json.loads((root / 'results/temporal/AB.json').read_text(encoding='utf-8'))
max_difference = 0.0
for dims in ('1', '2'):
    for name, values in results[dims]['prefix']['mse_by_integrand'].items():
        previous = reference[dims]['stbn']['per256'][name]
        difference = abs(np.sqrt(values[8]) - previous)
        max_difference = max(max_difference, difference)
        if difference > 1e-12:
            raise AssertionError(f'Historical STBN 256-frame mismatch: {dims} {name}')
print(json.dumps({
    'input_sha256': files, 'archive_sha256': archive_sha,
    'historical_per256_max_absolute_difference': max_difference,
    'protocol': 'NVIDIA STBN scalar and vec2 128x128x64 atlas from pinned research archive, decoded at native 8-bit bin centers; one atlas, starts 0,8,16,24. Reference 64-frame slice playback and per-cycle shift. Prefix 64x64 no filter; reset 128x128 normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic.',
    'prefixes': prefixes, 'reset_ages': ages, 'results': results,
}, indent=2, allow_nan=False))
