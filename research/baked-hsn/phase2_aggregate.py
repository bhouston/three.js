"""Aggregate explicit Phase 2 scalar run records; no optimizer or GPU execution.

Usage: python phase2_aggregate.py RUNS_JSON NEW_OUTPUT_JSON
"""
import json
import math
import pathlib
import re
import sys

from candidate_flatfield import AGES, SEEDS, STARTS
from phase2_scalar_volume import THRESHOLDS

ARMS = ('stratified', 'white', 'hsn', 'gsa')
BUDGETS = (10, 30, 100, 1000)
REPS = (0, 1, 2)


def number(value, minimum=0):
    return not isinstance(value, bool) and isinstance(value, (float, int)) and math.isfinite(value) and value >= minimum


def key_of(row):
    arm, seed, budget, repetition = (row[k] for k in ('arm', 'root', 'budget_ms', 'repetition'))
    if arm not in ARMS or type(seed) is not int or seed not in SEEDS or type(budget) is not int or budget not in BUDGETS or type(repetition) is not int or repetition not in REPS:
        raise ValueError('Invalid run identity')
    return arm, seed, budget, repetition


def quality(evaluation, root, volume_sha):
    if not isinstance(evaluation, dict) or type(evaluation.get('root')) is not int or evaluation.get('root') != root or evaluation.get('volume_sha256') != volume_sha:
        raise ValueError('Evaluator identity or volume hash differs')
    rows = evaluation['threshold_rows']
    expected = {(st, age, t) for st in STARTS for age in AGES for t in THRESHOLDS}
    if any(type(r['start']) is not int or type(r['age']) is not int or isinstance(r['threshold'], bool) or not isinstance(r['threshold'], (int, float)) for r in rows):
        raise ValueError('Invalid threshold cell metadata')
    keys = [(r['start'], r['age'], r['threshold']) for r in rows]
    if len(keys) != len(expected) or set(keys) != expected or any(not number(r['mse']) for r in rows):
        raise ValueError('Invalid threshold cell coverage')
    pooled = evaluation['pooled']
    pairs = {(st, age) for st in STARTS for age in AGES}
    if any(type(r['start']) is not int or type(r['age']) is not int for r in pooled):
        raise ValueError('Invalid pooled cell metadata')
    keys = [(r['start'], r['age']) for r in pooled]
    if len(keys) != len(pairs) or set(keys) != pairs:
        raise ValueError('Invalid pooled cell coverage')
    for row in pooled:
        val = row['rmse']
        cells = [r['mse'] for r in rows if r['start'] == row['start'] and r['age'] == row['age']]
        if not number(val) or not math.isclose(val, math.sqrt(sum(cells) / len(cells)), rel_tol=1e-12, abs_tol=1e-15):
            raise ValueError('Invalid pooled RMSE')
    return {str(age): sum(r['rmse'] for r in pooled if r['age'] == age) / len(STARTS) for age in AGES}


def aggregate(data):
    if not isinstance(data, dict) or data.get('schema') != 'phase2-scalar-runs-v1' or not isinstance(data.get('runs'), list):
        raise ValueError('Invalid input schema')
    seen = set()
    runs = []
    for row in data['runs']:
        if not isinstance(row, dict):
            raise ValueError('Invalid run')
        key = key_of(row)
        if key in seen:
            raise ValueError('Duplicate run identity')
        seen.add(key)
        status = row['status']
        if status not in ('accepted', 'late', 'null', 'failed'):
            raise ValueError('Invalid status')
        external, acceptance = row['external_ms'], row['acceptance_ms']
        if external is not None and not number(external):
            raise ValueError('Invalid external time')
        if acceptance is not None and not number(acceptance):
            raise ValueError('Invalid acceptance time')
        if status == 'accepted':
            if acceptance is None or acceptance > row['budget_ms'] or external is None:
                raise ValueError('Accepted run missing or late timing')
            volume_sha = row['volume_sha256']
            if not isinstance(volume_sha, str) or re.fullmatch('[0-9a-f]{64}', volume_sha) is None:
                raise ValueError('Invalid volume hash')
            per_age = quality(row['evaluation'], row['root'], volume_sha)
            if row.get('reason') is not None:
                raise ValueError('Accepted run must not have failure reason')
        else:
            if row.get('evaluation') is not None or row.get('volume_sha256') is not None or not isinstance(row.get('reason'), str) or not row['reason'].strip():
                raise ValueError('Missing failure reason or unexpected quality')
            if status == 'late' and (acceptance is None or acceptance <= row['budget_ms']):
                raise ValueError('Late status inconsistent with deadline')
            per_age = None
        runs.append({**row, 'mean_rmse_over_starts': per_age})
    include_gsa = data.get('include_gsa', False)
    if type(include_gsa) is not bool or (not include_gsa and any(r['arm'] == 'gsa' for r in runs)):
        raise ValueError('GSA inclusion must be explicit')
    arms = ARMS if include_gsa else ARMS[:-1]
    expected = {(arm, root, budget, rep) for arm in arms for root in SEEDS for budget in BUDGETS for rep in REPS}
    missing = [{'arm': a, 'root': r, 'budget_ms': b, 'repetition': p} for a, r, b, p in sorted(expected - seen)]
    comparisons = []
    for budget in BUDGETS:
        for other in (('stratified', 'white', 'gsa') if include_gsa else ('stratified', 'white')):
            for root in SEEDS:
                for age in AGES:
                    def observations(arm):
                        return [r['mean_rmse_over_starts'][str(age)] for r in runs if r['arm'] == arm and r['root'] == root and r['budget_ms'] == budget and r['status'] == 'accepted']
                    h, c = observations('hsn'), observations(other)
                    hmean, cmean = (sum(h) / len(h) if h else None), (sum(c) / len(c) if c else None)
                    comparisons.append({'budget_ms': budget, 'control': other, 'root': root, 'age': age,
                                        'hsn_accepted_repetitions': len(h), 'control_accepted_repetitions': len(c),
                                        'hsn_mean_rmse': hmean, 'control_mean_rmse': cmean,
                                        'hsn_minus_control': hmean - cmean if hmean is not None and cmean is not None else None})
    counts = {status: sum(r['status'] == status for r in runs) for status in ('accepted', 'late', 'null', 'failed')}
    return {'schema': 'phase2-scalar-aggregate-v1', 'runs': runs, 'status_counts': counts, 'missing_runs': missing,
            'root_comparisons': comparisons,
            'interpretation': 'GSA is a separate complete-method control, not an initializer ablation. Per-root descriptive means over accepted repetitions; missing/late/failure counts are explicit. Repetitions are timing observations, not independent noise roots. Differences with incomplete repetitions are conditional on acceptance; no parity or causal inference.'}


def main():
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    data = json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8-sig'))
    result = aggregate(data)
    with pathlib.Path(sys.argv[2]).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
