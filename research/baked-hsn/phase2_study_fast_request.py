"""Extract one successful FAST import request from orchestrator artifacts.

This helper does not import GSA or fabricate early failure records.
"""
import hashlib
import json
import pathlib

from phase2_aggregate import key_of, number


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def request_from_outcome(directory):
    directory = pathlib.Path(directory).resolve(strict=True)
    identity = json.loads((directory / 'identity.json').read_text(encoding='utf-8-sig'))
    outcome = json.loads((directory / 'outcome.json').read_text(encoding='utf-8-sig'))
    common = ('index', 'repetition', 'arm', 'seed', 'budget')
    if not isinstance(outcome.get('identity'), dict) or any(identity.get(k) != outcome['identity'].get(k) for k in common):
        raise ValueError('Orchestrator identity mismatch')
    if type(identity.get('index')) is not int or identity['index'] < 0 or not number(outcome.get('elapsedMsThroughChildClose')):
        raise ValueError('Invalid orchestrator metadata')
    if type(outcome.get('exitCode')) is not int or outcome['exitCode'] != 0 or outcome.get('signal') is not None or outcome.get('timedOut') is not False or outcome.get('spawnError') is not None or outcome.get('validationError'):
        raise ValueError('Only successful orchestrator invocations can be imported here')
    for name in ('stdout', 'stderr'):
        if digest(directory / f'{name}.txt') != outcome.get(name + 'Sha256'):
            raise ValueError('Orchestrator stream hash mismatch')
    validated = outcome.get('validatedOutput')
    if not isinstance(validated, dict) or validated.get('outputFile', '').replace('\\', '/') != 'driver-output/record.json':
        raise ValueError('Unsupported driver output: FAST record required')
    run_dir = directory / 'driver-output'
    record = run_dir / 'record.json'
    if digest(record) != validated.get('outputSha256'):
        raise ValueError('Orchestrator record hash mismatch')
    request = {'arm': identity['arm'], 'root': identity['seed'], 'budget_ms': identity['budget'], 'repetition': identity['repetition'],
               'directory': str(run_dir), 'record_sha256': digest(record),
               'volume_sha256': digest(run_dir / 'volume.f32le') if (run_dir / 'volume.f32le').exists() else None}
    key_of(request)
    return request
