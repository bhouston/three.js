"""Prepared development-only evaluator of one periodic frame-zero uint32 mask.

The CLI is deliberately disabled until Phase 3 configuration review and freeze.
"""
import hashlib
import json
import math
import pathlib
import sys

import numpy as np
from scipy.ndimage import gaussian_filter

from candidate_flatfield import HERE, SEEDS, STARTS, AGES, load_module, normalized_hash, quantized_samples
from phase2_scalar_volume import THRESHOLDS

EXECUTION_ENABLED = False
SIZES = (64, 128)
FRAMES = (0, 1, 2, 3)
STEP = 0x9e3779b9
WHITE_VARIANCE = (1 - 1 / 256 ** 2) / 12
PINS = {'candidate_flatfield.py': 'f0aec4c07df5b023157f54b7c68da9225fd50b1ae44424236669aa0395b77cda',
        'candidate_spectra.py': '12736a97761839cb038834f2edb17537db51dc90ba6c8d6abfb585802db7ee2f',
        'phase2_scalar_volume.py': '17b23fc36276ef97e8fc0247498795aca3e21217dfe02ff13a2bb01f196ecab2',
        'candidate_white_plugin.py': '476ee2845b9c02547bb77fac48242548b89ec17bd382229aa474613da2dac06f',
        'steps.js': '5b74d969f427f975bc59e3be4adf30b19689abd2a4babb8fd5610160f4ed9d29',
        'phase3-phase-energy.mjs': '612e660faa5fcd3d6cf0253b36ceda7d00d274896ea9fdaadcc73fa5b0008128'}


def verify_pins(root=HERE):
    for name, expected in PINS.items():
        if normalized_hash(root / name) != expected:
            raise ValueError(f'Pinned reference differs: {name}')


def decode_mask(raw, size):
    if type(size) is not int or size not in SIZES or len(raw) != size * size * 4:
        raise ValueError('Expected 64² or 128² uint32 little-endian mask')
    return np.frombuffer(raw, dtype='<u4').reshape(size, size)


def playback(mask, frame):
    if type(frame) is not int or frame < 0 or frame > 0xffffffff:
        raise ValueError('Expected uint32 frame')
    return ((mask.astype(np.uint64) + ((frame * STEP) & 0xffffffff)) & 0xffffffff).astype(np.uint32)


def low_power(field):
    field = np.asarray(field, dtype=np.float64)
    if field.ndim != 2 or field.shape[0] not in SIZES or field.shape[1] != field.shape[0] or not np.isfinite(field).all():
        raise ValueError('Invalid periodic field')
    size = field.shape[0]
    freq = np.fft.fftfreq(size)
    fy, fx = np.meshgrid(freq, freq, indexing='ij')
    radial = np.hypot(fx, fy)
    band = (radial > 0) & (radial < .05)
    return float(np.mean(np.abs(np.fft.fft2(field))[band] ** 2))


def db(power, reference):
    if not math.isfinite(power) or power < 0 or not math.isfinite(reference) or reference <= 0:
        raise ValueError('Invalid spectrum power')
    return None if power == 0 else float(10 * math.log10(power / reference))


def white_power_reference(hsn, size):
    verify_pins()
    plugin = load_module(HERE / 'candidate_white_plugin.py', 'phase3_white_plugin')
    sampler = plugin.make_sampler(pathlib.Path(hsn))
    y, x = np.mgrid[:size, :size]
    references = {}
    for frame in FRAMES:
        powers = [low_power(quantized_samples(sampler, 1, salt, x, y, frame)[0] < .5) / size ** 2 for salt in SEEDS]
        references[frame] = sum(powers) / len(powers)
        if not math.isfinite(references[frame]) or references[frame] <= 0:
            raise ValueError('Invalid PCG white threshold reference')
    return references


def evaluate(raw, size, root, white):
    verify_pins()
    if type(root) is not int or root not in SEEDS:
        raise ValueError('Development root must be 1–4')
    if set(white) != set(FRAMES) or any(not math.isfinite(v) or v <= 0 for v in white.values()):
        raise ValueError('Invalid threshold white references')
    mask = decode_mask(raw, size)
    objective_rows, spectra = [], []
    for frame in FRAMES:
        values = playback(mask, frame)
        u24 = values >> 8
        samples = ((values >> 24).astype(np.float64) + .5) / 256
        for k in range(1, 8):
            threshold = k / 8
            field = (u24 < k * (2 ** 21)).astype(np.float64)
            blurred = gaussian_filter(field, 1, mode='wrap', truncate=4)
            objective_rows.append({'frame': frame, 'threshold': threshold, 'mse': float(np.mean((blurred - threshold) ** 2))})
        scalar_power = low_power(samples)
        binary_power = low_power(samples < .5) / size ** 2
        spectra.append({'frame': frame, 'scalar_low_mean_dft_power': scalar_power,
                        'scalar_low_db_to_discrete_white': db(scalar_power, size ** 2 * WHITE_VARIANCE),
                        'threshold_low_mean_power': binary_power, 'threshold_white_reference_power': white[frame],
                        'threshold_low_db_to_white': db(binary_power, white[frame])})
    rows = []
    for start in STARTS:
        frames = [((playback(mask, start + age) >> 24).astype(np.float64) + .5) / 256 for age in range(8)]
        for threshold in THRESHOLDS:
            accumulator = np.zeros((size, size), dtype=np.float64)
            weight = 0.
            for age in range(1, 9):
                accumulator = .9 * accumulator + .1 * (frames[age - 1] < threshold)
                weight = .9 * weight + .1
                if age in AGES:
                    error = gaussian_filter(accumulator / weight - threshold, 1, mode='wrap', truncate=4)
                    rows.append({'start': start, 'age': age, 'threshold': threshold, 'mse': float(np.mean(error ** 2))})
    pooled = [{'start': start, 'age': age,
               'rmse': math.sqrt(sum(r['mse'] for r in rows if r['start'] == start and r['age'] == age) / len(THRESHOLDS))} for start in STARTS for age in AGES]
    return {'schema': 'phase3-mask-metrics-v1', 'size': size, 'root': root, 'mask_sha256': hashlib.sha256(raw).hexdigest(),
            'objective_energy': sum(r['mse'] for r in objective_rows) / len(objective_rows),
            'objective_rows': objective_rows, 'scalar_reset_rows': rows, 'scalar_reset_pooled': pooled, 'spectra': spectra,
            'scope': 'Proposed development metrics; no invariant, device, timing, quality gate or provenance attestation.'}


def main():
    if not EXECUTION_ENABLED:
        raise SystemExit('Phase 3 quality evaluation is disabled pending gate freeze.')
    if len(sys.argv) != 6:
        raise SystemExit('Usage: python phase3_mask_quality.py HSN_CHECKOUT MASK_U32LE SIZE ROOT NEW_OUTPUT')
    hsn, mask, size, root, out = sys.argv[1:]
    verify_pins()
    result = evaluate(pathlib.Path(mask).read_bytes(), int(size), int(root), white_power_reference(hsn, int(size)))
    with pathlib.Path(out).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
