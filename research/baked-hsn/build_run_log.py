"""Group existing metric observations into deterministic run-condition records.

This is an index, not a reconstruction of process invocations or new inference.
Usage: python research/baked-hsn/build_run_log.py
"""
import csv
import hashlib
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
COLUMNS = ('run_id', 'source', 'hypothesis', 'condition', 'sampler', 'change_source',
           'bake_ms', 'metrics', 'delta_vs_hsn', 'delta_vs_fast', 'decision')


def finite_number(value, label):
    number = float(value)
    if not math.isfinite(number):
        raise ValueError(f'{label} must be finite')
    return number


def build_runs(rows):
    groups = {}
    for row in rows:
        key = (row['source'], row['condition'], row['sampler'])
        if not all(key):
            raise ValueError('Source, condition, and sampler are required')
        if key not in groups:
            digest = hashlib.sha256(json.dumps(key, ensure_ascii=True, separators=(',', ':')).encode()).hexdigest()
            groups[key] = {'run_id': f'run-{digest[:20]}', 'source': key[0], 'hypothesis': row['hypothesis'],
                           'condition': key[1], 'sampler': key[2], 'change_source': key[0],
                           'bake_ms': row['bake_ms'], 'metrics': {}, 'delta_vs_hsn': {},
                           'delta_vs_fast': {}, 'decision': row['decision']}
        group = groups[key]
        for name in ('hypothesis', 'bake_ms', 'decision'):
            if group[name] != row[name]:
                raise ValueError(f'Conflicting {name} for {key}')
        metric = row['metric']
        if not metric or metric in group['metrics']:
            raise ValueError(f'Missing or duplicate metric {metric!r} for {key}')
        group['metrics'][metric] = finite_number(row['value'], metric)
        for label in ('delta_vs_hsn', 'delta_vs_fast'):
            if row[label] != '':
                group[label][metric] = finite_number(row[label], label)
    result = [groups[key] for key in sorted(groups)]
    if len({row['run_id'] for row in result}) != len(result):
        raise ValueError('Run ID collision')
    for group in result:
        for label in ('metrics', 'delta_vs_hsn', 'delta_vs_fast'):
            group[label] = json.dumps(group[label], sort_keys=True, separators=(',', ':'), allow_nan=False)
    return result


def main():
    with (HERE / 'observation-log.csv').open(encoding='utf-8-sig', newline='') as file:
        records = build_runs(csv.DictReader(file))
    with (HERE / 'run-log.csv').open('w', encoding='utf-8', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=COLUMNS, lineterminator='\n')
        writer.writeheader()
        writer.writerows(records)
    print(f'Indexed {len(records)} source/condition/sampler records.')


if __name__ == '__main__':
    main()
