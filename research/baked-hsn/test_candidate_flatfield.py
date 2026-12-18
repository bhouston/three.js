import unittest

import numpy as np

from candidate_flatfield import PREFIXES, prefix_metrics, quantized_samples, reset_metrics


class CandidateFlatfieldTests(unittest.TestCase):
    def test_shape_quantization_and_coordinate_broadcast(self):
        def sampler(dimensions, seed, x, y, frames):
            return np.full((dimensions, *np.broadcast_shapes(x.shape, y.shape, frames.shape)), .5)
        x = np.arange(2)[None, None, :]
        y = np.arange(3)[None, :, None]
        frames = np.arange(4)[:, None, None]
        actual = quantized_samples(sampler, 2, 1, x, y, frames)
        self.assertEqual(actual.shape, (2, 4, 3, 2))
        np.testing.assert_array_equal(actual, np.full(actual.shape, 128.5 / 256))

    def test_reject_invalid_candidates_and_heldout_roots(self):
        x = np.arange(2)
        for invalid in (np.array([0., 1.]), np.array([0., np.nan]), np.array([0., -.01]), np.array([0, 0])):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                quantized_samples(lambda *args: invalid[None], 1, 1, x, 0, 0)
        with self.assertRaisesRegex(ValueError, 'shape'):
            quantized_samples(lambda *args: np.zeros((2, 2)), 1, 1, x, 0, 0)
        with self.assertRaisesRegex(ValueError, 'development'):
            quantized_samples(lambda *args: self.fail('candidate must not be called'), 1, 5, x, 0, 0)

    def test_constant_field_prefix_convergence(self):
        def sampler(dimensions, seed, x, y, frames):
            return np.full((dimensions, *np.broadcast_shapes(x.shape, y.shape, frames.shape)), .5)
        result = prefix_metrics(sampler, [('identity', None, lambda u: u[0], 0)], 1, 1)
        expected = (128.5 / 256) ** 2
        np.testing.assert_allclose(result['mse_by_integrand']['identity'], [expected] * len(PREFIXES), rtol=1e-14)
        np.testing.assert_allclose(result['pooled_rmse'], [128.5 / 256] * len(PREFIXES), rtol=1e-14)

    def test_alternating_prefix_lengths(self):
        def sampler(dimensions, seed, x, y, frames):
            data = np.where(frames % 2 == 0, .25, .75)
            return np.broadcast_to(data, (dimensions, *np.broadcast_shapes(x.shape, y.shape, frames.shape)))
        result = prefix_metrics(sampler, [('identity', None, lambda u: u[0], 0)], 1, 1)
        expected_means = [64.5 / 256] + [128.5 / 256] * (len(PREFIXES) - 1)
        np.testing.assert_allclose(result['pooled_rmse'], expected_means, rtol=1e-14)

    def test_constant_field_ema_and_filter(self):
        def sampler(dimensions, seed, x, y, frames):
            return np.full((dimensions, *np.broadcast_shapes(x.shape, y.shape, frames.shape)), .5)
        result = reset_metrics(sampler, [('identity', None, lambda u: u[0], 0)], 1, 1, 0)
        expected = (128.5 / 256) ** 2
        np.testing.assert_allclose(result['mse_by_integrand']['identity'], [expected] * 4, rtol=1e-14)
        np.testing.assert_allclose(result['pooled_rmse'], [128.5 / 256] * 4, rtol=1e-14)
        with self.assertRaises(ValueError):
            reset_metrics(sampler, [], 1, 1, 9)


if __name__ == '__main__':
    unittest.main()
