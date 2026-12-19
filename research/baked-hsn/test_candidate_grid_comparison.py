import copy
import json
import pathlib
import unittest

from candidate_grid_comparison import compare

HERE = pathlib.Path(__file__).resolve().parent


class CandidateGridComparisonTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.candidate = json.loads((HERE / 'candidate-hsn-filter-grid.json').read_text(encoding='utf-8-sig'))
        cls.reference = json.loads((HERE / 'two-value-filter-grid.json').read_text(encoding='utf-8-sig'))

    def test_aligned_fixed_atlas_and_root_summaries(self):
        obj = compare(self.candidate, self.reference)
        self.assertEqual(len(obj['conditions']), 192)
        self.assertEqual(len(obj['root_summaries']), 48)
        for result in obj['root_summaries']:
            subset = [r for r in obj['conditions'] if r['root_seed'] == result['root_seed'] and r['frames'] == result['frames'] and r['filter'] == result['filter']]
            self.assertEqual(len(subset), 4)
            a = sum(r['candidate_rmse'] for r in subset) / 4
            b = sum(r['fast_rmse'] for r in subset) / 4
            self.assertAlmostEqual(result['relative_difference_of_means'], (a - b) / b)

    def test_rejects_duplicates_missing_and_heldout(self):
        for mode in ('duplicate', 'missing', 'heldout', 'badvalue', 'protocol'):
            obj = copy.deepcopy(self.candidate)
            if mode == 'duplicate':
                obj['results'].append(obj['results'][0])
            elif mode == 'missing':
                obj['results'].pop()
            elif mode == 'heldout':
                obj['results'][0]['root_seed'] = 5
            elif mode == 'badvalue':
                obj['results'][0]['pooled_rmse'] = 123
            else:
                obj['protocol'] = 'other'
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                compare(obj, self.reference)

    def test_rejects_missing_reference(self):
        ref = copy.deepcopy(self.reference)
        ref['results'] = [r for r in ref['results'] if not (r['sampler'] == 'fast' and r['start'] == 0)]
        with self.assertRaisesRegex(ValueError, 'FAST conditions'):
            compare(self.candidate, ref)


if __name__ == '__main__':
    unittest.main()
