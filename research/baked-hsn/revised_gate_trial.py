"""One revised-gate development trial: HSN CPU proxy, CPU controls, bound HSN and FAST SSR.

Usage: python revised_gate_trial.py HSN_CHECKOUT TREE CHROME BOUND_MANIFEST DIR1 DIR2 DIR3 DIR4 NEW_OUTPUT
"""
import hashlib
import json
import math
import pathlib
import platform
import subprocess
import sys
import time

from candidate_flatfield import HERE, SEEDS, STARTS, AGES, normalized_hash
from candidate_filter_grid import FILTERS


def file_sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def parse_output(raw):
    return json.loads(raw)


def write_json(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def check_hsn(stage, obj):
    if obj.get('hsn_reference_checked') is not True:
        raise ValueError(f'{stage}: HSN reference was not checked')
    if stage == 'flatfield':
        prefixes = [(r['dimensions'], r['root_seed']) for r in obj['prefix_results']]
        resets = [(r['dimensions'], r['root_seed'], r['start']) for r in obj['results']]
        expected_prefixes = {(d, s) for d in (1, 2) for s in SEEDS}
        expected_resets = {(d, s, st) for d in (1, 2) for s in SEEDS for st in STARTS}
        if len(prefixes) != len(expected_prefixes) or set(prefixes) != expected_prefixes or len(resets) != len(expected_resets) or set(resets) != expected_resets:
            raise ValueError('HSN flatfield condition coverage differs')
    elif stage == 'spectra':
        scalar = [(r['root_seed'], r['start'], r['frame']) for r in obj['scalar_results']]
        expected_scalar = {(seed, start, frame) for seed, start in zip(SEEDS, STARTS) for frame in range(start, start + 8)}
        threshold = [(r['root_seed'], r['frame']) for r in obj['threshold_results']]
        expected_threshold = {(seed, frame) for seed in SEEDS for frame in (0, 1, 7, 100)}
        if len(scalar) != len(expected_scalar) or set(scalar) != expected_scalar or len(threshold) != len(expected_threshold) or set(threshold) != expected_threshold:
            raise ValueError('HSN spectrum condition coverage differs')
    elif stage == 'grid':
        rows = [(r['root_seed'], r['start'], r['frames'], r['filter']) for r in obj['results']]
        expected = {(seed, start, age, fl) for seed in SEEDS for start in STARTS for age in AGES for fl in FILTERS}
        if len(rows) != len(expected) or set(rows) != expected:
            raise ValueError('HSN grid condition coverage differs')
    else:
        raise ValueError('Unknown HSN stage')


def check_controls(output):
    manifest_path = output / 'manifest.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    expected = {'fast-flatfield', 'fast-spectra', 'fast-grid', 'white-flatfield', 'white-spectra', 'white-grid',
                'flatfield-baseline-checks', 'spectrum-grid-recompute-and-checks'}
    stages = manifest['stages']
    names = [r['name'] for r in stages]
    if len(names) != len(expected) or set(names) != expected:
        raise ValueError('FAST/white control stage coverage differs')
    for row in stages:
        if 'output' in row:
            name = row['output']
            if pathlib.PurePath(name).name != name or normalized_hash(output / name) != row['normalized_sha256']:
                raise ValueError('FAST/white control output hash differs')
        if row['name'] == 'flatfield-baseline-checks' and row.get('conditions') != {'fast': 40, 'white': 40}:
            raise ValueError('FAST/white baseline checks incomplete')
    return manifest


def inventory_inputs(hsn, tree, manifest_path, bound_dirs, pinned_manifest, scripts_dir):
    """Hash frozen reference, declared scene sources, runner assets and evaluator inputs."""
    if len(bound_dirs) != 4 or file_sha(manifest_path) != file_sha(pinned_manifest):
        raise ValueError('Bound reference manifest differs from the pinned manifest')
    manifest = json.loads(manifest_path.read_text(encoding='utf-8-sig'))
    if manifest.get('schema') != 'renderer-bound-ssr-reference-v1':
        raise ValueError('Unexpected reference manifest schema')
    files = {}
    for seed, root in enumerate(bound_dirs, 1):
        for suffix in ('.json', '_mean.f32', '_last.f32'):
            name = f'white_4096_s{seed}{suffix}'
            expected = manifest['files'][name]
            path = root / name
            data = path.read_bytes()
            actual = hashlib.sha256(data).hexdigest()
            if actual != expected['sha256'] or len(data) != expected['bytes']:
                raise ValueError(f'Reference file differs: {name}')
            files[name] = actual
    if len(manifest['files']) != len(files):
        raise ValueError('Unexpected reference file inventory')
    sources = {}
    for name, expected in manifest['checked_source_sha256'].items():
        relative = pathlib.PurePosixPath(name)
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('Unsafe source path')
        actual = file_sha(tree.joinpath(*relative.parts))
        if actual != expected:
            raise ValueError(f'SSR source differs: {name}')
        sources[name] = actual
    assets = {}
    for name, item in manifest['checked_runner_assets'].items():
        relative = pathlib.PurePosixPath(item['path'])
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('Unsafe asset path')
        path = tree.joinpath(*relative.parts)
        actual = normalized_hash(path) if item['normalizedLineEndings'] else file_sha(path)
        if actual != item['sha256']:
            raise ValueError(f'SSR runner asset differs: {name}')
        assets[name] = actual
    required = {
        'analysis/temporal/noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d',
        'analysis/temporal/integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348',
    }
    hsn_sources = {name: normalized_hash(hsn / name) for name in required}
    if hsn_sources != required:
        raise ValueError('HSN source differs from pinned development version')
    scripts = ['revised_gate_trial.py', 'candidate_hsn_plugin.py', 'candidate_flatfield.py',
               'candidate_spectra.py', 'candidate_filter_grid.py', 'fresh_candidate_controls.py',
               'capture_ssr_candidate.py', 'run_ssr.mjs']
    script_hashes = {name: normalized_hash(scripts_dir / name) for name in scripts}
    return {'manifest_sha256': file_sha(manifest_path), 'reference_file_sha256': files,
            'ssr_source_sha256': sources, 'runner_asset_sha256': assets,
            'hsn_source_normalized_sha256': hsn_sources, 'script_normalized_sha256': script_hashes}


def check_ssr(output, manifest_path, selector, expected_reference_hashes):
    report = json.loads((output / 'candidate-report.json').read_text(encoding='utf-8-sig'))
    if report.get('selector') != selector or report.get('reference_mode') != 'renderer-bound' or report.get('reference_post_capture_verified') is not True:
        raise ValueError(f'{selector} SSR reference mode or verification differs')
    if report.get('reference_manifest_sha256') != file_sha(manifest_path) or report.get('reference_verification', {}).get('status') != 'verified':
        raise ValueError(f'{selector} SSR reference manifest differs')
    if report.get('reference_mean_sha256') != expected_reference_hashes:
        raise ValueError(f'{selector} SSR reference images differ')
    if not isinstance(report.get('rmse'), (float, int)) or not math.isfinite(report['rmse']) or report['rmse'] < 0:
        raise ValueError(f'{selector} SSR RMSE is invalid')
    meta_path = output / f'candidate_{selector}.json'
    image_path = output / f'candidate_{selector}_mean.f32'
    if report.get('candidate_metadata_sha256') != file_sha(meta_path) or report.get('candidate_mean_sha256') != file_sha(image_path):
        raise ValueError(f'{selector} SSR candidate bytes changed')
    meta = json.loads(meta_path.read_text(encoding='utf-8-sig'))
    adapter = meta['adapter']
    if adapter.get('binding') != 'renderer-device-requested-from-adapter-v1' or adapter.get('isFallbackAdapter') is not False or adapter.get('vendor') != 'nvidia' or adapter.get('architecture') != 'pascal':
        raise ValueError(f'{selector} SSR renderer adapter is not the bound reference class')
    return report


def main(hsn, tree, chrome, bound_manifest, bound_dirs, output_path):
    start = time.perf_counter()
    hsn, tree, chrome, bound_manifest = map(lambda p: pathlib.Path(p).resolve(), (hsn, tree, chrome, bound_manifest))
    bound_dirs = [pathlib.Path(p).resolve() for p in bound_dirs]
    if len(bound_dirs) != 4:
        raise ValueError('Four bound reference directories are required')
    output = pathlib.Path(output_path).resolve()
    output.mkdir(parents=False, exist_ok=False)
    stages = []
    inventory_before = inventory_inputs(hsn, tree, bound_manifest, bound_dirs, HERE / 'bound-ssr-reference.json', HERE)
    reference_hashes = [inventory_before['reference_file_sha256'][f'white_4096_s{seed}_mean.f32'] for seed in SEEDS]
    plugin = HERE / 'candidate_hsn_plugin.py'
    for label, script in [('flatfield', 'candidate_flatfield.py'), ('spectra', 'candidate_spectra.py'), ('grid', 'candidate_filter_grid.py')]:
        begin = time.perf_counter()
        result = subprocess.run([sys.executable, str(HERE / script), str(hsn), str(plugin), '--check-hsn'], capture_output=True, text=True, encoding='utf-8', check=True)
        obj = parse_output(result.stdout)
        check_hsn(label, obj)
        path = output / f'hsn-{label}.json'
        write_json(path, obj)
        stages.append({'name': f'hsn-{label}', 'wall_seconds': time.perf_counter() - begin, 'output': path.name, 'normalized_sha256': normalized_hash(path)})
    begin = time.perf_counter()
    controls_dir = output / 'controls'
    subprocess.run([sys.executable, str(HERE / 'fresh_candidate_controls.py'), str(hsn), str(controls_dir)], capture_output=True, text=True, encoding='utf-8', check=True)
    check_controls(controls_dir)
    stages.append({'name': 'fast-white-controls', 'wall_seconds': time.perf_counter() - begin, 'output': 'controls/manifest.json', 'normalized_sha256': normalized_hash(controls_dir / 'manifest.json')})
    ssr_results = {}
    for selector in ('hsn', 'fast'):
        begin = time.perf_counter()
        ssr_dir = output / f'ssr-{selector}'
        command = [sys.executable, str(HERE / 'capture_ssr_candidate.py'), str(tree), '-', str(ssr_dir), str(chrome), selector, '--bound', str(bound_manifest), *map(str, bound_dirs)]
        subprocess.run(command, capture_output=True, text=True, encoding='utf-8', check=True)
        report = check_ssr(ssr_dir, bound_manifest, selector, reference_hashes)
        ssr_results[selector] = report['rmse']
        stages.append({'name': f'fresh-{selector}-ssr', 'wall_seconds': time.perf_counter() - begin, 'output': f'ssr-{selector}/candidate-report.json', 'normalized_sha256': normalized_hash(ssr_dir / 'candidate-report.json')})
    inventory_after = inventory_inputs(hsn, tree, bound_manifest, bound_dirs, HERE / 'bound-ssr-reference.json', HERE)
    if inventory_before != inventory_after:
        raise ValueError('Input inventory changed during trial')
    result = {'scope': 'One development trial: procedural HSN CPU proxy, fresh fixed-FAST and white CPU controls, and fresh HSN and fixed-FAST SSR captures against frozen renderer-bound reference. No new baked candidate, held-out data, Phase 2, equivalence or full Tier A claim.',
              'timing_scope': 'Sequential wall time starts before output creation and input verification, includes child process startup, repeated checks, writes and fresh SSR capture; ends before final manifest serialization. Cache and concurrency unspecified.',
              'python': platform.python_version(), 'platform': platform.platform(), 'reference_manifest_sha256': file_sha(bound_manifest),
              'input_inventory_before': inventory_before, 'input_inventory_after': inventory_after, 'ssr_rmse': ssr_results,
              'stages': stages, 'overall_wall_seconds_before_manifest': time.perf_counter() - start,
              'phase_1_gate_passed': False, 'complete_tier_a': False}
    write_json(output / 'trial-manifest.json', result)
    return result


if __name__ == '__main__':
    if len(sys.argv) != 10:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:9], sys.argv[9]), indent=2, allow_nan=False))
