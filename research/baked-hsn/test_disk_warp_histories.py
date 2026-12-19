import math
import unittest

import numpy as np

from disk_warp_histories import discrete_truth, probes


class DiskWarpTests(unittest.TestCase):
    def test_polar_mapping(self):
        u = np.array([[[.25, 1]], [[0, .25]]], dtype=np.float64)
        values = probes(u)
        np.testing.assert_allclose(values[0], [[.5, 0]], atol=1e-15)
        np.testing.assert_allclose(values[1], [[.25, 0]], atol=1e-15)
        np.testing.assert_array_equal(values[2], [[1, 0]])

    def test_quantized_reference_approaches_analytic_disk_integrals(self):
        truth = discrete_truth()
        self.assertAlmostEqual(truth[0], 0, places=14)
        self.assertAlmostEqual(truth[1], .25, places=14)
        continuous = (math.acos(.3) - .3 * math.sqrt(1 - .3 ** 2)) / math.pi
        self.assertLess(abs(truth[2] - continuous), .001)


if __name__ == '__main__':
    unittest.main()
