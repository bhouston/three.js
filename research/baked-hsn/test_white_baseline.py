"""Sanity-check white-noise first-frame error against the discrete-filter prediction."""
import json
import math
import pathlib
import unittest

import numpy as np
from scipy.ndimage import gaussian_filter

HERE = pathlib.Path(__file__).resolve().parent


class WhiteBaselineCheck(unittest.TestCase):
    def test_threshold_first_frame(self):
        result = json.loads((HERE / 'white-baseline.json').read_text(encoding='utf-8-sig'))
        impulse = np.zeros((128, 128))
        impulse[0, 0] = 1
        kernel = gaussian_filter(impulse, 1, mode='wrap', truncate=4)
        # At a half threshold, 128 of 256 bin centers pass exactly.
        prediction = math.sqrt(.25 * np.sum(kernel ** 2))
        for seed in result['results']['1']:
            for window in seed['reset']:
                observed = math.sqrt(window['mse_by_integrand']['u<0.5000'][0])
                self.assertLess(abs(observed / prediction - 1), .08)


if __name__ == '__main__':
    unittest.main()
