import json
from pathlib import Path
import unittest

import numpy as np

HERE = Path(__file__).resolve().parent


class CprksResultsTests(unittest.TestCase):
    def test_integrand_pooling_and_development_seed_coverage(self):
        result = json.loads((HERE / 'cprks-baseline.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(result['js_reference_vector_count'], 180)
        for dimensions in ('1', '2'):
            seeds = result['results'][dimensions]
            self.assertEqual([r['seed'] for r in seeds], [1, 2, 3, 4])
            for run in seeds:
                self.assertEqual([r['start'] for r in run['reset']], [0, 8, 16, 24])
                for result_set in [run['prefix'], *run['reset']]:
                    mses = np.array(list(result_set['mse_by_integrand'].values()))
                    self.assertEqual(mses.shape[0], 10 if dimensions == '1' else 14)
                    np.testing.assert_allclose(np.sqrt(mses.mean(axis=0)), result_set['pooled_rmse'], rtol=1e-14)

    def test_recorded_four_seed_means(self):
        result = json.loads((HERE / 'cprks-baseline.json').read_text(encoding='utf-8-sig'))
        expected = {'1': [.11023232, .05982354, .03622551, .01646135],
                    '2': [.11098038, .06945449, .03762194, .02513723]}
        for dimensions, target in expected.items():
            reset = np.array([[w['pooled_rmse'] for w in seed['reset']] for seed in result['results'][dimensions]])
            np.testing.assert_allclose(reset.mean(axis=(0, 1)), target, atol=5e-9, rtol=0)


if __name__ == '__main__':
    unittest.main()
