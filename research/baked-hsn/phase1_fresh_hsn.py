"""Timed development-only HSN proxy evaluation; no held-out or bake experiments.

Usage: python phase1_fresh_hsn.py HSN_CHECKOUT TREE REFERENCE CHROME NEW_OUTPUT
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import time

HERE = pathlib.Path(__file__).resolve().parent


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run_stage(command):
    result = subprocess.run(command, check=True, capture_output=True, text=True, encoding='utf8')
    return result.stdout


def validate_reference(result):
    if result.get('status') != 'verified' or result.get('capture_files_checked') != 12 or len(result.get('source_files_checked', [])) != 6:
        raise ValueError('Reference verification incomplete')


def run(hsn, tree, reference, chrome, output, invoke=run_stage, clock=time.monotonic, bound_manifest=None, bound_dirs=None):
    """Run nine fixed stages. Caller must supply a new output directory."""
    if bound_manifest is not None and (reference is not None or bound_dirs is None or len(bound_dirs) != 4):
        raise ValueError('Bound mode requires four directories and no historical reference')
    if bound_manifest is None and (reference is None or bound_dirs is not None):
        raise ValueError('Historical mode requires its reference directory')
    output.mkdir(parents=True, exist_ok=False)
    start = clock()
    report = {'status': 'failed', 'stages': [], 'scope': 'development HSN proxy only; not a complete Tier A or bake-time evaluation'}
    current = None
    try:
        plugin = HERE / 'candidate_hsn_plugin.py'
        bound_args = ['--bound', str(bound_manifest), *map(str, bound_dirs)] if bound_manifest is not None else []
        reference_command = ([sys.executable, str(HERE / 'ssr_reference_selection.py'), '--bound', str(tree), str(bound_manifest), *map(str, bound_dirs)]
                             if bound_manifest is not None else [sys.executable, str(HERE / 'verify_ssr_reference_manifest.py'), str(reference), str(tree)])
        steps = [
            ('inventory_start', [sys.executable, str(HERE / 'hsn_workflow_manifest.py'), 'record', str(hsn), str(output / 'workflow-manifest.json')]),
            ('flatfield', [sys.executable, str(HERE / 'candidate_flatfield.py'), str(hsn), str(plugin), '--check-hsn']),
            ('scalar_comparison', [sys.executable, str(HERE / 'candidate_scalar_comparison.py'), str(output / 'flatfield.json')]),
            ('spectra', [sys.executable, str(HERE / 'candidate_spectra.py'), str(hsn), str(plugin), '--check-hsn']),
            ('filter_grid', [sys.executable, str(HERE / 'candidate_filter_grid.py'), str(hsn), str(plugin), '--check-hsn']),
            ('grid_comparison', [sys.executable, str(HERE / 'candidate_grid_comparison.py'), str(output / 'filter_grid.json')]),
            ('reference', reference_command),
            ('ssr', [sys.executable, str(HERE / 'capture_ssr_candidate.py'), str(tree), '-' if reference is None else str(reference), str(output / 'ssr'), str(chrome), 'hsn', *bound_args]),
            ('inventory_end', [sys.executable, str(HERE / 'hsn_workflow_manifest.py'), 'verify', str(hsn), str(output / 'workflow-manifest.json')]),
        ]
        plugin_hash = None
        reference_hash = None
        for name, command in steps:
            current = name
            stage_start = clock()
            stdout = invoke(command)
            result = json.loads((output / 'ssr' / 'candidate-report.json').read_text(encoding='utf8')) if name == 'ssr' else json.loads(stdout)
            if name in ('inventory_start', 'inventory_end'):
                if result.get('status') != ('recorded' if name == 'inventory_start' else 'verified') or result.get('workflow_files') != 23 or result.get('hsn_files') != 4:
                    raise ValueError('Workflow inventory verification incomplete')
                report['workflow_manifest_sha256'] = digest(output / 'workflow-manifest.json')
            elif name == 'flatfield':
                if result.get('hsn_reference_checked') is not True or len(result.get('prefix_results', [])) != 8 or len(result.get('results', [])) != 32:
                    raise ValueError('Flat-field coverage or HSN reference check missing')
                plugin_hash = result['plugin_normalized_sha256']
            elif name == 'scalar_comparison':
                if len(result.get('conditions', [])) != 64 or len(result.get('root_summaries', [])) != 16 or result.get('plugin_normalized_sha256') != plugin_hash:
                    raise ValueError('Scalar comparison coverage or HSN plug-in mismatch')
            elif name == 'spectra':
                if result.get('hsn_reference_checked') is not True or len(result.get('scalar_results', [])) != 32 or len(result.get('threshold_results', [])) != 16 or result.get('plugin_normalized_sha256') != plugin_hash:
                    raise ValueError('Spectrum coverage or HSN plug-in mismatch')
            elif name == 'filter_grid':
                if result.get('hsn_reference_checked') is not True or len(result.get('results', [])) != 192 or result.get('plugin_normalized_sha256') != plugin_hash:
                    raise ValueError('Filter grid coverage or HSN plug-in mismatch')
            elif name == 'grid_comparison':
                if len(result.get('conditions', [])) != 192 or len(result.get('root_summaries', [])) != 48 or result.get('plugin_normalized_sha256') != plugin_hash:
                    raise ValueError('Grid comparison coverage or HSN plug-in mismatch')
            elif name == 'reference':
                validate_reference(result)
                if bound_manifest is not None:
                    if result.get('reference_mode') != 'renderer-bound':
                        raise ValueError('Bound reference mode missing')
                    reference_hash = result['manifest_sha256']
            elif name == 'ssr':
                if result.get('selector') != 'hsn' or not isinstance(result.get('rmse'), (int, float)) or not 0 <= result['rmse'] < float('inf'):
                    raise ValueError('SSR candidate report is invalid')
                validate_reference(result['reference_verification'])
                if bound_manifest is not None and (result.get('reference_mode') != 'renderer-bound' or result.get('reference_manifest_sha256') != reference_hash):
                    raise ValueError('SSR reference differs from verified bound reference')
                if bound_manifest is None and result.get('reference_mode') != 'historical-unbound':
                    raise ValueError('SSR reference is not historical')
            target = output / f'{name}.json'
            target.write_text(json.dumps(result, indent=2, allow_nan=False) + '\n', encoding='utf8')
            report['stages'].append({'name': name, 'wall_seconds': clock() - stage_start, 'result_sha256': digest(target)})
        report['status'] = 'ok'
        report['plugin_normalized_sha256'] = plugin_hash
        report['reference_mode'] = 'renderer-bound' if bound_manifest is not None else 'historical-unbound'
    except Exception as exc:
        report['failed_stage'] = current
        report['error_type'] = type(exc).__name__
        report['error'] = str(exc)
    report['wall_seconds'] = clock() - start
    (output / 'report.json').write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf8')
    return report


def main():
    if len(sys.argv) not in (6, 12) or (len(sys.argv) == 12 and (sys.argv[6] != '--bound' or sys.argv[3] != '-')):
        raise SystemExit('Expected HSN_CHECKOUT TREE REFERENCE CHROME OUTPUT [--bound MANIFEST DIR1 DIR2 DIR3 DIR4]; use - for REFERENCE in bound mode')
    hsn, tree, chrome, output = (pathlib.Path(arg).resolve() for arg in (sys.argv[1], sys.argv[2], sys.argv[4], sys.argv[5]))
    reference = pathlib.Path(sys.argv[3]).resolve() if len(sys.argv) == 6 else None
    bound_manifest = pathlib.Path(sys.argv[7]).resolve() if len(sys.argv) == 12 else None
    bound_dirs = [pathlib.Path(arg).resolve() for arg in sys.argv[8:12]] if len(sys.argv) == 12 else None
    result = run(hsn, tree, reference, chrome, output, bound_manifest=bound_manifest, bound_dirs=bound_dirs)
    print(json.dumps(result, indent=2, allow_nan=False))
    if result['status'] != 'ok':
        raise SystemExit(1)


if __name__ == '__main__':
    main()
