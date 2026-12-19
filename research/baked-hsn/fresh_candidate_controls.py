"""Fresh FAST/white development controls; no GPU, optimization or held-out roots.

Usage: python fresh_candidate_controls.py HSN_CHECKOUT NEW_OUTPUT_DIRECTORY
"""
import hashlib
import json
import pathlib
import platform
import subprocess
import sys
import time

import numpy as np
import scipy

from candidate_flatfield import HERE, normalized_hash
from candidate_baseline_equivalence import BASELINES, compare
from candidate_extra_baseline_checks import main as verify_extra
from candidate_filter_grid import evaluate as evaluate_grid
from candidate_spectra import evaluate as evaluate_spectra


def digest(path):
    return hashlib.sha256(path.read_bytes().replace(b'\r\n', b'\n')).hexdigest()


def create_output(path):
    path = pathlib.Path(path).resolve()
    path.mkdir(parents=False, exist_ok=False)
    return path


def run_json_stage(command, output):
    """Run one child, parse output before writing, and report wall time."""
    start = time.perf_counter()
    process = subprocess.run(command, capture_output=True, text=True, encoding='utf-8', check=True)
    data = json.loads(process.stdout)
    output.write_text(json.dumps(data, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    return data, time.perf_counter() - start


def main(root, output_path):
    start = time.perf_counter()
    root = pathlib.Path(root).resolve()
    output = create_output(output_path)
    stages = []
    scripts = ['candidate_flatfield.py', 'candidate_spectra.py', 'candidate_filter_grid.py',
               'candidate_baseline_equivalence.py', 'candidate_extra_baseline_checks.py',
               'candidate_fast_plugin.py', 'candidate_white_plugin.py', 'fresh_candidate_controls.py']
    input_hashes = {name: normalized_hash(HERE / name) for name in scripts}
    reference_paths = {name: HERE / name for name in BASELINES}
    for name, expected in BASELINES.items():
        if normalized_hash(reference_paths[name]) != expected:
            raise ValueError(f'Pinned flatfield reference differs: {name}')
    outputs = {}
    for kind in ('fast', 'white'):
        plugin = HERE / f'candidate_{kind}_plugin.py'
        for suffix, script in [('flatfield', 'candidate_flatfield.py'), ('spectra', 'candidate_spectra.py'), ('grid', 'candidate_filter_grid.py')]:
            path = output / f'{kind}-{suffix}.json'
            data, elapsed = run_json_stage([sys.executable, str(HERE / script), str(root), str(plugin)], path)
            outputs[f'{kind}-{suffix}'] = data
            stages.append({'name': f'{kind}-{suffix}', 'wall_seconds': elapsed, 'output': path.name, 'normalized_sha256': digest(path)})
    verify_start = time.perf_counter()
    white = json.loads(reference_paths['white-baseline.json'].read_text(encoding='utf-8-sig'))['results']
    fast = {str(d): json.loads(reference_paths[name].read_text(encoding='utf-8-sig')) for d, name in [(1, 'one-value-quantized.json'), (2, 'two-value-quantized.json')]}
    flat_checks = {kind: len(compare(outputs[f'{kind}-flatfield'], ref, kind)) for kind, ref in [('fast', fast), ('white', white)]}
    if flat_checks != {'fast': 40, 'white': 40}:
        raise ValueError('Unexpected flatfield equivalence count')
    stages.append({'name': 'flatfield-baseline-checks', 'wall_seconds': time.perf_counter() - verify_start, 'conditions': flat_checks})
    verify_start = time.perf_counter()
    for kind in ('fast', 'white'):
        plugin = HERE / f'candidate_{kind}_plugin.py'
        # Normalize Python tuples to JSON arrays before comparing to child output.
        replay_spectra = json.loads(json.dumps(evaluate_spectra(root, plugin), allow_nan=False))
        replay_grid = json.loads(json.dumps(evaluate_grid(root, plugin), allow_nan=False))
        if replay_spectra != outputs[f'{kind}-spectra'] or replay_grid != outputs[f'{kind}-grid']:
            raise ValueError(f'{kind} fresh spectrum or grid rerun differs')
    independent = verify_extra(root)
    check_path = output / 'spectrum-grid-baseline-checks.json'
    check_path.write_text(json.dumps(independent, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    stages.append({'name': 'spectrum-grid-recompute-and-checks', 'wall_seconds': time.perf_counter() - verify_start, 'output': check_path.name, 'normalized_sha256': digest(check_path)})
    manifest = {'scope': 'Fresh development FAST/PCG white flatfield, spectra and filter grid, CPU only; no held-out roots or scenes, GPU work, optimizer or Phase 2.',
                'sampling': 'FAST seed labels reuse one fixed atlas; white labels are PCG salts, not HSN root seeds. Windows are correlated.',
                'timing': 'Sequential wall time includes child interpreter startup, validation, computation, JSON serialization and output writes; overall also includes reference checking and validation reruns, excludes wrapper interpreter startup and final manifest serialization. Cache and concurrent work uncontrolled.',
                'duplicate_work': 'Flatfield outputs are checked directly against committed baseline metrics. Spectrum and grid outputs are first rerun and checked for exact equality; independent baseline checker then runs those evaluations again plus separate white formulas.',
                'python': platform.python_version(), 'numpy': np.__version__, 'scipy': scipy.__version__, 'platform': platform.platform(),
                'input_normalized_sha256': input_hashes, 'flatfield_reference_normalized_sha256': BASELINES,
                'stages': stages, 'overall_wall_seconds_before_manifest': time.perf_counter() - start}
    (output / 'manifest.json').write_text(json.dumps(manifest, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    return manifest


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1], sys.argv[2]), indent=2, allow_nan=False))
