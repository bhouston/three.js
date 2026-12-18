import unittest

import numpy as np

from spectral_ensemble_dev import metrics


class SpectralEnsembleTests(unittest.TestCase):
    def test_four_aligned_sinusoids_produce_two_symmetric_peaks(self):
        y, x = np.mgrid[:128, :128]
        field = 0.5 + 0.25 * np.cos(2 * np.pi * x * 8 / 128)
        fields = np.stack([field] * 4)
        result = metrics(fields, fields)
        self.assertAlmostEqual(result['peak_value'], 0.5, places=12)
        self.assertGreater(result['ani_mean_db'], 0)
        self.assertTrue(all(np.isfinite(v) for v in result.values()))

    def test_power_is_averaged_before_peak_measurement(self):
        y, x = np.mgrid[:128, :128]
        fields = np.stack([0.5 + 0.25 * np.cos(2 * np.pi * (x * freq) / 128) for freq in (8, 9, 10, 11)])
        self.assertAlmostEqual(metrics(fields, fields)['peak_value'], 0.125, places=12)


if __name__ == '__main__':
    unittest.main()
