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


def run(hsn, tree, reference, chrome, output, invoke=run_stage, clock=time.monotonic):
    """Run four fixed stages. Caller must supply a new output directory."""
    output.mkdir(parents=True, exist_ok=False)
    start = clock()
    report = {'status': 'failed', 'stages': [], 'scope': 'development HSN proxy only; not a complete Tier A or bake-time evaluation'}
    current = None
    try:
        plugin = HERE / 'candidate_hsn_plugin.py'
        steps = [
            ('flatfield', [sys.executable, str(HERE / 'candidate_flatfield.py'), str(hsn), str(plugin), '--check-hsn']),
            ('spectra', [sys.executable, str(HERE / 'candidate_spectra.py'), str(hsn), str(plugin), '--check-hsn']),
            ('reference', [sys.executable, str(HERE / 'verify_ssr_reference_manifest.py'), str(reference), str(tree)]),
            ('ssr', [sys.executable, str(HERE / 'capture_ssr_candidate.py'), str(tree), str(reference), str(output / 'ssr'), str(chrome), 'hsn']),
        ]
        plugin_hash = None
        for name, command in steps:
            current = name
            stage_start = clock()
            stdout = invoke(command)
            result = json.loads((output / 'ssr' / 'candidate-report.json').read_text(encoding='utf8')) if name == 'ssr' else json.loads(stdout)
            if name == 'flatfield':
                if result.get('hsn_reference_checked') is not True or len(result.get('prefix_results', [])) != 8 or len(result.get('results', [])) != 32:
                    raise ValueError('Flat-field coverage or HSN reference check missing')
                plugin_hash = result['plugin_normalized_sha256']
            elif name == 'spectra':
                if result.get('hsn_reference_checked') is not True or len(result.get('scalar_results', [])) != 32 or len(result.get('threshold_results', [])) != 16 or result.get('plugin_normalized_sha256') != plugin_hash:
                    raise ValueError('Spectrum coverage or HSN plug-in mismatch')
            elif name == 'reference':
                validate_reference(result)
            else:
                if result.get('selector') != 'hsn' or not isinstance(result.get('rmse'), (int, float)) or not 0 <= result['rmse'] < float('inf'):
                    raise ValueError('SSR candidate report is invalid')
                validate_reference(result['reference_verification'])
            target = output / f'{name}.json'
            target.write_text(json.dumps(result, indent=2, allow_nan=False) + '\n', encoding='utf8')
            report['stages'].append({'name': name, 'wall_seconds': clock() - stage_start, 'result_sha256': digest(target)})
        report['status'] = 'ok'
        report['plugin_normalized_sha256'] = plugin_hash
    except Exception as exc:
        report['failed_stage'] = current
        report['error_type'] = type(exc).__name__
        report['error'] = str(exc)
    report['wall_seconds'] = clock() - start
    (output / 'report.json').write_text(json.dumps(report, indent=2, allow_nan=False) + '\n', encoding='utf8')
    return report


def main():
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    result = run(*(pathlib.Path(arg).resolve() for arg in sys.argv[1:]))
    print(json.dumps(result, indent=2, allow_nan=False))
    if result['status'] != 'ok':
        raise SystemExit(1)


if __name__ == '__main__':
    main()
