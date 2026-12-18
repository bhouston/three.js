"""Reproduce only the published D2 row for the fixed FAST spatial atlas.

Usage: python fast_spatial_d2.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from PIL import Image

EXPECTED = {
    'n': 128,
    'peak_value': 0.00023206260382025628,
    'peak_mask': 0.00021967652488680928,
    'peak_mask128': 0.00021967652488680928,
    'peak_mask128_hann': 0.0002595370723032616,
    'ani_mean': -9.108339024847776,
    'ani_median': -9.025998910894588,
    'ani_max': -7.242649192885638,
}


def periodogram(fields):
    centered = fields - fields.mean(axis=(-2, -1), keepdims=True)
    return np.abs(np.fft.fft2(centered)) ** 2 / (fields.shape[-1] ** 2 / 12)


def measure(fields):
    n = fields.shape[-1]
    if fields.shape != (8, 128, 128):
        raise ValueError('Expected eight 128x128 slices')
    mean_power = periodogram(fields).mean(0)
    k = np.fft.fftfreq(n) * n
    radius = np.hypot(*np.meshgrid(k, k))
    ring = np.rint(radius).astype(int)
    radial_anisotropy = []
    for index in range(1, n // 2 + 1):
        p = mean_power[ring == index]
        average = p.mean()
        radial_anisotropy.append(p.var(ddof=1) / average ** 2 if average > 1e-12 else np.nan)
    db = 10 * np.log10(np.maximum(radial_anisotropy, 1e-12))
    valid = np.isfinite(db) & (np.arange(1, n // 2 + 1) >= 4)
    mask = (fields < .5).astype(float)
    hann = np.outer(np.hanning(n), np.hanning(n))
    peak = lambda p: float(p.max() / p.sum())
    masked_power = periodogram(mask).mean(0)
    hann_power = periodogram((mask - mask.mean(axis=(1, 2), keepdims=True)) * hann).mean(0)
    return {'n': n, 'peak_value': peak(mean_power), 'peak_mask': peak(masked_power),
            'peak_mask128': peak(masked_power), 'peak_mask128_hann': peak(hann_power),
            'ani_mean': float(db[valid].mean()), 'ani_median': float(np.median(db[valid])),
            'ani_max': float(db[valid].max())}


def main(root):
    asset = pathlib.Path(root) / 'textures/fast/gauss1-ema01-spatial.png'
    sha = hashlib.sha256(asset.read_bytes()).hexdigest()
    if sha != '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a':
        raise ValueError('FAST spatial atlas differs from pinned input')
    with Image.open(asset) as im:
        rgb = np.asarray(im.convert('RGB'))
    if rgb.shape != (4096, 256, 3):
        raise ValueError('Unexpected atlas layout')
    indices = list(range(0, 32, 4))
    fields = np.stack([(rgb[t * 128:(t + 1) * 128, :128, 2] + .5) / 256 for t in indices])
    result = measure(fields)
    for key, value in EXPECTED.items():
        if not np.isclose(result[key], value, rtol=1e-12, atol=1e-15):
            raise AssertionError(f'D2 mismatch: {key}: {result[key]} != {value}')
    print(json.dumps({'fast_spatial_sha256': sha, 'slice_indices': indices,
                      'protocol': 'Historical D2: mean eight slice periodograms before peak or ring-anisotropy calculation; scalar B channel, 128x128 native period, 8-bit centers, 50% threshold, optional Hann window.',
                      'result': result, 'historical_fast_row': EXPECTED}, indent=2))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Expected HSN checkout path')
    main(sys.argv[1])
