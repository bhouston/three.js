"""Matched scalar spectral shape across development baselines.

Usage: python spectral_shape_matched.py HSN_CHECKOUT GSA_CHECKOUT STBN_ARCHIVE
"""
import contextlib
import hashlib
import io
import json
import pathlib
import runpy
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


def measure(power):
    """Historical ring metric and non-DC largest-bin share on an FFT power array."""
    n, m = power.shape
    if n != m or n % 2 or n < 8:
        raise ValueError('Expected an even square power spectrum')
    p = np.asarray(power, dtype=np.float64).copy()
    p[0, 0] = 0
    if not np.all(np.isfinite(p)) or np.min(p) < 0 or p.sum() <= 0:
        raise ValueError('Spectrum must have finite nonnegative non-DC power')
    freq = np.fft.fftfreq(n) * n
    ky, kx = np.meshgrid(freq, freq, indexing='ij')
    rings = np.rint(np.hypot(kx, ky)).astype(int)
    anisotropy = []
    for k in range(4, n // 2 + 1):
        q = p[rings == k]
        average = q.mean()
        if average > 1e-20:
            anisotropy.append(10 * np.log10(max(q.var(ddof=1) / average ** 2, 1e-12)))
    if not anisotropy:
        raise ValueError('Spectrum has no measured radial rings')
    return {'anisotropy_db': float(np.mean(anisotropy)), 'largest_bin_fraction': float(p.max() / p.sum())}


def power(field):
    field = np.asarray(field, dtype=np.float64)
    p = np.abs(np.fft.fft2(field - field.mean())) ** 2
    p[0, 0] = 0
    return p


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    # Reuse the existing asset validation and exactly the matched sampler playback.
    # run_path executes the reference comparison too; discard its JSON stdout.
    script = HERE / 'development_spectra.py'
    old_argv = sys.argv
    try:
        sys.argv = [str(script), *old_argv[1:]]
        with contextlib.redirect_stdout(io.StringIO()):
            reference = runpy.run_path(str(script))
    finally:
        sys.argv = old_argv
    sample = reference['sample']
    frames = (0, 1, 7, 100)
    rows = []
    ensembles = []
    for sampler in ('hsn', 'white', 'fast', 'stbn', 'vc_weyl', 'gsa'):
        seeds = (1, 2, 3, 4) if sampler in ('hsn', 'white') else (None,)
        for frame in frames:
            # Averaging four distinct seeds is only defined for HSN and white.
            # Fixed texture entries are individual periodograms, not an ensemble.
            powers = {'value': [], 'threshold_0.5': []}
            for seed in seeds:
                u = sample(sampler, seed, frame)
                for field_name, field in [('value', u), ('threshold_0.5', u < .5)]:
                    p = power(field)
                    powers[field_name].append(p)
                    rows.append({'sampler': sampler, 'seed': seed, 'frame': frame,
                                 'field': field_name, **measure(p)})
            if len(seeds) > 1:
                for field_name, ps in powers.items():
                    ensembles.append({'sampler': sampler, 'frame': frame, 'field': field_name,
                                      'seed_count': len(ps), **measure(np.mean(ps, axis=0))})
    print(json.dumps({'protocol': '128x128 matched 8-bit bin centers; periodic unwindowed FFT; DC removed; value and u<0.5 fields; individual periodograms for HSN/white seeds 1-4 and each fixed atlas, frames 0,1,7,100. Ensembles average four seed periodograms separately per frame for HSN and white only. Ring anisotropy averages 10log10(sample variance/mean power squared) on rounded integer frequency radii 4..64; peak is largest non-DC bin divided by total non-DC power. Seeds are distinct namespaces; fixed atlases and frames are not independent realizations.',
                      'source_script_sha256': hashlib.sha256(script.read_bytes().replace(b'\r\n', b'\n')).hexdigest(),
                      'results': rows, 'seed_ensembles': ensembles}, indent=2, allow_nan=False))


if __name__ == '__main__':
    main()
