"""Historical spatial D1 development subset and fixed FAST row.

Usage: python spatial_d1_development.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

CUTS = (1 / 32, 1 / 16, 1 / 8, 1 / 4)


def metrics(fields):
    fields = np.asarray(fields)
    if fields.ndim != 3 or fields.shape[1] != fields.shape[2] or fields.shape[1] not in (128, 256):
        raise ValueError('Expected square 128 or 256 pixel fields')
    n = fields.shape[1]
    centered = fields - fields.mean(axis=(-2, -1), keepdims=True)
    p = (np.abs(np.fft.fft2(centered)) ** 2 / (n * n / 12)).mean(0)
    total = p.sum()
    if total <= 0 or not np.isfinite(total):
        raise ValueError('Field has no finite non-DC power')
    k = np.fft.fftfreq(n) * n
    radius = np.hypot(*np.meshgrid(k, k))
    low, white, ratio = {}, {}, {}
    for cut in CUTS:
        band = (radius > 0) & (radius < cut * n)
        key = str(cut)
        low[key] = float(p[band].sum() / total)
        white[key] = float(band.sum() / (n * n - 1))
        ratio[key] = low[key] / white[key]
    return {'low': low, 'low_white': white, 'ratio': ratio}


def main(root):
    root = pathlib.Path(root).resolve()
    files = {
        'analysis/spatial/run_all.py': '20f32a04ca6e27000cdcab41a63ef3fab32654b19d69d21db0e0e99045f562b8',
        'analysis/spatial/noises.py': '75179d7bcc8ba8d7c60dad7c011754fd134bccd0f2c877ae3dbdc140f390fa95',
        'analysis/spatial/vnc.py': 'cddc707a221be761c763f18b0ae98e321142ab4e5f4c5199288b8bed4c15b981',
        'results/spatial/results.json': 'edcc72823149a76ef6bd36da136c3f6267b6dc80d77106122bb090f9375ecbe9',
        'textures/fast/gauss1-ema01-spatial.png': '43a02d620006aee446f0477a47695729fa0efccdf9f69bb4ca14d4a9f8a9ff3a',
    }
    for filename, expected in files.items():
        data = (root / filename).read_bytes()
        if filename.endswith(('.py', '.json')):
            data = data.replace(b'\r\n', b'\n')
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'Input differs: {filename}')
    sys.path.insert(0, str(root / 'analysis/spatial'))
    import run_all as original  # noqa: E402

    results, formula_differences = {}, {}
    for name in ('hsn', 'white', 'fast'):
        count, n = (8, 128) if name == 'fast' else (4, 256)
        # Explicit count=4 prevents original.fields from evaluating reserved roots 5–8.
        fields = original.fields(name, count=count)[:, original.PAD:original.PAD + n, original.PAD:original.PAD + n]
        actual = metrics(fields)
        p = original.power(fields).mean(0)
        radius = original.radius(n)
        formula_differences[name] = 0.
        for cut in original.CUTS:
            band = (radius > 0) & (radius < cut * n)
            key = str(cut)
            low = float(p[band].sum() / p.sum())
            white = float(band.sum() / (n * n - 1))
            for a, b in [(actual['low'][key], low), (actual['low_white'][key], white)]:
                formula_differences[name] = max(formula_differences[name], abs(a - b))
                if a != b:
                    raise AssertionError(f'Original formula mismatch: {name} {key}')
        results[name] = actual
    # Only FAST uses the full original eight fixed-atlas slices. No HSN/white archival
    # aggregate is read or compared, because it includes held-out seed labels 5–8.
    archive = json.loads((root / 'results/spatial/results.json').read_text(encoding='utf-8'))['fast']['spec']
    for key in ('low', 'low_white'):
        for cut in archive[key]:
            if not np.isclose(results['fast'][key][cut], archive[key][cut], rtol=1e-12, atol=1e-15):
                raise AssertionError(f'FAST archival mismatch: {key} {cut}')
    return {'input_sha256': files, 'formula_max_absolute_difference': formula_differences,
            'protocol': 'Original D1 value-field mean periodogram, remove DC; four HSN/PCG fields seeds 1-4 at origin (1024,1024), 256²; eight fixed FAST spatial atlas slices 0,4,..28, 128² native period; cuts 1/32,1/16,1/8,1/4 cycles/pixel with strict radius. Low fraction divided by ideal discrete white-bin fraction. HSN/PCG historical 24-bit; FAST 8-bit.',
            'fast_archive_checked': True, 'hsn_white_eight_seed_archive_compared': False, 'results': results}


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1]), indent=2, allow_nan=False))
