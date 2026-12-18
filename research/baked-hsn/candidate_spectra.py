"""Candidate development scalar and threshold low-frequency spectra.

Usage: python candidate_spectra.py HSN_CHECKOUT PLUGIN.py [--check-hsn]
"""
import json
import pathlib
import sys

import numpy as np

from candidate_flatfield import HERE, SEEDS, load_module, normalized_hash, quantized_samples

SIZE = 128
WHITE_VARIANCE = (1 - 1 / 256 ** 2) / 12
SCALAR_STARTS = (0, 8, 16, 24)
THRESHOLD_FRAMES = (0, 1, 7, 100)


def low_power(field):
    """Unnormalized mean squared DFT magnitude on the existing radial band."""
    field = np.asarray(field, dtype=np.float64)
    if field.shape != (SIZE, SIZE) or not np.isfinite(field).all():
        raise ValueError('Expected one finite 128x128 field')
    freq = np.fft.fftfreq(SIZE) * SIZE
    ky, kx = np.meshgrid(freq, freq, indexing='ij')
    radius = np.hypot(kx, ky)
    band = (radius > 0) & (radius < .05 * SIZE)
    return float(np.mean(np.abs(np.fft.fft2(field))[band] ** 2))


def decibels(power, reference):
    if not np.isfinite(power) or power < 0 or not np.isfinite(reference) or reference <= 0:
        raise ValueError('Power must be nonnegative and reference positive')
    return None if power == 0 else float(10 * np.log10(power / reference))


def evaluate(root, plugin, check_hsn=False):
    root, plugin = pathlib.Path(root).resolve(), pathlib.Path(plugin).resolve()
    module = load_module(plugin, 'candidate_spectra_plugin')
    sampler = module.make_sampler(root)
    if not callable(sampler):
        raise ValueError('make_sampler must return a callable')
    scalar_ref_path = HERE / 'scalar-spectrum.json'
    threshold_ref_path = HERE / 'development-spectra.json'
    expected_hashes = {scalar_ref_path: '36467a2652b37fcc5900d58a9a7b20c0af4646f4319a2dbfcf78102be58208d0',
                       threshold_ref_path: '38217fe1b368a054d0604aa7b7646ee49041100cc22e7d6bcd2a62b3cec1d0ae'}
    if any(normalized_hash(path) != expected for path, expected in expected_hashes.items()):
        raise ValueError('Development spectrum reference differs from pinned output')
    scalar_ref = json.loads(scalar_ref_path.read_text(encoding='utf-8-sig'))
    threshold_ref = json.loads(threshold_ref_path.read_text(encoding='utf-8-sig'))
    white_rows = [r for r in threshold_ref['results'] if r['sampler'] == 'white']
    white = {}
    for frame in THRESHOLD_FRAMES:
        rows = [r for r in white_rows if r['frame'] == frame]
        if sorted(r['seed'] for r in rows) != list(SEEDS):
            raise ValueError('Expected four development white salt seeds per threshold frame')
        white[frame] = float(np.mean([r['low_mean_power'] for r in rows]))
    y, x = np.mgrid[:SIZE, :SIZE]
    scalar_results, threshold_results = [], []
    for seed, start in zip(SEEDS, SCALAR_STARTS):
        for frame in range(start, start + 8):
            field = quantized_samples(sampler, 1, seed, x, y, frame)[0].astype(np.float64)
            value = decibels(low_power(field), SIZE ** 2 * WHITE_VARIANCE)
            scalar_results.append({'root_seed': seed, 'start': start, 'frame': frame, 'low_frequency_db': value})
    for seed in SEEDS:
        for frame in THRESHOLD_FRAMES:
            field = quantized_samples(sampler, 1, seed, x, y, frame)[0]
            # Recorded threshold comparison stores DFT power divided by pixel count.
            p = low_power(field < .5) / SIZE ** 2
            threshold_results.append({'root_seed': seed, 'frame': frame, 'low_mean_power': p,
                                      'white_reference_low_mean_power': white[frame],
                                      'low_power_db_to_white': decibels(p, white[frame])})
    if check_hsn:
        for row in scalar_results:
            matches = [r for r in scalar_ref['results'] if r['sampler'] == 'hsn' and r['seed'] == row['root_seed'] and r['start'] == row['start'] and r['frame'] == row['frame']]
            if len(matches) != 1 or row['low_frequency_db'] != matches[0]['low_frequency_db']:
                raise ValueError(f'Scalar reference mismatch: {row}')
        for row in threshold_results:
            matches = [r for r in threshold_ref['results'] if r['sampler'] == 'hsn' and r['seed'] == row['root_seed'] and r['frame'] == row['frame']]
            if len(matches) != 1 or any(row[k] != matches[0][k] for k in ('low_mean_power', 'white_reference_low_mean_power', 'low_power_db_to_white')):
                raise ValueError(f'Threshold reference mismatch: {row}')
    return {'plugin_name': plugin.name, 'plugin_normalized_sha256': normalized_hash(plugin),
            'reference_json_normalized_sha256': {p.name: normalized_hash(p) for p in (scalar_ref_path, threshold_ref_path)},
            'protocol': '128x128 matched 8-bit bin centers; periodic, unwindowed DFT; radial 0 < frequency < .05 cycles/pixel (128 bins); null dB means exactly zero measured power. Scalar values use theoretical discrete-uniform variance, paired roots/starts and 8 successive frames. Threshold u<0.5 uses empirical same-frame white PCG salt seeds 1-4 from the committed fixed development reference, roots 1-4 crossed with frames 0,1,7,100. The two normalizations and samples are not interchangeable. Plugin transitive provenance must be separately validated.',
            'hsn_reference_checked': check_hsn,
            'scalar_results': scalar_results, 'threshold_results': threshold_results}


if __name__ == '__main__':
    if len(sys.argv) not in (3, 4) or (len(sys.argv) == 4 and sys.argv[3] != '--check-hsn'):
        raise SystemExit(__doc__)
    print(json.dumps(evaluate(sys.argv[1], sys.argv[2], len(sys.argv) == 4), indent=2, allow_nan=False))
