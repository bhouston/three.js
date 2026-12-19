"""Revalidate and aggregate one completed Phase 2 study; development data only.

Usage: python phase2_study_analyze.py FROZEN_MANIFEST SOURCE_DIR HSN_CHECKOUT STUDY_DIR OUTPUT_JSON
"""
import hashlib
import json
import pathlib
import sys

from phase2_import import import_runs
from phase2_gsa_import import import_gsa
from phase2_aggregate import aggregate
from phase2_study_fast_request import request_from_outcome
from phase2_scalar_volume import HERE, white_reference


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def hash_file(path):
    return sha(path.read_bytes())


def analyze(frozen_path, source_dir, hsn, study):
    frozen_raw = frozen_path.read_bytes()
    frozen = json.loads(frozen_raw)
    if frozen['schema'] != 'phase2-candidate-manifest-v1':
        raise ValueError('Unexpected frozen manifest')
    for name, expected in frozen['localRawSha256'].items():
        if pathlib.PurePath(name).name != name or hash_file(source_dir / name) != expected:
            raise ValueError(f'Frozen source mismatch: {name}')
    # Ensure imported local code is the frozen code, irrespective of doc checkout line endings.
    for name in ('phase2_import.py', 'phase2_gsa_import.py', 'phase2_aggregate.py', 'phase2_study_fast_request.py', 'phase2_scalar_volume.py', 'candidate_flatfield.py', 'candidate_spectra.py', 'candidate_white_plugin.py', 'development-spectra.json'):
        if hash_file(HERE / name) != frozen['localRawSha256'][name]:
            raise ValueError(f'Analysis code differs from frozen source: {name}')
    schedule_path = study / 'schedule.json'
    schedule = json.loads(schedule_path.read_text(encoding='utf-8-sig'))['schedule']
    if schedule != frozen['schedule'] or len(schedule) != 192:
        raise ValueError('Study schedule differs from frozen manifest')
    summary_path = study / 'study-summary.json'
    summary = json.loads(summary_path.read_text(encoding='utf-8-sig'))
    if summary != {'planned': 192, 'attempted': 192, 'complete': True, 'failure': None}:
        raise ValueError('Study not complete as expected')
    # The frozen importer subset omitted the browser module despite pinning it in localRawSha256.
    fast_expected = dict(frozen['fastImportExpected'])
    fast_expected['expected_runner_hashes'] = {**fast_expected['expected_runner_hashes'], 'fast-single-budget-browser.mjs': frozen['localRawSha256']['fast-single-budget-browser.mjs']}
    fast = {'schema': 'phase2-fast-import-v1', **fast_expected, 'runs': []}
    gsa = {'schema': 'phase2-gsa-import-v1', **frozen['gsaImportExpected'], 'runs': []}
    raw_ids = {}
    for expected in schedule:
        index = expected['index']
        directory = study / f'{index:03d}'
        identity_path, outcome_path = directory / 'identity.json', directory / 'outcome.json'
        identity = json.loads(identity_path.read_text(encoding='utf-8-sig'))
        outcome = json.loads(outcome_path.read_text(encoding='utf-8-sig'))
        if outcome.get('identity') != expected or any(identity.get(k) != v or type(identity.get(k)) is not type(v) for k, v in expected.items()):
            raise ValueError(f'Unexpected identity: {index}')
        raw_ids[(expected['arm'], expected['seed'], expected['budget'], expected['repetition'])] = {'index': index, 'identity_sha256': hash_file(identity_path), 'outcome_sha256': hash_file(outcome_path)}
        if expected['arm'] != 'gsa':
            fast['runs'].append(request_from_outcome(directory))
        else:
            driver = directory / 'driver-output.json'
            entry = {'arm': 'gsa', 'root': expected['seed'], 'budget_ms': expected['budget'], 'repetition': expected['repetition'], 'directory': str(directory),
                     'identity_sha256': hash_file(identity_path), 'outcome_sha256': hash_file(outcome_path), 'driver_sha256': hash_file(driver) if driver.exists() else None}
            report = json.loads(driver.read_text(encoding='utf-8-sig')) if driver.exists() else None
            result = report.get('result', {}).get('result') if report else None
            entry['volume_sha256'] = result.get('sha256') if result else None
            gsa['runs'].append(entry)
    white = white_reference(HERE / 'development-spectra.json', hsn)
    fast_out = import_runs(fast, white)
    gsa_out = import_gsa(gsa, white)
    for row in fast_out['runs'] + gsa_out['runs']:
        identity = (row['arm'], row['root'], row['budget_ms'], row['repetition'])
        row['raw_study_identity'] = raw_ids[identity]
    result = aggregate({'schema': 'phase2-scalar-runs-v1', 'include_gsa': True, 'runs': fast_out['runs'] + gsa_out['runs']})
    result['study'] = {'frozen_manifest_sha256': sha(frozen_raw), 'schedule_sha256': hash_file(schedule_path),
                       'summary_sha256': hash_file(summary_path), 'planned': 192, 'attempted': 192,
                       'fast_expected_runner_hash_adjustment': 'Added browser module hash already pinned by frozen localRawSha256; original importer subset omitted it.',
                       'scope': 'Development-only saved artifacts; validates hashes and records, not execution-to-source binding or hardware attestation.'}
    return result


def main():
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    frozen, source, hsn, study, output = map(pathlib.Path, sys.argv[1:])
    result = analyze(frozen, source, hsn, study)
    with output.open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')
    print(json.dumps({'status_counts': result['status_counts'], 'missing_count': len(result['missing_runs'])}))


if __name__ == '__main__':
    main()
