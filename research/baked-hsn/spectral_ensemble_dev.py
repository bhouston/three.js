"""Historical spatial spectral definitions on development seeds 1-4 only.

Usage: python spectral_ensemble_dev.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np


def metrics(fields, crop128):
    """Eight-realization historical D2 formulas, here applied to four fields."""
    def power(values):
        centered = values - values.mean(axis=(-2, -1), keepdims=True)
        n = values.shape[-1]
        return np.abs(np.fft.fft2(centered)) ** 2 / (n * n / 12)

    def peak(p):
        return float(p.max() / p.sum())

    n = fields.shape[-1]
    p = power(fields).mean(axis=0)
    coord = np.fft.fftfreq(n) * n
    rings = np.rint(np.hypot(*np.meshgrid(coord, coord))).astype(int)
    anisotropy = []
    for k in range(4, n // 2 + 1):
        q = p[rings == k]
        m = q.mean()
        if m > 1e-12:
            anisotropy.append(10 * np.log10(max(q.var(ddof=1) / m ** 2, 1e-12)))
    mask = (fields < 0.5).astype(float)
    crop_mask = (crop128 < 0.5).astype(float)
    hann = np.outer(np.hanning(128), np.hanning(128))
    hann_mask = (crop_mask - crop_mask.mean(axis=(-2, -1), keepdims=True)) * hann
    return {'peak_value': peak(p), 'peak_mask': peak(power(mask).mean(axis=0)),
            'peak_mask128': peak(power(crop_mask).mean(axis=0)),
            'peak_mask128_hann': peak(power(hann_mask).mean(axis=0)),
            'ani_mean_db': float(np.mean(anisotropy)),
            'ani_median_db': float(np.median(anisotropy)),
            'ani_max_db': float(np.max(anisotropy))}


def run(root):
    source = root / 'analysis' / 'spatial' / 'noises.py'
    texture = root / 'textures' / 'fast' / 'gauss1-ema01-spatial.png'
    source_sha = hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
    texture_sha = hashlib.sha256(texture.read_bytes()).hexdigest()
    if source_sha != '75179d7bcc8ba8d7c60dad7c011754fd134bccd0f2c877ae3dbdc140f390fa95' or texture_sha != '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a':
        raise ValueError('Spatial sampler or FAST atlas differs from pinned revision')
    sys.path.insert(0, str(source.parent))
    import noises  # noqa: E402

    y, x = np.mgrid[1024:1280, 1024:1280]
    fast = noises.load_fast(slices=(0, 4, 8, 12))
    results = {}
    histogram = []
    for name in ('hsn', 'white', 'fast'):
        fields = []
        for i in range(4):
            field = noises.hsn(x, y, seed=i + 1) if name == 'hsn' else noises.white_pcg(x, y, seed=i + 1) if name == 'white' else noises.tile(fast[i])(x, y)
            fields.append(field)
            if name == 'hsn':
                counts = np.histogram(field, bins=256, range=(0, 1))[0]
                tile_counts = [np.histogram(field[y:y + 8, x:x + 8], bins=64, range=(0, 1))[0]
                               for y in range(0, 256, 8) for x in range(0, 256, 8)]
                histogram.append({'seed': i + 1, 'bins': 256, 'samples': int(field.size),
                                  'expected_per_bin': 256, 'min_count': int(counts.min()),
                                  'max_count': int(counts.max()),
                                  'uniform_256_bins': bool(np.all(counts == 256)),
                                  'tile_64_bins_all_once': bool(all(np.all(c == 1) for c in tile_counts))})
        fields = np.stack(fields)
        n = 128 if name == 'fast' else 256
        results[name] = metrics(fields[:, :n, :n], fields[:, :128, :128])
    return {'source_sha256': source_sha, 'fast_sha256': texture_sha,
            'protocol': 'D2 formulas from analysis/spatial/run_all.py; 4 rather than 8 fields; origin (1024,1024); HSN and PCG seeds 1-4; FAST one spatial atlas slices 0,4,8,12; FFT 256 for HSN/white and 128 for FAST; unquantized 24-bit HSN/white and 8-bit FAST bin centers; fixed atlas slices are correlated, not independent texture realizations',
            'hsn_histogram_8bit': histogram, 'results': results}


if __name__ == '__main__':
    print(json.dumps(run(pathlib.Path(sys.argv[1]).resolve()), indent=2))
