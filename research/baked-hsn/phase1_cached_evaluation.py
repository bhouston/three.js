"""Time the recorded development CPU replay and cached SSR analysis, not GPU recapture.

Usage: python phase1_cached_evaluation.py HSN SSR_RAW STBN_ZIP GSA SSR_REF_4096_RAW
The underlying generator hashes its pinned assets and compares every generated JSON.
"""
import json
import pathlib
import platform
import subprocess
import sys
import time


def main(args):
    if len(args) != 5 or any(value == '-' for value in args):
        raise ValueError('Supply HSN, SSR raw, STBN zip, GSA, and 4096-frame SSR reference raw paths; no skips')
    script = pathlib.Path(__file__).resolve().parent / 'regenerate.py'
    start = time.perf_counter()
    result = subprocess.run([sys.executable, str(script), *args], capture_output=True, text=True, encoding='utf-8')
    elapsed = time.perf_counter() - start
    if result.returncode:
        raise RuntimeError(f'Cached development evaluation failed:\n{result.stdout}\n{result.stderr}')
    lines = result.stdout.splitlines()
    if any(line.startswith('SKIP ') for line in lines):
        raise RuntimeError('Cached evaluation skipped required input')
    passed = [line.removeprefix('PASS ') for line in lines if line.startswith('PASS ')]
    if len(passed) != 36 or len(set(passed)) != 36:
        raise RuntimeError(f'Expected 36 recorded results, got {len(passed)}')
    return {'scope': 'development CPU recomputation and cached SSR capture reanalysis; no GPU recapture',
            'python': platform.python_version(), 'platform': platform.platform(), 'wall_seconds': elapsed,
            'verified_result_count': len(passed), 'verified_results': passed,
            'all_tier_a_metrics_covered': False, 'phase_1_gate_passed': False}


if __name__ == '__main__':
    print(json.dumps(main(sys.argv[1:]), indent=2, allow_nan=False))
