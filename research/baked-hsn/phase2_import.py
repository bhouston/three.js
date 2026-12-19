"""Verify persisted FAST single-budget runs and construct an aggregation envelope.

Usage: python phase2_import.py HSN_CHECKOUT REQUEST_MANIFEST NEW_OUTPUT_JSON
"""
import hashlib
import json
import pathlib
import re
import sys

from phase2_aggregate import key_of, number
from phase2_scalar_volume import HERE, evaluate, white_reference

SEEDS = (0x9e3779b9, 0x3c6ef372, 0xdaa66d2b, 0x78dde6e4)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def hex_digest(value):
    return isinstance(value, str) and re.fullmatch('[0-9a-f]{64}', value) is not None


def validate_checkpoints(acceptance, budget, root):
    if not isinstance(acceptance, dict) or acceptance.get('budgetMs') != budget or acceptance.get('thresholdMs') != budget * .8 or acceptance.get('optimizerSeed') != SEEDS[root - 1]:
        raise ValueError('Acceptance request or optimizer seed differs')
    elapsed = acceptance.get('acceptedMs')
    checkpoints = acceptance.get('checkpoints')
    if not number(elapsed) or not isinstance(checkpoints, list) or not checkpoints:
        raise ValueError('Invalid acceptance or checkpoints')
    previous = -1
    for i, row in enumerate(checkpoints):
        step, time = row.get('step'), row.get('completedMs')
        if type(step) is not int or step != i or not number(time) or time < previous or time > elapsed or (i and previous >= budget * .8):
            raise ValueError('Invalid checkpoint sequence')
        previous = time
    if previous < budget * .8 or type(acceptance.get('late')) is not bool or acceptance['late'] != (elapsed > budget):
        raise ValueError('Invalid threshold crossing or deadline')
    result = acceptance.get('result')
    if acceptance['late']:
        if result is not None:
            raise ValueError('Late run contains snapshot')
    elif not isinstance(result, dict) or result.get('step') != len(checkpoints) - 1 or result.get('completedMs') != previous or 'base64' in result:
        raise ValueError('Invalid selected snapshot')
    return elapsed


def import_runs(manifest, white):
    if not isinstance(manifest, dict) or manifest.get('schema') != 'phase2-fast-import-v1' or not isinstance(manifest.get('runs'), list):
        raise ValueError('Invalid request manifest')
    sources, runners, instrumented = manifest['expected_sources'], manifest['expected_runner_hashes'], manifest['expected_instrumented_page_sha256']
    if not isinstance(sources, dict) or not sources or not all(isinstance(k, str) and hex_digest(v) for k, v in sources.items()) or not isinstance(runners, dict) or not runners or not all(isinstance(k, str) and hex_digest(v) for k, v in runners.items()) or not hex_digest(instrumented):
        raise ValueError('Invalid reviewed source inventory')
    seen, directories, output = set(), set(), []
    for request in manifest['runs']:
        key = key_of(request)
        directory = pathlib.Path(request['directory']).resolve(strict=True)
        if not directory.is_dir() or key in seen or directory in directories:
            raise ValueError('Duplicate identity or directory')
        seen.add(key)
        directories.add(directory)
        names = {p.name for p in directory.iterdir()}
        if not names <= {'record.json', 'volume.f32le'} or 'record.json' not in names:
            raise ValueError('Unexpected or missing run files')
        record_raw = (directory / 'record.json').read_bytes()
        if not hex_digest(request.get('record_sha256')) or sha(record_raw) != request['record_sha256']:
            raise ValueError('Record hash mismatch')
        volume_raw = (directory / 'volume.f32le').read_bytes() if 'volume.f32le' in names else None
        if 'volume_sha256' not in request or (sha(volume_raw) if volume_raw is not None else None) != request['volume_sha256']:
            raise ValueError('Volume inventory hash mismatch')
        data = json.loads(record_raw.decode('utf-8-sig'))
        external = data['externalMsBeforeReport']
        if not number(external):
            raise ValueError('Invalid external timing')
        base = {k: request[k] for k in ('arm', 'root', 'budget_ms', 'repetition')}
        base.update({'external_ms': external, 'acceptance_ms': None, 'volume_sha256': None, 'evaluation': None,
                     'record_sha256': request['record_sha256'], 'persisted_volume_sha256': request.get('volume_sha256')})
        if 'orchestrator_process_close_ms' in request:
            process_time = request['orchestrator_process_close_ms']
            validation_time = request.get('orchestrator_validation_ms')
            if not number(process_time) or (validation_time is not None and (not number(validation_time) or validation_time < process_time)):
                raise ValueError('Invalid orchestrator times')
            for field in ('orchestrator_identity_sha256', 'orchestrator_outcome_sha256'):
                if not hex_digest(request.get(field)):
                    raise ValueError('Missing orchestrator artifact hash')
            base.update({k: request.get(k) for k in ('orchestrator_process_close_ms', 'orchestrator_validation_ms', 'orchestrator_identity_sha256', 'orchestrator_outcome_sha256')})
        if data['status'] == 'failed':
            partial = data.get('record')
            if partial is not None and (not isinstance(partial, dict) or (partial.get('initializer'), partial.get('seed'), partial.get('budget')) != key[:3]):
                raise ValueError('Failed runner identity differs')
            if not isinstance(data.get('failure'), str) or not data['failure'].strip():
                raise ValueError('Missing failure details')
            base.update({'status': 'failed', 'reason': data['failure']})
        elif data['status'] == 'complete':
            record = data['record']
            if data.get('failure') is not None or not isinstance(record, dict) or (record.get('initializer'), record.get('seed'), record.get('budget')) != key[:3]:
                raise ValueError('Runner identity differs')
            if record.get('sources') != sources or record.get('runnerHashes') != runners or record.get('instrumentedPageSha256') != instrumented:
                raise ValueError('Runner source inventory differs')
            adapter = record.get('adapter')
            if not isinstance(adapter, dict) or adapter.get('isFallbackAdapter') is not False or not isinstance(adapter.get('vendor'), str) or not re.fullmatch('nvidia|amd|intel|apple', adapter['vendor'], re.I) or not isinstance(adapter.get('architecture'), str) or re.search('swiftshader|llvmpipe|lavapipe', str(adapter), re.I):
                raise ValueError('Invalid hardware adapter metadata')
            acceptance = record['acceptance']
            if acceptance.get('adapter') != adapter:
                raise ValueError('Adapter metadata differs')
            elapsed = validate_checkpoints(acceptance, request['budget_ms'], request['root'])
            base['acceptance_ms'] = elapsed
            if acceptance['late']:
                if volume_raw is not None or record.get('volumeSha256') is not None:
                    raise ValueError('Late run contains volume')
                base.update({'status': 'late', 'reason': 'acceptance exceeded budget'})
            else:
                if volume_raw is None or record.get('volumeSha256') != request['volume_sha256'] or not hex_digest(record['volumeSha256']):
                    raise ValueError('Accepted volume missing or mismatched')
                base.update({'status': 'accepted', 'reason': None, 'volume_sha256': request['volume_sha256'],
                             'evaluation': evaluate(volume_raw, request['root'], white)})
        else:
            raise ValueError('Unknown runner status')
        output.append(base)
    return {'schema': 'phase2-scalar-runs-v1', 'runs': output,
            'scope': 'FAST single-budget import; request manifest supplies identities, artifact hashes and reviewed source inventory. Hashes do not attest execution or identity.'}


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    hsn, manifest_path, out = sys.argv[1:]
    manifest_raw = pathlib.Path(manifest_path).read_bytes()
    manifest = json.loads(manifest_raw.decode('utf-8-sig'))
    result = import_runs(manifest, white_reference(HERE / 'development-spectra.json', hsn))
    result['request_manifest_sha256'] = sha(manifest_raw)
    with pathlib.Path(out).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
