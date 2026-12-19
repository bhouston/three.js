"""Summarize recorded Phase 2 startup/acceptance metadata; never evaluates volumes.

Usage: python phase2_startup_audit.py COMPLETED_STUDY NEW_OUTPUT.json
"""
import hashlib
import json
import math
import pathlib
import statistics
import sys


def sha(data):
    return hashlib.sha256(data).hexdigest()


def load(path):
    data = path.read_bytes()
    return json.loads(data.decode('utf-8-sig')), sha(data)


def finite(value):
    return not isinstance(value, bool) and isinstance(value, (int, float)) and math.isfinite(value) and value >= 0


def summarize(study):
    root = pathlib.Path(study).resolve(strict=True)
    schedule, schedule_sha = load(root / 'schedule.json')
    summary, summary_sha = load(root / 'study-summary.json')
    if summary != {'planned': 192, 'attempted': 192, 'complete': True, 'failure': None}:
        raise ValueError('Study incomplete')
    items = schedule['schedule']
    expected = {(arm, seed, budget, rep) for arm in ('stratified', 'white', 'hsn', 'gsa') for seed in range(1, 5) for budget in (10, 30, 100, 1000) for rep in range(3)}
    keys = [(x['arm'], x['seed'], x['budget'], x['repetition']) for x in items]
    if len(items) != 192 or set(keys) != expected or any(row['index'] != i for i, row in enumerate(items)):
        raise ValueError('Schedule coverage differs')
    rows = []
    for row in items:
        directory = root / f"{row['index']:03d}"
        identity, identity_sha = load(directory / 'identity.json')
        outcome, outcome_sha = load(directory / 'outcome.json')
        if any(identity.get(k) != row[k] or outcome['identity'].get(k) != row[k] for k in row):
            raise ValueError('Identity differs')
        if type(outcome.get('exitCode')) is not int or outcome['exitCode'] != 0 or outcome.get('timedOut') is not False or outcome.get('signal') is not None or outcome.get('spawnError') is not None or outcome.get('validationError'):
            raise ValueError('Driver failure')
        for label in ('stdout', 'stderr'):
            if sha((directory / f'{label}.txt').read_bytes()) != outcome[label + 'Sha256']:
                raise ValueError('Stream hash differs')
        record_path = directory / ('driver-output.json' if row['arm'] == 'gsa' else 'driver-output/record.json')
        record, record_sha = load(record_path)
        if record_sha != outcome['validatedOutput']['outputSha256']:
            raise ValueError('Record hash differs')
        result = record['result'] if row['arm'] == 'gsa' else record['record']['acceptance']
        if result['budgetMs'] != row['budget'] or result['thresholdMs'] != row['budget'] * .8 or not finite(result['acceptedMs']) or type(result['late']) is not bool or result['late'] != (result['acceptedMs'] > row['budget']):
            raise ValueError('Acceptance differs')
        points = result['checkpoints']
        if not points or points[0]['step'] != 0 or any(not finite(x['completedMs']) or type(x['step']) is not int or x['step'] != i or (i and (x['completedMs'] < points[i - 1]['completedMs'] or points[i - 1]['completedMs'] >= result['thresholdMs'])) for i, x in enumerate(points)):
            raise ValueError('Invalid checkpoint sequence')
        first, end = points[0]['completedMs'], result['acceptedMs']
        if first < 0 or end < points[-1]['completedMs'] or points[-1]['completedMs'] < result['thresholdMs'] or not finite(outcome['elapsedMsThroughChildClose']):
            raise ValueError('Invalid timing')
        rows.append({**row, 'step_zero_ms': first, 'acceptance_ms': end, 'after_step_zero_ms': end - first,
                     'last_step': points[-1]['step'], 'late': result['late'], 'child_close_ms': outcome['elapsedMsThroughChildClose'],
                     'identity_sha256': identity_sha, 'outcome_sha256': outcome_sha, 'driver_record_sha256': record_sha})
    def stats(values):
        return {'min': min(values), 'median': statistics.median(values), 'max': max(values)}
    groups = []
    for arm in ('stratified', 'white', 'hsn', 'gsa'):
        for budget in (10, 30, 100, 1000):
            part = [r for r in rows if r['arm'] == arm and r['budget'] == budget]
            groups.append({'arm': arm, 'budget': budget, 'count': len(part), 'late': sum(r['late'] for r in part),
                           'step_zero_ms': stats([r['step_zero_ms'] for r in part]), 'acceptance_ms': stats([r['acceptance_ms'] for r in part]),
                           'after_step_zero_ms': stats([r['after_step_zero_ms'] for r in part]), 'last_step': stats([r['last_step'] for r in part])})
    return {'scope': 'Existing timing/checkpoint metadata only; no new GPU work or quality evaluation. Fresh processes, uncontrolled caches and CPU agent activity.',
            'schedule_sha256': schedule_sha, 'study_summary_sha256': summary_sha, 'groups': groups, 'rows': rows}


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    result = summarize(sys.argv[1])
    with pathlib.Path(sys.argv[2]).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
