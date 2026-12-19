"""Import GSA secondary-control orchestrator artifacts into scalar run envelope.

Usage: python phase2_gsa_import.py HSN_CHECKOUT REQUEST_MANIFEST NEW_OUTPUT_JSON
"""
import base64
import binascii
import hashlib
import json
import pathlib
import re
import sys

from phase2_aggregate import key_of, number
from phase2_scalar_volume import HERE, decode_volume, evaluate, white_reference


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def ishash(s):
    return isinstance(s, str) and re.fullmatch('[0-9a-f]{64}', s) is not None


def load_verified(path, expected):
    raw = path.read_bytes()
    if not ishash(expected) or sha(raw) != expected:
        raise ValueError(f'Artifact hash mismatch: {path.name}')
    return json.loads(raw.decode('utf-8-sig'))


def acceptance(data, budget):
    if not isinstance(data, dict) or data.get('budgetMs') != budget or data.get('thresholdMs') != .8 * budget or data.get('encoding') != 'float32-le':
        raise ValueError('GSA acceptance request differs')
    elapsed, late, points = data.get('acceptedMs'), data.get('late'), data.get('checkpoints')
    if not number(elapsed) or type(late) is not bool or late != (elapsed > budget) or not isinstance(points, list) or not points:
        raise ValueError('Invalid GSA deadline')
    previous = -1
    for step, point in enumerate(points):
        t = point.get('completedMs')
        if type(point.get('step')) is not int or point['step'] != step or not number(t) or t < previous or t > elapsed or (step and previous >= .8 * budget):
            raise ValueError('Invalid GSA checkpoints')
        previous = t
    if previous < .8 * budget:
        raise ValueError('GSA threshold not reached')
    adapter = data.get('adapter')
    if not isinstance(adapter, dict) or adapter.get('isFallbackAdapter') is not False or not isinstance(adapter.get('vendor'), str) or not re.fullmatch('nvidia|amd|intel|apple', adapter['vendor'], re.I) or re.search('swiftshader|llvmpipe|lavapipe', str(adapter), re.I):
        raise ValueError('Invalid GSA adapter metadata')
    result = data.get('result')
    if late:
        if result is not None:
            raise ValueError('Late GSA result contains snapshot')
    elif not isinstance(result, dict) or result.get('step') != len(points) - 1 or result.get('completedMs') != previous or not ishash(result.get('sha256')):
        raise ValueError('Invalid GSA selected snapshot')
    return elapsed, late


def import_gsa(manifest, white):
    if not isinstance(manifest, dict) or manifest.get('schema') != 'phase2-gsa-import-v1' or not isinstance(manifest.get('runs'), list):
        raise ValueError('Invalid GSA manifest')
    bundle, sources, chrome = manifest['expected_bundle'], manifest['expected_sources'], manifest['expected_chrome_sha256']
    if not isinstance(bundle, dict) or not bundle or not isinstance(sources, dict) or not sources or not all(isinstance(k, str) and ishash(v) for k, v in sources.items()) or not ishash(chrome):
        raise ValueError('Invalid reviewed GSA provenance')
    seen, dirs, output = set(), set(), []
    for entry in manifest['runs']:
        key = key_of(entry)
        if key[0] != 'gsa':
            raise ValueError('GSA arm required')
        directory = pathlib.Path(entry['directory']).resolve(strict=True)
        if key in seen or directory in dirs or not directory.is_dir():
            raise ValueError('Duplicate GSA identity or directory')
        seen.add(key)
        dirs.add(directory)
        identity = load_verified(directory / 'identity.json', entry['identity_sha256'])
        outcome = load_verified(directory / 'outcome.json', entry['outcome_sha256'])
        fields = ('index', 'repetition', 'arm', 'seed', 'budget')
        if not isinstance(outcome.get('identity'), dict) or any(type(identity.get(k)) is not type(outcome['identity'].get(k)) or identity.get(k) != outcome['identity'].get(k) for k in fields) or (identity.get('arm'), identity.get('seed'), identity.get('budget'), identity.get('repetition')) != key or any(type(identity.get(k)) is not int for k in ('index', 'seed', 'budget', 'repetition')) or identity['index'] < 0:
            raise ValueError('GSA orchestrator identity differs')
        for name in ('stdout', 'stderr'):
            if sha((directory / f'{name}.txt').read_bytes()) != outcome.get(name + 'Sha256'):
                raise ValueError('GSA stream hash differs')
        external = outcome.get('elapsedMsThroughChildClose')
        validation = outcome.get('elapsedMsThroughValidation')
        if not number(external) or (validation is not None and (not number(validation) or validation < external)):
            raise ValueError('Invalid GSA external timing')
        result = {k: entry[k] for k in ('arm', 'root', 'budget_ms', 'repetition')}
        result.update({'external_ms': external, 'acceptance_ms': None, 'volume_sha256': None, 'evaluation': None,
                       'identity_sha256': entry['identity_sha256'], 'outcome_sha256': entry['outcome_sha256'],
                       'orchestrator_process_close_ms': external, 'orchestrator_validation_ms': validation})
        if ('exitCode' not in outcome or (outcome['exitCode'] is not None and type(outcome['exitCode']) is not int) or type(outcome.get('timedOut')) is not bool or 'signal' not in outcome or 'spawnError' not in outcome or (outcome['signal'] is not None and not isinstance(outcome['signal'], str)) or (outcome['spawnError'] is not None and not isinstance(outcome['spawnError'], str)) or (outcome.get('validationError') is not None and not isinstance(outcome['validationError'], str))):
            raise ValueError('Malformed GSA orchestrator status')
        good = type(outcome.get('exitCode')) is int and outcome['exitCode'] == 0 and outcome.get('signal') is None and outcome.get('timedOut') is False and outcome.get('spawnError') is None and not outcome.get('validationError')
        if not good:
            if not ((type(outcome['exitCode']) is int and outcome['exitCode'] != 0) or outcome['signal'] or outcome['timedOut'] or outcome['spawnError'] or outcome.get('validationError')):
                raise ValueError('GSA invocation does not record a failure')
            partial = directory / 'driver-output.json'
            partial_sha = sha(partial.read_bytes()) if partial.exists() else None
            if 'driver_sha256' not in entry or entry['driver_sha256'] != partial_sha:
                raise ValueError('GSA partial driver inventory differs')
            result.update({'status': 'failed', 'reason': 'orchestrator child failure, timeout, signal or validation error', 'orchestrator_failure': outcome, 'partial_driver_sha256': partial_sha})
            output.append(result)
            continue
        validated = outcome.get('validatedOutput')
        if not isinstance(validated, dict) or validated.get('outputFile') != 'driver-output.json' or validated.get('outputSha256') != entry['driver_sha256']:
            raise ValueError('GSA driver output inventory differs')
        report = load_verified(directory / 'driver-output.json', entry['driver_sha256'])
        if (report.get('seed'), report.get('budget')) != (entry['root'], entry['budget_ms']) or report.get('bundle') != bundle or report.get('sourceSha256') != sources or report.get('chromeSha256') != chrome or not number(report.get('wallMsBeforePersistence')):
            raise ValueError('GSA driver identity, timing or provenance differs')
        elapsed, late = acceptance(report['result'], entry['budget_ms'])
        result['acceptance_ms'] = elapsed
        encoded = report.get('valuesBase64')
        if late:
            if encoded is not None or entry.get('volume_sha256') is not None:
                raise ValueError('Late GSA includes volume')
            result.update({'status': 'late', 'reason': 'acceptance exceeded budget'})
        else:
            if not isinstance(encoded, str) or len(encoded) != ((32 * 128 * 128 * 4 + 2) // 3) * 4:
                raise ValueError('Missing GSA volume')
            try:
                raw = base64.b64decode(encoded, validate=True)
            except (binascii.Error, ValueError) as exc:
                raise ValueError('Invalid GSA base64') from exc
            expected_sha = report['result']['result']['sha256']
            if base64.b64encode(raw).decode('ascii') != encoded or sha(raw) != expected_sha or expected_sha != entry['volume_sha256']:
                raise ValueError('GSA volume hash or base64 differs')
            decode_volume(raw)
            result.update({'status': 'accepted', 'reason': None, 'volume_sha256': expected_sha, 'evaluation': evaluate(raw, entry['root'], white)})
        output.append(result)
    return {'schema': 'phase2-scalar-runs-v1', 'include_gsa': True, 'runs': output,
            'scope': 'GSA complete-method secondary control; manifest hashes do not attest execution or hardware.'}


def main():
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    hsn, manifest_path, out = sys.argv[1:]
    raw = pathlib.Path(manifest_path).read_bytes()
    result = import_gsa(json.loads(raw.decode('utf-8-sig')), white_reference(HERE / 'development-spectra.json', hsn))
    result['request_manifest_sha256'] = sha(raw)
    with pathlib.Path(out).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
