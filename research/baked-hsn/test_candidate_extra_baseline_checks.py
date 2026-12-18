import json
import pathlib
import unittest

import numpy as np

from candidate_extra_baseline_checks import expected_white_grid, expected_white_scalar, verify_close

HERE = pathlib.Path(__file__).resolve().parent


class ConstantNoise:
    def white(self, x, y, frame, dimensions, salt):
        return np.full((dimensions, *np.broadcast_shapes(np.shape(x), np.shape(y), np.shape(frame))), .5)


class ExtraBaselineChecksTests(unittest.TestCase):
    def test_constant_white_grid_and_heldout_guard(self):
        result = expected_white_grid(ConstantNoise(), 1, 0)
        self.assertEqual(len(result), 12)
        thresholds = [(a, b) for a in (.2, .4, .6, .8) for b in (.2, .4, .6, .8)]
        expected = [(float(.5 < a and .5 < b) - a * b) ** 2 for a, b in thresholds]
        for values in result.values():
            np.testing.assert_allclose(values['mse_by_threshold'], expected, rtol=1e-14, atol=1e-14)
        with self.assertRaises(ValueError):
            expected_white_grid(ConstantNoise(), 5, 0)
        with self.assertRaises(ValueError):
            expected_white_scalar(ConstantNoise(), 5, 0)

    def test_mismatch_rejected(self):
        verify_close([1., 2.], [1., 2.], 'same')
        with self.assertRaisesRegex(ValueError, 'Mismatch'):
            verify_close([1., 2.], [1., 3.], 'different')

    def test_recorded_condition_coverage(self):
        obj = json.loads((HERE / 'candidate-extra-baseline-checks.json').read_text(encoding='utf-8-sig'))
        for kind in ('fast', 'white'):
            row = obj['results'][kind]
            self.assertEqual(row['scalar_spectrum_conditions'], 32)
            self.assertEqual(row['threshold_spectrum_conditions'], 16)
            self.assertEqual(row['filter_grid_conditions'], 192)


if __name__ == '__main__':
    unittest.main()
