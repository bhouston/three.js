"""Validate numeric headline ratios against committed original-protocol outputs.

Usage: python headline_claim_check.py [RESULT_DIRECTORY]
This is a cached evidence audit, not a fresh reproduction or readiness decision.
"""
import hashlib
import json
import math
from pathlib import Path
import sys

HERE = Path(__file__).resolve().parent
FILES = {
    'scalar_hsn': 'box-history-hsn.json', 'scalar_fast': 'box-history-fast.json',
    'pair_hsn': 'box-history-two-hsn.json', 'pair_fast': 'box-history-two-fast.json',
    'ema_hsn': 'steady-ema-two-value-hsn.json', 'ema_fast': 'steady-ema-two-value-fast.json',
    'spatial': 'spatial-reproduction.json', 'convergence': 'two-value-convergence-reproduction.json',
}


def checked(value, name):
    if not isinstance(value, (int, float)) or isinstance(value, bool) or not math.isfinite(value) or value <= 0:
        raise ValueError(f'{name} must be a finite positive number')
    return float(value)


def within(value, reference, name, tolerance=.02):
    value, reference = checked(value, name), checked(reference, name + ' reference')
    difference = value / reference - 1
    if abs(difference) > tolerance:
        raise ValueError(f'{name}: {difference:.3%} outside {tolerance:.1%}')
    return {'value': value, 'reference': reference, 'relative_difference': difference}


def analyze(inputs):
    for key in ('scalar_hsn', 'scalar_fast', 'pair_hsn', 'pair_fast', 'ema_hsn', 'ema_fast'):
        row = inputs[key]
        error = row['max_absolute_difference']
        if row['sampler'] != key.split('_')[-1] or not isinstance(error, (int, float)) or not math.isfinite(error) or error < 0 or error > 1e-14:
            raise ValueError(f'{key}: unexpected sampler or failed original replay')
    scalar_hsn = checked(inputs['scalar_hsn']['agg']['step']['box1/gauss1'], 'scalar hsn')
    scalar_fast = checked(inputs['scalar_fast']['agg']['step']['box1/gauss1'], 'scalar fast')
    pair_hsn = checked(inputs['pair_hsn']['agg']['all']['box1/gauss1'], 'pair hsn')
    pair_fast = checked(inputs['pair_fast']['agg']['all']['box1/gauss1'], 'pair fast')
    ema_hsn = checked(inputs['ema_hsn']['agg']['all']['ema0.1/gauss1'], 'EMA hsn')
    ema_fast = checked(inputs['ema_fast']['agg']['all']['ema0.1/gauss1'], 'EMA fast')
    spatial = inputs['spatial']['results']
    hsn = checked(spatial['hsn']['pooled_rmse'], 'spatial hsn')
    white = checked(spatial['white']['pooled_rmse'], 'spatial white')
    fast = checked(spatial['fast']['pooled_rmse'], 'spatial fast')
    convergence = inputs['convergence']['historical']
    ch = checked(convergence['hsn']['curve']['all'][8], 'convergence hsn')
    cf = checked(convergence['fast']['curve']['all'][8], 'convergence fast')
    return {
        'single_frame_scalar_percent': within(100 * (scalar_hsn / scalar_fast - 1), 34, 'scalar percent'),
        'single_frame_two_value_percent': within(100 * (pair_hsn / pair_fast - 1), 56, 'two-value percent'),
        'steady_ema_two_value_hsn_x1000': within(ema_hsn * 1000, 14.2, 'EMA HSN'),
        'steady_ema_two_value_fast_x1000': within(ema_fast * 1000, 11.4, 'EMA FAST'),
        'spatial_threshold_hsn_vs_white': within(hsn / white, .62, 'spatial HSN/white'),
        'spatial_threshold_fast_vs_white': within(fast / white, .38, 'spatial FAST/white'),
        'two_value_256_fast_over_hsn': within(cf / ch, 1.9, '256-frame FAST/HSN'),
    }


def main(directory):
    inputs, hashes = {}, {}
    for key, name in FILES.items():
        raw = (directory / name).read_bytes()
        hashes[name] = hashlib.sha256(raw).hexdigest()
        inputs[key] = json.loads(raw.decode('utf-8-sig'))
    return {'scope': 'cached historical numerical subset only; no new reproduction, fresh candidate, complete gate, parity or Phase 2 result',
            'inputs_sha256': hashes, 'claims': analyze(inputs),
            'unresolved': ['historical eight-seed spatial HSN/white rows are held out',
                           'historical GPU rows changed clock, reference and hardware',
                           'fresh complete readiness workflow and bound reference provenance',
                           'Phase 2 equal-budget protocol and adapters are not frozen or validated']}


if __name__ == '__main__':
    if len(sys.argv) > 2:
        raise SystemExit('Expected optional RESULT_DIRECTORY')
    print(json.dumps(main(Path(sys.argv[1]) if len(sys.argv) == 2 else HERE), indent=2, allow_nan=False))
