"""Synthetic aggregation tests only: no GPU, sampler or quality runs."""
import copy
import unittest

from candidate_flatfield import AGES, STARTS
from phase2_aggregate import aggregate
from phase2_scalar_volume import THRESHOLDS


def accepted(arm, root=1, budget=100, rep=0, mse=.04):
    sha = 'a' * 64
    cells = [{'start': st, 'age': age, 'threshold': t, 'mse': mse} for st in STARTS for age in AGES for t in THRESHOLDS]
    pooled = [{'start': st, 'age': age, 'rmse': mse ** .5} for st in STARTS for age in AGES]
    return {'arm': arm, 'root': root, 'budget_ms': budget, 'repetition': rep, 'status': 'accepted',
            'acceptance_ms': 80, 'external_ms': 300, 'reason': None, 'volume_sha256': sha,
            'evaluation': {'root': root, 'volume_sha256': sha, 'threshold_rows': cells, 'pooled': pooled}}


def data(*rows):
    return {'schema': 'phase2-scalar-runs-v1', 'runs': list(rows)}


class AggregateTests(unittest.TestCase):
    def test_roots_not_timing_repetitions_and_missingness(self):
        h1 = accepted('hsn', mse=.04)
        h2 = accepted('hsn', rep=1, mse=.16)
        cold = accepted('white', mse=.01)
        fail = {'arm': 'stratified', 'root': 1, 'budget_ms': 100, 'repetition': 0, 'status': 'failed',
                'acceptance_ms': None, 'external_ms': 32, 'reason': 'synthetic failure', 'volume_sha256': None, 'evaluation': None}
        out = aggregate(data(h1, h2, cold, fail))
        self.assertEqual(out['status_counts'], {'accepted': 3, 'late': 0, 'null': 0, 'failed': 1})
        self.assertEqual(len(out['missing_runs']), 140)
        compare = next(c for c in out['root_comparisons'] if c['root'] == 1 and c['budget_ms'] == 100 and c['control'] == 'white' and c['age'] == 1)
        self.assertAlmostEqual(compare['hsn_mean_rmse'], .3)
        self.assertAlmostEqual(compare['hsn_minus_control'], .2)
        self.assertEqual(compare['hsn_accepted_repetitions'], 2)
        self.assertEqual(compare['control_accepted_repetitions'], 1)
        missing = next(c for c in out['root_comparisons'] if c['root'] == 1 and c['budget_ms'] == 100 and c['control'] == 'stratified' and c['age'] == 1)
        self.assertIsNone(missing['hsn_minus_control'])
        self.assertEqual(out['runs'][3]['reason'], 'synthetic failure')

    def test_duplicate_and_malformed_rejected(self):
        row = accepted('hsn')
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            aggregate(data(row, copy.deepcopy(row)))
        for field, value in (('root', 5), ('root', True), ('repetition', 3), ('budget_ms', 15), ('status', 'unknown'), ('acceptance_ms', float('nan'))):
            broken = copy.deepcopy(row)
            broken[field] = value
            with self.assertRaises(ValueError):
                aggregate(data(broken))
        broken = copy.deepcopy(row)
        broken['evaluation']['threshold_rows'].pop()
        with self.assertRaisesRegex(ValueError, 'coverage'):
            aggregate(data(broken))
        broken = copy.deepcopy(row)
        broken['evaluation']['pooled'][0]['rmse'] = 100
        with self.assertRaisesRegex(ValueError, 'RMSE'):
            aggregate(data(broken))
        broken = copy.deepcopy(row)
        broken['evaluation']['volume_sha256'] = 'b' * 64
        with self.assertRaisesRegex(ValueError, 'hash'):
            aggregate(data(broken))

    def test_late_and_null_do_not_get_quality(self):
        row = {'arm': 'white', 'root': 2, 'budget_ms': 10, 'repetition': 0, 'status': 'late', 'acceptance_ms': 11,
               'external_ms': 100, 'reason': 'deadline', 'volume_sha256': None, 'evaluation': None}
        out = aggregate(data(row))
        self.assertEqual(out['status_counts']['late'], 1)
        row['acceptance_ms'] = 10
        with self.assertRaisesRegex(ValueError, 'deadline'):
            aggregate(data(row))
        row['status'] = 'null'
        row['acceptance_ms'] = None
        self.assertEqual(aggregate(data(row))['status_counts']['null'], 1)
        row['evaluation'] = {}
        with self.assertRaisesRegex(ValueError, 'quality'):
            aggregate(data(row))


if __name__ == '__main__':
    unittest.main()
