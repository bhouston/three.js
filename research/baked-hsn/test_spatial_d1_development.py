import json
import pathlib
import unittest

import numpy as np

from spatial_d1_development import CUTS, metrics

HERE = pathlib.Path(__file__).resolve().parent


class SpatialD1Tests(unittest.TestCase):
    def test_low_and_high_sinusoids(self):
        x = np.arange(128)
        low = np.broadcast_to(np.cos(2 * np.pi * x / 128), (1, 128, 128))
        high = np.broadcast_to(np.cos(2 * np.pi * 40 * x / 128), (1, 128, 128))
        lo, hi = metrics(low), metrics(high)
        for cut in CUTS:
            self.assertAlmostEqual(lo['low'][str(cut)], 1.)
            self.assertLess(hi['low'][str(cut)], 1e-25)
            self.assertAlmostEqual(lo['ratio'][str(cut)], 1 / lo['low_white'][str(cut)])
        with self.assertRaises(ValueError):
            metrics(np.ones((1, 128, 128)))

    def test_recorded_subset_and_original_formula(self):
        obj = json.loads((HERE / 'spatial-d1-development.json').read_text(encoding='utf-8-sig'))
        self.assertTrue(obj['fast_archive_checked'])
        self.assertFalse(obj['hsn_white_eight_seed_archive_compared'])
        self.assertEqual(obj['formula_max_absolute_difference'], {'hsn': 0., 'white': 0., 'fast': 0.})
        for row in obj['results'].values():
            for cut in CUTS:
                key = str(cut)
                self.assertAlmostEqual(row['ratio'][key], row['low'][key] / row['low_white'][key])


if __name__ == '__main__':
    unittest.main()
