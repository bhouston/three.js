import json
import pathlib
import unittest

import numpy as np

from candidate_filter_grid import FILTERS, THRESHOLDS, filtered, reset_grid

HERE = pathlib.Path(__file__).resolve().parent


class CandidateFilterGridTests(unittest.TestCase):
    def test_constant_candidate_and_all_filters(self):
        def sampler(dimensions, seed, x, y, frame):
            return np.full((dimensions, *np.broadcast_shapes(x.shape, y.shape, np.shape(frame))), .5)
        results = reset_grid(sampler, 1, 0)
        self.assertEqual(len(results), 12)
        expected = [(float(.5 < a and .5 < b) - a * b) ** 2 for a, b in THRESHOLDS]
        for row in results:
            np.testing.assert_allclose(row['mse_by_threshold'], expected, atol=1e-14, rtol=1e-14)
            self.assertAlmostEqual(row['pooled_rmse'], np.sqrt(np.mean(expected)))

    def test_periodic_filter_conserves_mean(self):
        impulse = np.zeros((1, 128, 128))
        impulse[0, 0, 0] = 1
        for name in FILTERS:
            self.assertAlmostEqual(filtered(impulse, name).sum(), 1)
        with self.assertRaises(ValueError):
            filtered(impulse, 'other')
        with self.assertRaises(ValueError):
            reset_grid(lambda *args: self.fail('must not run'), 5, 0)

    def test_recorded_hsn_coverage(self):
        obj = json.loads((HERE / 'candidate-hsn-filter-grid.json').read_text(encoding='utf-8-sig'))
        self.assertTrue(obj['hsn_reference_checked'])
        self.assertEqual(len(obj['results']), 192)
        keys = {(r['root_seed'], r['start'], r['frames'], r['filter']) for r in obj['results']}
        self.assertEqual(len(keys), 192)
        self.assertEqual({r['root_seed'] for r in obj['results']}, {1, 2, 3, 4})
        for row in obj['results']:
            self.assertEqual(len(row['mse_by_threshold']), 16)
            self.assertAlmostEqual(row['pooled_rmse'], np.sqrt(np.mean(row['mse_by_threshold'])))


if __name__ == '__main__':
    unittest.main()
