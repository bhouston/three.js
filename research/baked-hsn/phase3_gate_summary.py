"""Prepared summary of the proposed Phase 3 floor gate; disabled pending freeze."""
import json
import math
import pathlib
import re
import sys

from phase3_mask_quality import FRAMES, SIZES

EXECUTION_ENABLED = False
PASSES = (0, 1, 4, 16)
ROOTS = (1, 2, 3, 4)
REPS = (0, 1, 2)


def scalar_mean(metrics, size, root):
    if not isinstance(metrics, dict) or metrics.get('schema') != 'phase3-mask-metrics-v1' or metrics.get('size') != size or metrics.get('root') != root:
        raise ValueError('Metric identity differs')
    if not isinstance(metrics.get('mask_sha256'), str) or re.fullmatch('[0-9a-f]{64}', metrics['mask_sha256']) is None:
        raise ValueError('Invalid mask hash')
    spectra = metrics['spectra']
    if not isinstance(spectra, list) or [row.get('frame') for row in spectra] != list(FRAMES):
        raise ValueError('Spectrum frame inventory differs')
    values = [row['scalar_low_db_to_discrete_white'] for row in spectra]
    if any(v is not None and (isinstance(v, bool) or not isinstance(v, (int, float)) or not math.isfinite(v)) for v in values):
        raise ValueError('Invalid scalar dB')
    return None if any(v is None for v in values) else sum(values) / len(values)


def summarize(records):
    if not isinstance(records, list):
        raise ValueError('Expected record array')
    rows, seen, initial_by_root = [], set(), {}
    for record in records:
        size, root, passes, rep = (record[k] for k in ('size', 'root', 'passes', 'repetition'))
        if any(type(v) is not int for v in (size, root, passes, rep)) or size not in SIZES or root not in ROOTS or passes not in PASSES or rep not in REPS:
            raise ValueError('Invalid record identity')
        identity = (size, root, passes, rep)
        if identity in seen:
            raise ValueError('Duplicate record identity')
        seen.add(identity)
        elapsed = record['elapsed_ms']
        if isinstance(elapsed, bool) or not isinstance(elapsed, (int, float)) or not math.isfinite(elapsed) or elapsed < 0 or type(record['correctness_verified']) is not bool:
            raise ValueError('Invalid timing or correctness status')
        initial = scalar_mean(record['initial'], size, root)
        final = scalar_mean(record['final'], size, root)
        previous = initial_by_root.setdefault((size, root), record['initial'])
        if previous != record['initial']:
            raise ValueError('Initial baseline differs across repetitions or pass counts')
        if passes == 0 and record['initial'] != record['final']:
            raise ValueError('Zero-pass result differs from initial baseline')
        rows.append({'size': size, 'root': root, 'passes': passes, 'repetition': rep, 'elapsed_ms': elapsed,
                     'correctness_verified': record['correctness_verified'], 'initial_db': initial, 'final_db': final,
                     'difference_db': final - initial if final is not None and initial is not None else None,
                     'initial_sha256': record['initial']['mask_sha256'], 'final_sha256': record['final']['mask_sha256']})
    expected = {(s, r, p, rep) for s in SIZES for r in ROOTS for p in PASSES for rep in REPS}
    missing = [{'size': s, 'root': r, 'passes': p, 'repetition': rep} for s, r, p, rep in sorted(expected - seen)]
    roots = []
    for root in ROOTS:
        subset = [r for r in rows if r['size'] == 128 and r['passes'] == 16 and r['root'] == root]
        complete = len(subset) == 3 and all(r['correctness_verified'] and r['difference_db'] is not None for r in subset)
        roots.append({'root': root, 'complete': complete, 'repetitions': len(subset),
                      'initial_db': sum(r['initial_db'] for r in subset) / 3 if complete else None,
                      'final_db': sum(r['final_db'] for r in subset) / 3 if complete else None,
                      'difference_db': sum(r['difference_db'] for r in subset) / 3 if complete else None})
    complete = all(r['complete'] for r in roots)
    mean_difference = sum(r['difference_db'] for r in roots) / 4 if complete else None
    mean_final = sum(r['final_db'] for r in roots) / 4 if complete else None
    meets = mean_difference <= -1 and all(r['difference_db'] <= .5 for r in roots) and mean_final <= -18 if complete else None
    return {'schema': 'phase3-gate-summary-v1', 'records': rows, 'missing': missing, 'gate_roots': roots,
            'mean_difference_db': mean_difference, 'mean_final_db': mean_final,
            'meets_proposed_numeric_conditions': meets,
            'scope': 'Conditional descriptive summary; correctness flags and input provenance are caller assertions, not verified attestations. No FAST parity or 100 ms claim.'}


def main():
    if not EXECUTION_ENABLED:
        raise SystemExit('Phase 3 quality summary disabled pending gate freeze.')
    if len(sys.argv) != 3:
        raise SystemExit('Usage: python phase3_gate_summary.py RECORDS_JSON NEW_OUTPUT')
    result = summarize(json.loads(pathlib.Path(sys.argv[1]).read_text(encoding='utf-8-sig')))
    with pathlib.Path(sys.argv[2]).open('x', encoding='utf8') as stream:
        json.dump(result, stream, indent=2, allow_nan=False)
        stream.write('\n')


if __name__ == '__main__':
    main()
