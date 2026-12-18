"""Recompute committed development CPU results; optionally verify archived SSR metrics.

Usage: python regenerate.py HSN_CHECKOUT [SSR_CAPTURE_DIRECTORY|-] [STBN_ARCHIVE|-] [GSA_CHECKOUT]
The original HSN checkout and FAST textures are hash-checked by each experiment.
"""
import json
import math
import pathlib
import subprocess
import sys

here = pathlib.Path(__file__).resolve().parent
hsn = pathlib.Path(sys.argv[1]).resolve()
cases = [
    ('audit_baseline_assets.py', [str(hsn)], 'baseline-asset-audit.json'),
    ('reset_history.py', [str(hsn)], 'reset-history.json'),
    ('reset_history.py', [str(hsn), '--crossed'], 'reset-crossed.json'),
    ('scalar_spectrum.py', [str(hsn)], 'scalar-spectrum.json'),
    ('reproduce_spatial.py', [str(hsn)], 'spatial-reproduction.json'),
    ('box_thresholds.py', [str(hsn)], 'box-thresholds.json'),
    ('scalar_thresholds.py', [str(hsn)], 'scalar-thresholds.json'),
    ('filter_histories.py', [str(hsn)], 'filter-histories.json'),
    ('disk_warp_histories.py', [str(hsn)], 'disk-warp-histories.json'),
    ('spectral_shape.py', [str(hsn)], 'spectral-shape.json'),
    ('spectral_ensemble_dev.py', [str(hsn)], 'spectral-ensemble-dev.json'),
    ('temporal_spectrum_reproduction.py', [str(hsn)], 'temporal-spectrum-reproduction.json'),
    ('spatial_over_time_reproduction.py', [str(hsn)], 'spatial-over-time-reproduction.json'),
    ('two_value_convergence_reproduction.py', [str(hsn)], 'two-value-convergence-reproduction.json'),
    ('two_value_quantized.py', [str(hsn)], 'two-value-quantized.json'),
    ('two_value_filter_grid.py', [str(hsn)], 'two-value-filter-grid.json'),
    ('one_value_quantized.py', [str(hsn)], 'one-value-quantized.json'),
    ('vc_weyl_baseline.py', [str(hsn)], 'vc-weyl-baseline.json'),
]
has_ssr = len(sys.argv) > 2 and sys.argv[2] != '-'
if has_ssr:
    cases.append(('analyze_ssr.py', [str(pathlib.Path(sys.argv[2]).resolve())], 'ssr-results.json'))
has_stbn = len(sys.argv) > 3 and sys.argv[3] != '-'
if has_stbn:
    cases.append(('stbn_baseline.py', [str(hsn), str(pathlib.Path(sys.argv[3]).resolve())], 'stbn-baseline.json'))
if len(sys.argv) > 4:
    cases.append(('gsa_baseline.py', [str(hsn), str(pathlib.Path(sys.argv[4]).resolve())], 'gsa-baseline.json'))


def compare(actual, expected, location='root'):
    if isinstance(expected, dict):
        if not isinstance(actual, dict) or actual.keys() != expected.keys():
            raise AssertionError(f'{location}: keys differ')
        for key in expected:
            compare(actual[key], expected[key], f'{location}.{key}')
    elif isinstance(expected, list):
        if not isinstance(actual, list) or len(actual) != len(expected):
            raise AssertionError(f'{location}: length differs')
        for index, (a, b) in enumerate(zip(actual, expected)):
            compare(a, b, f'{location}[{index}]')
    elif isinstance(expected, (int, float)) and not isinstance(expected, bool):
        if not isinstance(actual, (int, float)) or not math.isclose(actual, expected, rel_tol=1e-9, abs_tol=1e-12):
            raise AssertionError(f'{location}: {actual} != {expected}')
    elif actual != expected:
        raise AssertionError(f'{location}: {actual} != {expected}')


for script, args, result in cases:
    process = subprocess.run([sys.executable, str(here / script), *args], check=True, capture_output=True, text=True, encoding='utf-8')
    actual = json.loads(process.stdout)
    expected = json.loads((here / result).read_text(encoding='utf-8-sig'))
    compare(actual, expected)
    print(f'PASS {result}')
if not has_ssr:
    print('SKIP SSR raw capture verification: no capture directory supplied')
if not has_stbn:
    print('SKIP STBN verification: no external archive supplied')
if len(sys.argv) <= 4:
    print('SKIP GSA verification: no external checkout supplied')
print('Scope: recorded development experiments only; no Phase 1 gate or paper completeness claim.')
