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


def require_finite(value):
    """Reject nonfinite numbers recursively, including otherwise unused result fields."""
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError('Nonfinite numeric value in result')
    if isinstance(value, dict):
        for child in value.values():
            require_finite(child)
    elif isinstance(value, list):
        for child in value:
            require_finite(child)


def parse_output(raw):
    result = json.loads(raw)
    require_finite(result)
    return result


def write_json(path, obj):
    path.write_text(json.dumps(obj, indent=2, allow_nan=False) + '\n', encoding='utf-8')


SCALAR_INTEGRANDS = {'u', 'u^2', '0.5+0.5cos(2 pi u)', *{f'u<{x:.4f}' for x in (.1, .25, .3183, .5, .7071, .75, .9)}}
PAIR_INTEGRANDS = {'u*v', '0.5+0.5cos(2pi(u-v))', '0.5+0.5cos(2pi(u+v))', 'gaussian bump s=0.2', 'disc r=0.4', 'quarter disc', 'u+v<1 (anti-diagonal)', 'u<v (diagonal)', 'u+v<0.7', 'box u<0.3,v<0.6', 'oblique 0.37u+0.81v<0.5', 'AO cosine hemisphere', 'GGX lobe, (h.l)^8', 'GGX lobe, light hit h.l>0.97'}
PREFIX_LENGTHS = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024]
GRID_THRESHOLDS = [[u, v] for u in (.2, .4, .6, .8) for v in (.2, .4, .6, .8)]


def nonnegative_vector(values, length):
    if not isinstance(values, list) or len(values) != length or any(isinstance(x, bool) or not isinstance(x, (float, int)) or not math.isfinite(x) or x < 0 for x in values):
        raise ValueError('Missing or invalid numeric cells')


def check_flatfield_cells(obj):
    if obj['prefix_lengths'] != PREFIX_LENGTHS:
        raise ValueError('Prefix lengths differ')
    for key, length in (('results', len(AGES)), ('prefix_results', len(PREFIX_LENGTHS))):
        for row in obj[key]:
            expected = SCALAR_INTEGRANDS if row['dimensions'] == 1 else PAIR_INTEGRANDS if row['dimensions'] == 2 else set()
            cells = row['mse_by_integrand']
            if not expected or set(cells) != expected:
                raise ValueError('Missing or unexpected integrand cells')
            for vector in cells.values():
                nonnegative_vector(vector, length)
            nonnegative_vector(row['pooled_rmse'], length)


def check_grid_cells(obj):
    if obj['thresholds'] != GRID_THRESHOLDS:
        raise ValueError('Grid threshold inventory differs')
    for row in obj['results']:
        nonnegative_vector(row['mse_by_threshold'], len(GRID_THRESHOLDS))
        pooled = row['pooled_rmse']
        if isinstance(pooled, bool) or not isinstance(pooled, (int, float)) or not math.isfinite(pooled) or pooled < 0 or not math.isclose(pooled, math.sqrt(sum(row['mse_by_threshold']) / len(GRID_THRESHOLDS)), rel_tol=1e-12, abs_tol=1e-15):
            raise ValueError('Invalid pooled grid RMSE')


def check_hsn(stage, obj, require_hsn=True):
    require_finite(obj)
    if require_hsn and obj.get('hsn_reference_checked') is not True:
        raise ValueError(f'{stage}: HSN reference was not checked')
    if stage == 'flatfield':
        check_flatfield_cells(obj)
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
        check_grid_cells(obj)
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
    require_finite(manifest)
    stages = manifest['stages']
    names = [r['name'] for r in stages]
    if len(names) != len(expected) or set(names) != expected:
        raise ValueError('FAST/white control stage coverage differs')
    for row in stages:
        expected_output = row['name'] + '.json' if row['name'] in {'fast-flatfield', 'fast-spectra', 'fast-grid', 'white-flatfield', 'white-spectra', 'white-grid'} else ('spectrum-grid-baseline-checks.json' if row['name'] == 'spectrum-grid-recompute-and-checks' else None)
        if row.get('output') != expected_output:
            raise ValueError('FAST/white control output inventory differs')
        if 'output' in row:
            name = row['output']
            if pathlib.PurePath(name).name != name or normalized_hash(output / name) != row['normalized_sha256']:
                raise ValueError('FAST/white control output hash differs')
            data = json.loads((output / name).read_text(encoding='utf-8-sig'))
            require_finite(data)
            if row['name'] in ('fast-flatfield', 'white-flatfield'):
                check_hsn('flatfield', data, require_hsn=False)
            elif row['name'] in ('fast-grid', 'white-grid'):
                check_hsn('grid', data, require_hsn=False)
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
               'capture_ssr_candidate.py', 'run_ssr.mjs', 'candidate_scalar_comparison.py',
               'candidate_grid_comparison.py', 'candidate_fast_plugin.py', 'candidate_white_plugin.py',
               'candidate_baseline_equivalence.py', 'candidate_extra_baseline_checks.py',
               'ssr_reference_selection.py', 'bound_ssr_manifest.py', 'verify_ssr_reference_manifest.py',
               'ssr-device-binding.mjs', 'ssr-provenance.mjs', 'ssr-candidate-jobs.mjs']
    script_hashes = {name: normalized_hash(scripts_dir / name) for name in scripts}
    baseline_names = ['one-value-quantized.json', 'two-value-quantized.json', 'two-value-filter-grid.json',
                      'white-baseline.json', 'scalar-spectrum.json', 'development-spectra.json']
    baseline_hashes = {name: normalized_hash(scripts_dir / name) for name in baseline_names}
    atlas = hsn / 'textures/fast/gauss1-ema01-spatio-temporal.png'
    atlas_sha = file_sha(atlas)
    if atlas_sha != '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11':
        raise ValueError('FAST atlas differs from pinned version')
    return {'manifest_sha256': file_sha(manifest_path), 'reference_file_sha256': files,
            'ssr_source_sha256': sources, 'runner_asset_sha256': assets,
            'hsn_source_normalized_sha256': hsn_sources, 'fast_atlas_sha256': atlas_sha, 'script_normalized_sha256': script_hashes,
            'baseline_normalized_sha256': baseline_hashes}


def check_ssr(output, manifest_path, selector, expected_reference_hashes):
    report = json.loads((output / 'candidate-report.json').read_text(encoding='utf-8-sig'))
    require_finite(report)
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
    require_finite(meta)
    adapter = meta['adapter']
    if adapter.get('binding') != 'renderer-device-requested-from-adapter-v1' or adapter.get('isFallbackAdapter') is not False or adapter.get('vendor') != 'nvidia' or adapter.get('architecture') != 'pascal':
        raise ValueError(f'{selector} SSR renderer adapter is not the bound reference class')
    flicker = meta.get('result', {}).get('flickerMSE')
    if isinstance(flicker, bool) or not isinstance(flicker, (int, float)) or not math.isfinite(flicker) or flicker < 0:
        raise ValueError(f'{selector} SSR flicker MSE is invalid')
    report['flicker_rms'] = math.sqrt(flicker)
    report['adapter'] = adapter
    return report


def check_spectrum_alignment(hsn, fast, white):
    """Require every fresh condition and check against fresh white salt means."""
    inputs = {'hsn': hsn, 'fast': fast, 'white': white}
    require_finite(inputs)
    scalar_keys = {(s, st, f) for s, st in zip(SEEDS, STARTS) for f in range(st, st + 8)}
    threshold_keys = {(s, f) for s in SEEDS for f in (0, 1, 7, 100)}
    for name, data in inputs.items():
        scalar = data['scalar_results']
        keys = [(r['root_seed'], r['start'], r['frame']) for r in scalar]
        if len(keys) != len(scalar_keys) or set(keys) != scalar_keys:
            raise ValueError(f'{name} scalar spectrum coverage differs')
        if any(isinstance(r['low_frequency_db'], bool) or not isinstance(r['low_frequency_db'], (int, float)) or not math.isfinite(r['low_frequency_db']) for r in scalar):
            raise ValueError(f'{name} invalid scalar spectrum')
        rows = data['threshold_results']
        keys = [(r['root_seed'], r['frame']) for r in rows]
        if len(keys) != len(threshold_keys) or set(keys) != threshold_keys:
            raise ValueError(f'{name} threshold spectrum coverage differs')
        for row in rows:
            for field in ('low_mean_power', 'white_reference_low_mean_power', 'low_power_db_to_white'):
                value = row[field]
                if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
                    raise ValueError(f'{name} invalid threshold spectrum')
            if row['low_mean_power'] <= 0 or row['white_reference_low_mean_power'] <= 0:
                raise ValueError(f'{name} zero or negative spectrum power')
    fresh = {frame: sum(r['low_mean_power'] for r in white['threshold_results'] if r['frame'] == frame) / len(SEEDS) for frame in (0, 1, 7, 100)}
    for name, data in inputs.items():
        for row in data['threshold_results']:
            reference = fresh[row['frame']]
            if not math.isclose(row['white_reference_low_mean_power'], reference, rel_tol=1e-12, abs_tol=1e-15) or not math.isclose(row['low_power_db_to_white'], 10 * math.log10(row['low_mean_power'] / reference), rel_tol=1e-12, abs_tol=1e-12):
                raise ValueError(f'{name} spectrum does not use fresh white normalization')
    for frame in fresh:
        values = [r['low_mean_power'] for r in fast['threshold_results'] if r['frame'] == frame]
        if any(value != values[0] for value in values):
            raise ValueError('FAST atlas changed across seed labels')
    return {'scope': 'Matched development scalar and threshold spectra; white labels are PCG salts and FAST labels repeat one fixed atlas.',
            'scalar_conditions_per_sampler': len(scalar_keys), 'threshold_conditions_per_sampler': len(threshold_keys),
            'fresh_white_low_mean_power_by_frame': fresh}


def check_comparison(data, candidate_path, kind):
    require_finite(data)
    import candidate_scalar_comparison as scalar
    import candidate_grid_comparison as grid
    is_grid = kind == 'grid'
    if kind not in ('scalar', 'grid'):
        raise ValueError('Unknown comparison')
    if data['candidate_json_normalized_sha256'] != normalized_hash(candidate_path) or data['reference_json_normalized_sha256'] != (grid.REFERENCE_SHA if is_grid else scalar.REFERENCE_SHA):
        raise ValueError('Comparison input hash differs')
    expected = {(s, st, age, fl) for s in SEEDS for st in STARTS for age in AGES for fl in FILTERS} if is_grid else {(s, st, age) for s in SEEDS for st in STARTS for age in AGES}
    rows = data['conditions']
    keys = [(r['root_seed'], r['start'], r['frames'], r['filter']) if is_grid else (r['root_seed'], r['start'], r['frames']) for r in rows]
    if len(keys) != len(expected) or set(keys) != expected:
        raise ValueError('Comparison conditions incomplete')
    for row in rows:
        a = row['candidate_rmse' if is_grid else 'candidate_threshold_rmse']
        b = row['fast_rmse' if is_grid else 'fast_threshold_rmse']
        ratio = row['relative_difference']
        if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v) for v in (a, b, ratio)) or a < 0 or b <= 0 or not math.isclose(ratio, (a - b) / b, rel_tol=1e-12, abs_tol=1e-15):
            raise ValueError('Invalid comparison condition')
    expected_summary = {(s, age, fl) for s in SEEDS for age in AGES for fl in FILTERS} if is_grid else {(s, age) for s in SEEDS for age in AGES}
    summaries = data['root_summaries']
    summary_keys = [(r['root_seed'], r['frames'], r['filter']) if is_grid else (r['root_seed'], r['frames']) for r in summaries]
    if len(summary_keys) != len(expected_summary) or set(summary_keys) != expected_summary:
        raise ValueError('Comparison summaries incomplete')
    for row in summaries:
        selected = [r for r in rows if r['root_seed'] == row['root_seed'] and r['frames'] == row['frames'] and (not is_grid or r['filter'] == row['filter'])]
        a = sum(r['candidate_rmse' if is_grid else 'candidate_threshold_rmse'] for r in selected) / len(selected)
        b = sum(r['fast_rmse' if is_grid else 'fast_threshold_rmse'] for r in selected) / len(selected)
        for key, value in [('candidate_mean_over_starts', a), ('fast_mean_over_starts', b), ('relative_difference_of_means', (a - b) / b)]:
            if not isinstance(row[key], (int, float)) or not math.isfinite(row[key]) or not math.isclose(row[key], value, rel_tol=1e-12, abs_tol=1e-15):
                raise ValueError('Invalid comparison summary')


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
    begin = time.perf_counter()
    spectra = [json.loads(path.read_text(encoding='utf-8-sig')) for path in (output / 'hsn-spectra.json', controls_dir / 'fast-spectra.json', controls_dir / 'white-spectra.json')]
    alignment = check_spectrum_alignment(*spectra)
    path = output / 'spectrum-alignment.json'
    write_json(path, alignment)
    stages.append({'name': 'spectrum-alignment', 'wall_seconds': time.perf_counter() - begin, 'output': path.name, 'normalized_sha256': normalized_hash(path)})
    for kind, script, candidate_name in [('scalar', 'candidate_scalar_comparison.py', 'hsn-flatfield.json'), ('grid', 'candidate_grid_comparison.py', 'hsn-grid.json')]:
        begin = time.perf_counter()
        candidate_path = output / candidate_name
        process = subprocess.run([sys.executable, str(HERE / script), str(candidate_path)], capture_output=True, text=True, encoding='utf-8', check=True)
        comparison = parse_output(process.stdout)
        check_comparison(comparison, candidate_path, kind)
        path = output / f'{kind}-fast-comparison.json'
        write_json(path, comparison)
        stages.append({'name': f'{kind}-fast-comparison', 'wall_seconds': time.perf_counter() - begin, 'output': path.name, 'normalized_sha256': normalized_hash(path)})
    ssr_results, ssr_flicker, ssr_adapters = {}, {}, {}
    for selector in ('hsn', 'fast'):
        begin = time.perf_counter()
        ssr_dir = output / f'ssr-{selector}'
        command = [sys.executable, str(HERE / 'capture_ssr_candidate.py'), str(tree), '-', str(ssr_dir), str(chrome), selector, '--bound', str(bound_manifest), *map(str, bound_dirs)]
        subprocess.run(command, capture_output=True, text=True, encoding='utf-8', check=True)
        report = check_ssr(ssr_dir, bound_manifest, selector, reference_hashes)
        ssr_results[selector] = report['rmse']
        ssr_flicker[selector] = report['flicker_rms']
        ssr_adapters[selector] = report['adapter']
        stages.append({'name': f'fresh-{selector}-ssr', 'wall_seconds': time.perf_counter() - begin, 'output': f'ssr-{selector}/candidate-report.json', 'normalized_sha256': normalized_hash(ssr_dir / 'candidate-report.json')})
    inventory_after = inventory_inputs(hsn, tree, bound_manifest, bound_dirs, HERE / 'bound-ssr-reference.json', HERE)
    if inventory_before != inventory_after:
        raise ValueError('Input inventory changed during trial')
    result = {'scope': 'One development trial: procedural HSN CPU proxy, fresh fixed-FAST and white CPU controls, and fresh HSN and fixed-FAST SSR captures against frozen renderer-bound reference. No new baked candidate, held-out data, Phase 2, equivalence or full Tier A claim.',
              'timing_scope': 'Sequential wall time starts before output creation and input verification, includes child process startup, repeated checks, writes and fresh SSR capture; ends before final manifest serialization. Cache and concurrency unspecified.',
              'python': platform.python_version(), 'platform': platform.platform(), 'reference_manifest_sha256': file_sha(bound_manifest),
              'input_inventory_before': inventory_before, 'input_inventory_after': inventory_after, 'ssr_rmse': ssr_results,
              'ssr_flicker_rms': ssr_flicker, 'ssr_adapters': ssr_adapters,
              'stages': stages, 'overall_wall_seconds_before_manifest': time.perf_counter() - start,
              'phase_1_gate_passed': False, 'complete_tier_a': False}
    write_json(output / 'trial-manifest.json', result)
    return result


if __name__ == '__main__':
    if len(sys.argv) != 10:
        raise SystemExit(__doc__)
    print(json.dumps(main(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:9], sys.argv[9]), indent=2, allow_nan=False))
