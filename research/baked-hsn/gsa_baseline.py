"""GSA scalar atlas development comparison for historical one-value integrands.

Usage: python gsa_baseline.py HSN_CHECKOUT GSA_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter
from PIL import Image

root = pathlib.Path(sys.argv[1]).resolve()
files = {
    'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
    'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
}
for path, expected in files.items():
    raw = (root / path).read_bytes()
    if path.endswith('.py'):
        raw = raw.replace(b'\r\n', b'\n')
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError(f'Input differs: {path}')
sys.path.insert(0, str(root / 'analysis' / 'temporal'))
import noises  # noqa: E402
import integrands  # noqa: E402

ages = (1, 2, 4, 8)
starts = (0, 8, 16, 24)
prefixes = (1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024)
probes = integrands.INTS[1]


gsa_root = pathlib.Path(sys.argv[2]).resolve()
asset = gsa_root / 'packages/example/public/noise/gsa.png'
asset_sha = hashlib.sha256(asset.read_bytes()).hexdigest()
if asset_sha != 'cf538357aff97550a45f74f7c30b8a10a8fc4c2cd78d723cf18f4f39bee74ad5':
    raise ValueError('GSA atlas differs from the pinned evaluated asset')
with Image.open(asset) as im:
    if im.size != (128, 4096) or im.mode != 'L':
        raise ValueError('Unexpected GSA atlas dimensions or mode')
    texels = np.asarray(im).reshape(32, 128, 128)
if hashlib.sha256(texels.tobytes()).hexdigest() != 'f335d55f6e719d55313080225f7627a4aa684aded481608da2bb72b3e3fc627c':
    raise ValueError('Decoded atlas differs from the source manifest')
if not np.all(np.diff(np.sort(texels >> 3, axis=0), axis=0) == 1):
    raise ValueError('Atlas does not have one sample in each temporal stratum')


def samples(method, seed, x, y, frames):
    cycle = (frames // 32) % 128
    ix = (x + 37 * cycle) % 128
    iy = (y + 71 * cycle) % 128
    return ((texels[frames % 32, iy, ix].astype(np.float32) + .5) / 256)[None]


# Independent explicit addresses mirror runtime.test.ts boundary cases.
for x, y, frame, index in [(0, 0, 0, 0), (0, 0, 31, 31 * 128 * 128),
                           (0, 0, 32, 71 * 128 + 37), (127, 127, 32, 70 * 128 + 36)]:
    expected = (int(texels.ravel()[index]) + .5) / 256
    if float(samples('gsa', None, x, y, frame)[0]) != expected:
        raise AssertionError(f'GSA playback mismatch at {(x, y, frame)}')


def prefix_metrics(method, seed):
    y, x = np.mgrid[:64, :64]
    x, y = x[None], y[None]
    t = np.arange(1024, dtype=np.int64)[:, None, None]
    u = samples(method, seed, x, y, t).reshape(1, 1024, -1)
    per = {}
    for name, _, f, truth in probes:
        v = f(u)
        rm = np.cumsum(v, 0) / np.arange(1, 1025)[:, None]
        per[name] = [float(np.mean((rm[n - 1] - truth) ** 2)) for n in prefixes]
    pooled = np.sqrt(np.mean(np.array(list(per.values())), axis=0)).tolist()
    return {'mse_by_integrand': per, 'pooled_rmse': pooled}


def reset_metrics(method, seed, start):
    y, x = np.mgrid[:128, :128]
    u = samples(method, seed, x[None], y[None], np.arange(start, start + 8)[:, None, None])
    out = {}
    for name, _, f, truth in probes:
        v = f(u)
        accumulator = np.zeros((128, 128), dtype=np.float64)
        weight = 0.0
        mse = []
        for age in range(1, 9):
            accumulator = .9 * accumulator + .1 * v[age - 1]
            weight = .9 * weight + .1
            if age in ages:
                error = gaussian_filter(accumulator / weight - truth, 1, mode='wrap', truncate=4)
                mse.append(float(np.mean(error ** 2)))
        out[name] = mse
    return {'mse_by_integrand': out,
            'pooled_rmse': np.sqrt(np.mean(np.array(list(out.values())), axis=0)).tolist()}


configurations = [('gsa', None)]
prefix_results = []
reset_results = []
for method, seed in configurations:
    prefix_results.append({'sampler': method, 'root_seed': seed, **prefix_metrics(method, seed)})
    for start in starts:
        reset_results.append({'sampler': method, 'root_seed': seed, 'start': start,
                              **reset_metrics(method, seed, start)})

print(json.dumps({
    'input_sha256': files, 'gsa_png_sha256': asset_sha,
    'gsa_decoded_sha256': 'f335d55f6e719d55313080225f7627a4aa684aded481608da2bb72b3e3fc627c',
    'protocol': 'GSA scalar 128x128x32 precomputed seed-1 atlas from three-gsa, native 8-bit bin centers; original 10 one-value integrands and 32-slice playback with cycle shift (37,71). One atlas, starts 0,8,16,24. Prefix 64x64 no filter; reset 128x128 normalized EMA alpha=.1, Gaussian sigma=1 truncate=4 periodic.',
    'prefixes': prefixes, 'reset_ages': ages, 'prefix_results': prefix_results, 'reset_results': reset_results,
}, indent=2, allow_nan=False))
