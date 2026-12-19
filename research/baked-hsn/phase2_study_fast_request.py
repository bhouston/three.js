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
    if not isinstance(outcome.get('identity'), dict) or any(type(identity.get(k)) is not type(outcome['identity'].get(k)) or identity.get(k) != outcome['identity'].get(k) for k in common):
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
    validation = outcome.get('elapsedMsThroughValidation')
    if validation is not None and (not number(validation) or validation < outcome['elapsedMsThroughChildClose']):
        raise ValueError('Invalid orchestrator validation time')
    request = {'arm': identity['arm'], 'root': identity['seed'], 'budget_ms': identity['budget'], 'repetition': identity['repetition'],
               'directory': str(run_dir), 'record_sha256': digest(record),
               'orchestrator_process_close_ms': outcome['elapsedMsThroughChildClose'],
               'orchestrator_validation_ms': validation,
               'orchestrator_identity_sha256': digest(directory / 'identity.json'),
               'orchestrator_outcome_sha256': digest(directory / 'outcome.json'),
               'volume_sha256': digest(run_dir / 'volume.f32le') if (run_dir / 'volume.f32le').exists() else None}
    key_of(request)
    return request


def failure_from_outcome(directory):
    """Import an actual failed FAST orchestration attempt without inventing driver output."""
    directory = pathlib.Path(directory).resolve(strict=True)
    identity_path, outcome_path = directory / 'identity.json', directory / 'outcome.json'
    identity = json.loads(identity_path.read_text(encoding='utf-8-sig'))
    outcome = json.loads(outcome_path.read_text(encoding='utf-8-sig'))
    fields = ('index', 'repetition', 'arm', 'seed', 'budget')
    if not isinstance(outcome.get('identity'), dict) or any(type(identity.get(k)) is not type(outcome['identity'].get(k)) or identity.get(k) != outcome['identity'].get(k) for k in fields) or type(identity.get('index')) is not int or identity['index'] < 0:
        raise ValueError('Orchestrator identity mismatch')
    row = {'arm': identity['arm'], 'root': identity['seed'], 'budget_ms': identity['budget'], 'repetition': identity['repetition']}
    key = key_of(row)
    if key[0] == 'gsa':
        raise ValueError('FAST arm required')
    if not number(outcome.get('elapsedMsThroughChildClose')) or 'exitCode' not in outcome or (outcome['exitCode'] is not None and type(outcome['exitCode']) is not int) or type(outcome.get('timedOut')) is not bool or 'signal' not in outcome or 'spawnError' not in outcome or (outcome['signal'] is not None and not isinstance(outcome['signal'], str)) or (outcome['spawnError'] is not None and not isinstance(outcome['spawnError'], str)) or (outcome.get('validationError') is not None and not isinstance(outcome['validationError'], str)):
        raise ValueError('Malformed orchestrator status')
    if not ((type(outcome['exitCode']) is int and outcome['exitCode'] != 0) or outcome['signal'] or outcome['timedOut'] or outcome['spawnError'] or outcome.get('validationError')):
        raise ValueError('Invocation does not record a failure')
    for name in ('stdout', 'stderr'):
        if digest(directory / f'{name}.txt') != outcome.get(name + 'Sha256'):
            raise ValueError('Orchestrator stream hash mismatch')
    partial = directory / 'driver-output'
    record, volume = partial / 'record.json', partial / 'volume.f32le'
    row.update({'status': 'failed', 'reason': 'orchestrator child failure, timeout, signal or validation error',
                'external_ms': outcome['elapsedMsThroughChildClose'], 'acceptance_ms': None, 'volume_sha256': None,
                'evaluation': None, 'identity_sha256': digest(identity_path), 'outcome_sha256': digest(outcome_path),
                'partial_record_sha256': digest(record) if record.exists() else None,
                'partial_volume_sha256': digest(volume) if volume.exists() else None, 'orchestrator_failure': outcome})
    return row
