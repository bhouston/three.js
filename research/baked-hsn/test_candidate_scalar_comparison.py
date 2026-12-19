import copy
import json
import math
import pathlib
import unittest

from candidate_scalar_comparison import THRESHOLDS, compare

HERE = pathlib.Path(__file__).resolve().parent


class CandidateScalarComparisonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.candidate = json.loads((HERE / 'candidate-hsn-equivalence.json').read_text(encoding='utf-8-sig'))
        cls.reference = json.loads((HERE / 'one-value-quantized.json').read_text(encoding='utf-8-sig'))

    def test_threshold_only_and_window_aggregation(self):
        result = compare(self.candidate, self.reference)
        self.assertEqual(len(result['conditions']), 64)
        self.assertEqual(len(result['root_summaries']), 16)
        first = result['conditions'][0]
        row = next(r for r in self.candidate['results'] if r['dimensions'] == 1 and r['root_seed'] == 1 and r['start'] == 0)
        expected = math.sqrt(sum(row['mse_by_integrand'][k][0] for k in THRESHOLDS) / 7)
        self.assertAlmostEqual(first['candidate_threshold_rmse'], expected)
        self.assertNotAlmostEqual(first['candidate_threshold_rmse'], row['pooled_rmse'][0])
        for summary in result['root_summaries']:
            rows = [r for r in result['conditions'] if r['root_seed'] == summary['root_seed'] and r['frames'] == summary['frames']]
            a = sum(r['candidate_threshold_rmse'] for r in rows) / 4
            b = sum(r['fast_threshold_rmse'] for r in rows) / 4
            self.assertAlmostEqual(summary['relative_difference_of_means'], (a - b) / b)

    def test_rejects_bad_candidate_and_heldout(self):
        for mode in ('duplicate', 'missing', 'heldout', 'badvalue', 'missing_integrand', 'protocol'):
            obj = copy.deepcopy(self.candidate)
            if mode == 'duplicate':
                obj['results'].append(obj['results'][0])
            elif mode == 'missing':
                obj['results'].pop()
            elif mode == 'heldout':
                obj['results'][0]['root_seed'] = 5
            elif mode == 'badvalue':
                obj['results'][0]['mse_by_integrand'][THRESHOLDS[0]][0] = -1
            elif mode == 'missing_integrand':
                del obj['results'][0]['mse_by_integrand'][THRESHOLDS[0]]
            else:
                obj['protocol'] = 'other'
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                compare(obj, self.reference)

    def test_rejects_incomplete_fast_baseline(self):
        ref = copy.deepcopy(self.reference)
        ref['reset_results'] = [r for r in ref['reset_results'] if not (r['sampler'] == 'fast' and r['start'] == 0)]
        with self.assertRaisesRegex(ValueError, 'FAST conditions'):
            compare(self.candidate, ref)


if __name__ == '__main__':
    unittest.main()
