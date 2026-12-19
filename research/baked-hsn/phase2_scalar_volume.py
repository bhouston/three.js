"""CPU-only development scalar volume evaluator; no optimizer execution.

Usage: python phase2_scalar_volume.py HSN_CHECKOUT VOLUME_F32LE ROOT_1_TO_4 OUTPUT_JSON
"""
import hashlib
import json
import math
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

from candidate_flatfield import AGES, HERE, SEEDS, STARTS, normalized_hash, load_module, quantized_samples
from candidate_spectra import SIZE, WHITE_VARIANCE, decibels, low_power

THRESHOLDS = (.1, .25, 1 / math.pi, .5, 1 / math.sqrt(2), .75, .9)
WHITE_REFERENCE_SHA = '38217fe1b368a054d0604aa7b7646ee49041100cc22e7d6bcd2a62b3cec1d0ae'
AVAILABLE_THRESHOLD_FRAMES = (0, 1, 7, 24)
WHITE_PLUGIN_SHA = '476ee2845b9c02547bb77fac48242548b89ec17bd382229aa474613da2dac06f'


def decode_volume(raw):
    if len(raw) != 32 * SIZE * SIZE * 4:
        raise ValueError('Expected exactly 32 x 128 x 128 little-endian float32 values')
    volume = np.frombuffer(raw, dtype='<f4').reshape(32, SIZE, SIZE)
    if not np.isfinite(volume).all() or (volume < 0).any() or (volume >= 1).any():
        raise ValueError('Volume must contain finite values in [0,1)')
    return volume


def quantize(volume):
    values = np.asarray(volume, dtype=np.float64)
    if not np.isfinite(values).all() or (values < 0).any() or (values >= 1).any():
        raise ValueError('Values must be finite and in [0,1)')
    return (np.floor(values * 256) + .5) / 256


def white_reference(path, hsn):
    if normalized_hash(path) != WHITE_REFERENCE_SHA:
        raise ValueError('Threshold white reference differs from pinned development file')
    rows = json.loads(path.read_text(encoding='utf-8-sig'))['results']
    output = {}
    for frame in (0, 1, 7):
        selected = [r for r in rows if r['sampler'] == 'white' and r['frame'] == frame]
        if sorted(r['seed'] for r in selected) != list(SEEDS):
            raise ValueError('Expected four development white salts')
        powers = [r['low_mean_power'] for r in selected]
        if any(not math.isfinite(p) or p <= 0 for p in powers):
            raise ValueError('Invalid white reference power')
        output[frame] = sum(powers) / len(powers)
    plugin = HERE / 'candidate_white_plugin.py'
    if normalized_hash(plugin) != WHITE_PLUGIN_SHA:
        raise ValueError('White plugin differs from pinned version')
    sampler = load_module(plugin, 'phase2_white_sampler').make_sampler(pathlib.Path(hsn))
    y, x = np.mgrid[:SIZE, :SIZE]
    powers = [low_power(quantized_samples(sampler, 1, salt, x, y, 24)[0] < .5) / SIZE ** 2 for salt in SEEDS]
    output[24] = sum(powers) / len(powers)
    if not math.isfinite(output[24]) or output[24] <= 0:
        raise ValueError('Invalid frame 24 white reference')
    return output


def evaluate(raw, root, white):
    if isinstance(root, bool) or not isinstance(root, int) or root not in SEEDS:
        raise ValueError('Development root must be 1–4')
    volume = quantize(decode_volume(raw))
    if set(white) != set(AVAILABLE_THRESHOLD_FRAMES) or any(not math.isfinite(v) or v <= 0 for v in white.values()):
        raise ValueError('Invalid white spectrum references')
    rows = []
    for start in STARTS:
        for threshold in THRESHOLDS:
            acc = np.zeros((SIZE, SIZE), dtype=np.float64)
            weight = 0.0
            for age in range(1, 9):
                acc = .9 * acc + .1 * (volume[start + age - 1] < threshold)
                weight = .9 * weight + .1
                if age in AGES:
                    error = gaussian_filter(acc / weight - threshold, 1, mode='wrap', truncate=4)
                    rows.append({'start': start, 'age': age, 'threshold': threshold, 'mse': float(np.mean(error ** 2))})
    pooled = [{'start': start, 'age': age, 'rmse': math.sqrt(sum(r['mse'] for r in rows if r['start'] == start and r['age'] == age) / len(THRESHOLDS))} for start in STARTS for age in AGES]
    # Phase 1 pairs root labels 1–4 with starts 0/8/16/24 for scalar spectra.
    scalar_start = STARTS[root - 1]
    scalar = [{'frame': frame, 'low_frequency_db': decibels(low_power(volume[frame]), SIZE ** 2 * WHITE_VARIANCE)} for frame in range(scalar_start, scalar_start + 8)]
    threshold_spectra = []
    for frame in AVAILABLE_THRESHOLD_FRAMES:
        power = low_power(volume[frame] < .5) / SIZE ** 2
        threshold_spectra.append({'frame': frame, 'low_mean_power': power, 'white_reference_low_mean_power': white[frame], 'low_power_db_to_white': decibels(power, white[frame])})
    return {'scope': 'Development-only scalar 32-slice volume. No optimizer, second dimension, held-out inputs, or quality claim.',
            'root': root, 'volume_sha256': hashlib.sha256(raw).hexdigest(), 'threshold_rows': rows, 'pooled': pooled,
            'scalar_spectra_start': scalar_start, 'scalar_spectra': scalar, 'threshold_spectra': threshold_spectra,
            'phase1_threshold_frame_100_replaced_by': 24}


def main():
    if len(sys.argv) != 5:
        raise SystemExit(__doc__)
    hsn, volume, root, output = sys.argv[1:]
    result = evaluate(pathlib.Path(volume).read_bytes(), int(root), white_reference(HERE / 'development-spectra.json', hsn))
    with pathlib.Path(output).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
