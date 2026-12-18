"""Recompute committed development CPU results; optionally verify archived SSR metrics.

Usage: python regenerate.py HSN_CHECKOUT [SSR_CAPTURE_DIRECTORY|-] [STBN_ARCHIVE|-] [GSA_CHECKOUT|-] [SSR_REFERENCE_4096_DIRECTORY]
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
    ('spatial_threshold_sweep.py', [str(hsn)], 'spatial-threshold-sweep.json'),
    ('spatial_window_reproduction.py', [str(hsn), 'fast'], 'spatial-window-fast.json'),
    ('spatial_window_reproduction.py', [str(hsn), 'ign'], 'spatial-window-ign.json'),
    ('spatial_window_reproduction.py', [str(hsn), 'r2'], 'spatial-window-r2.json'),
    ('spatial_window_reproduction.py', [str(hsn), 'bayer'], 'spatial-window-bayer.json'),
    ('box_thresholds.py', [str(hsn)], 'box-thresholds.json'),
    ('x1_reproduction.py', [str(hsn), 'standard'], 'x1-standard.json'),
    ('x1_reproduction.py', [str(hsn), 'bitrev'], 'x1-bitrev.json'),
    ('x1_reproduction.py', [str(hsn), 'white'], 'x1-white.json'),
    ('x1_reproduction.py', [str(hsn), 'fast'], 'x1-fast.json'),
    ('temporal_x4_reproduction.py', [str(hsn)], 'temporal-x4-reproduction.json'),
    ('temporal_x5_reproduction.py', [str(hsn)], 'temporal-x5-reproduction.json'),
    ('temporal_c_two_reproduction.py', [str(hsn), 'hsn'], 'temporal-c-two-hsn.json'),
    ('temporal_c_two_reproduction.py', [str(hsn), 'white'], 'temporal-c-two-white.json'),
    ('temporal_c_two_reproduction.py', [str(hsn), 'fast'], 'temporal-c-two-fast.json'),
    ('temporal_c_four_reproduction.py', [str(hsn), 'hsn'], 'temporal-c-four-hsn.json'),
    ('temporal_c_four_reproduction.py', [str(hsn), 'white'], 'temporal-c-four-white.json'),
    ('temporal_c_four_reproduction.py', [str(hsn), 'fast'], 'temporal-c-four-fast.json'),
    ('temporal_g_reproduction.py', [str(hsn), 'hsn'], 'temporal-g-hsn.json'),
    ('temporal_g_reproduction.py', [str(hsn), 'white'], 'temporal-g-white.json'),
    ('temporal_g_reproduction.py', [str(hsn), 'fast'], 'temporal-g-fast.json'),
    ('scalar_thresholds.py', [str(hsn)], 'scalar-thresholds.json'),
    ('filter_histories.py', [str(hsn)], 'filter-histories.json'),
    ('disk_warp_histories.py', [str(hsn)], 'disk-warp-histories.json'),
    ('spectral_shape.py', [str(hsn)], 'spectral-shape.json'),
    ('spectral_ensemble_dev.py', [str(hsn)], 'spectral-ensemble-dev.json'),
    ('fast_spatial_d2.py', [str(hsn)], 'fast-spatial-d2.json'),
    ('spatial_d1_development.py', [str(hsn)], 'spatial-d1-development.json'),
    ('temporal_spectrum_reproduction.py', [str(hsn)], 'temporal-spectrum-reproduction.json'),
    ('spatial_over_time_reproduction.py', [str(hsn)], 'spatial-over-time-reproduction.json'),
    ('two_value_convergence_reproduction.py', [str(hsn)], 'two-value-convergence-reproduction.json'),
    ('one_value_convergence_reproduction.py', [str(hsn)], 'one-value-convergence-reproduction.json'),
    ('four_value_convergence_reproduction.py', [str(hsn)], 'four-value-convergence-reproduction.json'),
    ('steady_ema_reproduction.py', [str(hsn), 'hsn'], 'steady-ema-hsn.json'),
    ('steady_ema_reproduction.py', [str(hsn), 'white'], 'steady-ema-white.json'),
    ('steady_ema_reproduction.py', [str(hsn), 'fast'], 'steady-ema-fast.json'),
    ('steady_ema_two_value_reproduction.py', [str(hsn), 'hsn'], 'steady-ema-two-value-hsn.json'),
    ('steady_ema_two_value_reproduction.py', [str(hsn), 'white'], 'steady-ema-two-value-white.json'),
    ('steady_ema_two_value_reproduction.py', [str(hsn), 'fast'], 'steady-ema-two-value-fast.json'),
    ('steady_ema_four_reproduction.py', [str(hsn), 'hsn'], 'steady-ema-four-hsn.json'),
    ('steady_ema_four_reproduction.py', [str(hsn), 'white'], 'steady-ema-four-white.json'),
    ('steady_ema_four_reproduction.py', [str(hsn), 'fast'], 'steady-ema-four-fast.json'),
    ('box_history_reproduction.py', [str(hsn), 'hsn'], 'box-history-hsn.json'),
    ('box_history_reproduction.py', [str(hsn), 'white'], 'box-history-white.json'),
    ('box_history_reproduction.py', [str(hsn), 'fast'], 'box-history-fast.json'),
    ('box_history_two_reproduction.py', [str(hsn), 'hsn'], 'box-history-two-hsn.json'),
    ('box_history_two_reproduction.py', [str(hsn), 'white'], 'box-history-two-white.json'),
    ('box_history_two_reproduction.py', [str(hsn), 'fast'], 'box-history-two-fast.json'),
    ('box_history_four_value_reproduction.py', [str(hsn), 'hsn'], 'box-history-four-value-hsn.json'),
    ('box_history_four_value_reproduction.py', [str(hsn), 'white'], 'box-history-four-value-white.json'),
    ('box_history_four_value_reproduction.py', [str(hsn), 'fast'], 'box-history-four-value-fast.json'),
    ('temporal_stability_reproduction.py', [str(hsn)], 'temporal-stability-reproduction.json'),
    ('two_value_quantized.py', [str(hsn)], 'two-value-quantized.json'),
    ('two_value_filter_grid.py', [str(hsn)], 'two-value-filter-grid.json'),
    ('one_value_quantized.py', [str(hsn)], 'one-value-quantized.json'),
    ('vc_weyl_baseline.py', [str(hsn)], 'vc-weyl-baseline.json'),
    ('white_baseline.py', [str(hsn)], 'white-baseline.json'),
    ('ign_baseline.py', [str(hsn)], 'ign-baseline.json'),
    ('cprks_baseline.py', [str(hsn)], 'cprks-baseline.json'),
    ('edge_filter_baseline.py', [str(hsn)], 'edge-filter-baseline.json'),
    ('pair_dependence.py', [str(hsn)], 'pair-dependence.json'),
    ('candidate_flatfield.py', [str(hsn), str(here / 'candidate_hsn_plugin.py'), '--check-hsn'], 'candidate-hsn-equivalence.json'),
    ('candidate_spectra.py', [str(hsn), str(here / 'candidate_hsn_plugin.py'), '--check-hsn'], 'candidate-hsn-spectra.json'),
    ('candidate_filter_grid.py', [str(hsn), str(here / 'candidate_hsn_plugin.py'), '--check-hsn'], 'candidate-hsn-filter-grid.json'),
    ('sobol_temporal_reference.py', [str(hsn)], 'sobol-temporal-reference.json'),
]
has_ssr = len(sys.argv) > 2 and sys.argv[2] != '-'
if has_ssr:
    cases.append(('analyze_ssr.py', [str(pathlib.Path(sys.argv[2]).resolve())], 'ssr-results.json'))
has_stbn = len(sys.argv) > 3 and sys.argv[3] != '-'
if has_stbn:
    cases.append(('stbn_baseline.py', [str(hsn), str(pathlib.Path(sys.argv[3]).resolve())], 'stbn-baseline.json'))
has_gsa = len(sys.argv) > 4 and sys.argv[4] != '-'
if has_gsa:
    cases.append(('gsa_baseline.py', [str(hsn), str(pathlib.Path(sys.argv[4]).resolve())], 'gsa-baseline.json'))
if has_stbn and has_gsa:
    cases.append(('development_spectra.py', [str(hsn), str(pathlib.Path(sys.argv[4]).resolve()), str(pathlib.Path(sys.argv[3]).resolve())], 'development-spectra.json'))
    cases.append(('spectral_shape_matched.py', [str(hsn), str(pathlib.Path(sys.argv[4]).resolve()), str(pathlib.Path(sys.argv[3]).resolve())], 'spectral-shape-matched.json'))
if len(sys.argv) > 5:
    if not has_ssr:
        raise ValueError('The 4096-frame reference comparison also requires the original SSR captures')
    cases.append(('ssr_reference_check.py', [str(pathlib.Path(sys.argv[2]).resolve()), str(pathlib.Path(sys.argv[5]).resolve())], 'ssr-reference-4096.json'))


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
if not has_gsa:
    print('SKIP GSA verification: no external checkout supplied')
if not (has_stbn and has_gsa):
    print('SKIP multi-sampler spectrum verification: STBN and GSA inputs are both required')
print('Scope: recorded development experiments only; no Phase 1 gate or paper completeness claim.')
