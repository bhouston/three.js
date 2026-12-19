"""Tests of filter normalization, periodic boundary and independent reference."""
import unittest
import numpy as np
from numpy.testing import assert_allclose
from scipy.ndimage import gaussian_filter
from filter_histories import filtered


class FilterChecks(unittest.TestCase):
    def test_constant_and_periodic_impulse(self):
        constant = np.ones((13, 13)) * 0.25
        for name in ('gaussian2', 'binomial3'):
            assert_allclose(filtered(constant, name), constant, atol=1e-15)
        impulse = np.zeros((13, 13))
        impulse[0, 0] = 1
        expected = np.zeros_like(impulse)
        for dy, wy in [(-1, 1), (0, 2), (1, 1)]:
            for dx, wx in [(-1, 1), (0, 2), (1, 1)]:
                expected[dy % 13, dx % 13] = wy * wx / 16
        assert_allclose(filtered(impulse, 'binomial3'), expected)

    def test_gaussian_against_explicit_periodic_convolution(self):
        rng = np.random.default_rng(123)
        data = rng.random((21, 23))
        offsets = np.arange(-8, 9)
        weights = np.exp(-offsets ** 2 / 8)
        weights /= weights.sum()
        expected = sum(wx * wy * np.roll(data, (dy, dx), (0, 1))
                       for dy, wy in zip(offsets, weights)
                       for dx, wx in zip(offsets, weights))
        assert_allclose(filtered(data, 'gaussian2'), expected, atol=1e-14)


if __name__ == '__main__':
    unittest.main()
