"""Verify FAST/white candidate spectra and filter-grid paths in development.

Usage: python candidate_extra_baseline_checks.py HSN_CHECKOUT
"""
import hashlib
import json
import pathlib
import sys

import numpy as np
from scipy.ndimage import convolve, gaussian_filter

from candidate_flatfield import HERE, SEEDS, STARTS, AGES, load_module, normalized_hash
from candidate_filter_grid import evaluate as evaluate_grid
from candidate_spectra import evaluate as evaluate_spectra

REFS = {
    'scalar-spectrum.json': '36467a2652b37fcc5900d58a9a7b20c0af4646f4319a2dbfcf78102be58208d0',
    'development-spectra.json': '38217fe1b368a054d0604aa7b7646ee49041100cc22e7d6bcd2a62b3cec1d0ae',
    'two-value-filter-grid.json': '15b9f5c2e587a2dbdf26f35ceb3c3b7a2cdbaabd1797cf36184396b5aa0e72f3',
}
NOISE_SHA = 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d'


def expected_white_grid(noise, seed, start):
    if seed not in SEEDS or start not in STARTS:
        raise ValueError('Only development salts and starts are allowed')
    y, x = np.mgrid[:128, :128]
    thresholds = [(a, b) for a in (.2, .4, .6, .8) for b in (.2, .4, .6, .8)]
    truth = np.array([a * b for a, b in thresholds])[:, None, None]
    kernel = np.outer([1, 2, 1], [1, 2, 1])[None] / 16
    acc = np.zeros((16, 128, 128), dtype=np.float64)
    weight = 0.
    output = {}
    for age in range(1, 9):
        u = noise.white(x, y, start + age - 1, 2, salt=seed)
        u = (np.floor(u * 256) + .5) / 256
        values = np.stack([(u[0] < a) & (u[1] < b) for a, b in thresholds])
        acc = .9 * acc + .1 * values
        weight = .9 * weight + .1
        if age in AGES:
            e = acc / weight - truth
            for name in ('gaussian1', 'gaussian2', 'binomial3'):
                filtered = convolve(e, kernel, mode='wrap') if name == 'binomial3' else gaussian_filter(e, (0, 1 if name == 'gaussian1' else 2, 1 if name == 'gaussian1' else 2), mode='wrap', truncate=4)
                mse = np.mean(filtered ** 2, axis=(1, 2))
                output[(age, name)] = {'mse_by_threshold': mse.tolist(), 'pooled_rmse': float(np.sqrt(np.mean(mse)))}
    return output


def expected_white_scalar(noise, seed, frame):
    if seed not in SEEDS or frame not in range(32):
        raise ValueError('Only development salts and scalar frames are allowed')
    y, x = np.mgrid[:128, :128]
    u = noise.white(x, y, frame, 1, salt=seed)[0]
    u = ((np.floor(u * 256) + .5) / 256).astype(np.float64)
    power = np.abs(np.fft.fft2(u)) ** 2
    k = np.fft.fftfreq(128) * 128
    radius = np.hypot(*np.meshgrid(k, k))
    band = (radius > 0) & (radius <= 0.1 * 128 / 2)
    variance = (1 - 1 / 256 ** 2) / 12
    return float(10 * np.log10(float(power[band].mean() / (128 ** 2 * variance))))


def verify_close(actual, expected, label):
    if not np.allclose(np.asarray(actual), np.asarray(expected), rtol=1e-12, atol=1e-15):
        raise ValueError(f'Mismatch: {label}')


def main(root):
    root = pathlib.Path(root).resolve()
    source = root / 'analysis/temporal/noises.py'
    if hashlib.sha256(source.read_bytes().replace(b'\r\n', b'\n')).hexdigest() != NOISE_SHA:
        raise ValueError('Pinned white source differs')
    noise = load_module(source, 'independent_white_for_candidate_checks')
    reference = {}
    for name, expected in REFS.items():
        path = HERE / name
        if normalized_hash(path) != expected:
            raise ValueError(f'Pinned reference differs: {name}')
        reference[name] = json.loads(path.read_text(encoding='utf-8-sig'))
    results = {}
    for kind in ('fast', 'white'):
        plugin = HERE / f'candidate_{kind}_plugin.py'
        spectra = evaluate_spectra(root, plugin)
        grid = evaluate_grid(root, plugin)
        if len(spectra['scalar_results']) != 32 or len(spectra['threshold_results']) != 16 or len(grid['results']) != 192:
            raise ValueError('Unexpected candidate output coverage')
        for row in spectra['scalar_results']:
            if kind == 'fast':
                old = [r for r in reference['scalar-spectrum.json']['results'] if r['sampler'] == 'fast' and r['seed'] == row['root_seed'] and r['start'] == row['start'] and r['frame'] == row['frame']]
                if len(old) != 1:
                    raise ValueError('FAST scalar condition missing')
                expected = old[0]['low_frequency_db']
            else:
                expected = expected_white_scalar(noise, row['root_seed'], row['frame'])
            verify_close(row['low_frequency_db'], expected, f'{kind} scalar {row}')
        for row in spectra['threshold_results']:
            old = [r for r in reference['development-spectra.json']['results'] if r['sampler'] == kind and r['frame'] == row['frame'] and r['seed'] == (row['root_seed'] if kind == 'white' else None)]
            if len(old) != 1:
                raise ValueError('Threshold spectrum condition missing')
            for key in ('low_mean_power', 'white_reference_low_mean_power', 'low_power_db_to_white'):
                verify_close(row[key], old[0][key], f'{kind} threshold {key}')
        white_grid = {(seed, start): expected_white_grid(noise, seed, start) for seed in SEEDS for start in STARTS} if kind == 'white' else {}
        for row in grid['results']:
            if kind == 'fast':
                matches = [r for r in reference['two-value-filter-grid.json']['results'] if r['sampler'] == 'fast' and r['start'] == row['start'] and r['frames'] == row['frames'] and r['filter'] == row['filter']]
                if len(matches) != 1:
                    raise ValueError('FAST grid condition missing')
                expected = matches[0]
            else:
                expected = white_grid[(row['root_seed'], row['start'])][(row['frames'], row['filter'])]
            for key in ('mse_by_threshold', 'pooled_rmse'):
                verify_close(row[key], expected[key], f'{kind} grid {key}')
        results[kind] = {'plugin_normalized_sha256': normalized_hash(plugin), 'scalar_spectrum_conditions': len(spectra['scalar_results']),
                         'threshold_spectrum_conditions': len(spectra['threshold_results']), 'filter_grid_conditions': len(grid['results'])}
    return {'reference_json_normalized_sha256': REFS, 'noise_source_normalized_sha256': NOISE_SHA,
            'protocol': 'Development roots/salts 1–4 only. FAST ignores seed label and uses one fixed atlas. Scalar and threshold spectra use respective existing candidate protocols; FAST grid and both threshold spectra compare against pinned committed results. White grid and white scalar spectrum independently recompute from pinned white sampler with same filters, dimensions, quantization, seeds and windows; no previous white result claimed.',
            'results': results}


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1]), indent=2, allow_nan=False))
