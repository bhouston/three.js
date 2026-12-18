import json
import pathlib
import unittest

import numpy as np

from candidate_spectra import decibels, low_power

HERE = pathlib.Path(__file__).resolve().parent


class CandidateSpectraTests(unittest.TestCase):
    def test_low_frequency_band(self):
        x = np.arange(128)
        field = np.broadcast_to(np.cos(2 * np.pi * x / 128), (128, 128))
        self.assertAlmostEqual(low_power(field), 2 * (128 ** 2 / 2) ** 2 / 128)
        outside = np.broadcast_to(np.cos(2 * np.pi * 16 * x / 128), (128, 128))
        self.assertLess(low_power(outside), 1e-20)
        self.assertEqual(low_power(np.ones((128, 128))), 0)
        with self.assertRaises(ValueError):
            low_power(np.ones((4, 4)))

    def test_db_zero_and_ratio(self):
        self.assertIsNone(decibels(0, 1))
        self.assertAlmostEqual(decibels(.01, 1), -20)
        for power, reference in [(-1, 1), (1, 0), (float('nan'), 1)]:
            with self.assertRaises(ValueError):
                decibels(power, reference)

    def test_saved_hsn_conditions(self):
        obj = json.loads((HERE / 'candidate-hsn-spectra.json').read_text(encoding='utf-8-sig'))
        self.assertTrue(obj['hsn_reference_checked'])
        self.assertEqual(len(obj['scalar_results']), 32)
        self.assertEqual(len(obj['threshold_results']), 16)
        for seed in range(1, 5):
            self.assertEqual([r['frame'] for r in obj['threshold_results'] if r['root_seed'] == seed], [0, 1, 7, 100])
        self.assertEqual({r['root_seed'] for r in obj['scalar_results']}, {1, 2, 3, 4})


if __name__ == '__main__':
    unittest.main()
