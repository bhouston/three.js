"""Record or verify direct inputs to the seven-stage HSN development proxy.

Usage: python hsn_workflow_manifest.py {record|verify} HSN_CHECKOUT MANIFEST
"""
import hashlib
import importlib.metadata
import json
import pathlib
import platform
import sys

HERE = pathlib.Path(__file__).resolve().parent
FILES = (
    'hsn_workflow_manifest.py', 'phase1_fresh_hsn.py', 'candidate_flatfield.py', 'candidate_hsn_plugin.py',
    'candidate_scalar_comparison.py', 'candidate_spectra.py', 'candidate_filter_grid.py', 'candidate_grid_comparison.py',
    'capture_ssr_candidate.py', 'ssr_reference_selection.py', 'verify_ssr_reference_manifest.py', 'bound_ssr_manifest.py',
    'run_ssr.mjs', 'ssr-provenance.mjs', 'ssr-candidate-jobs.mjs', 'ssr-device-binding.mjs',
    'one-value-quantized.json', 'two-value-quantized.json', 'two-value-filter-grid.json',
    'scalar-spectrum.json', 'development-spectra.json', 'ssr-reference-manifest.json', 'bound-ssr-reference.json',
)
HSN_FILES = ('analysis/temporal/noises.py', 'analysis/temporal/integrands.py', 'names.json', 'textures/fast/gauss1-ema01-spatio-temporal.png')


def file_record(path):
    raw = path.read_bytes()
    return {'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest()}


def collect(here, hsn, versions=None):
    """Record raw bytes; these hashes do not themselves establish trusted provenance."""
    if versions is None:
        versions = {'python': platform.python_version(), 'numpy': importlib.metadata.version('numpy'),
                    'scipy': importlib.metadata.version('scipy')}
    return {'schema': 'hsn-development-workflow-direct-inputs-v1',
            'workflow_files': {name: file_record(here / name) for name in FILES},
            'hsn_files': {name: file_record(hsn.joinpath(*pathlib.PurePosixPath(name).parts)) for name in HSN_FILES},
            'versions': versions,
            'scope': 'direct input inventory only; complete transitive modules, GPU scene/assets, browser, driver and execution binding not attested'}


def main():
    if len(sys.argv) != 4 or sys.argv[1] not in ('record', 'verify'):
        raise SystemExit(__doc__)
    mode, hsn, manifest = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
    actual = collect(HERE, hsn)
    if mode == 'record':
        with manifest.open('x', encoding='utf8') as file:
            json.dump(actual, file, indent=2, allow_nan=False)
            file.write('\n')
    elif actual != json.loads(manifest.read_text(encoding='utf8')):
        raise ValueError('Workflow input or runtime version changed')
    print(json.dumps({'status': 'recorded' if mode == 'record' else 'verified',
                      'workflow_files': len(actual['workflow_files']), 'hsn_files': len(actual['hsn_files'])}))


if __name__ == '__main__':
    main()
