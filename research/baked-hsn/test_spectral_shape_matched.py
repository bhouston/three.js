import json
import pathlib
import unittest

import numpy as np

from spectral_shape_matched import measure, power

HERE = pathlib.Path(__file__).resolve().parent


class MatchedSpectralShapeTests(unittest.TestCase):
    def test_flat_power_and_scale_invariance(self):
        p = np.ones((128, 128))
        m = measure(p)
        self.assertAlmostEqual(m['anisotropy_db'], -120)
        self.assertAlmostEqual(m['largest_bin_fraction'], 1 / (128 ** 2 - 1))
        self.assertEqual(m, measure(p * 37))

    def test_single_sinusoid_and_parseval(self):
        x = np.arange(128)
        field = np.broadcast_to(np.cos(2 * np.pi * 8 * x / 128), (128, 128))
        p = power(field)
        np.testing.assert_allclose(p.sum(), field.size * ((field - field.mean()) ** 2).sum(), rtol=1e-14)
        self.assertAlmostEqual(measure(p)['largest_bin_fraction'], .5)
        self.assertAlmostEqual(measure(p.T)['largest_bin_fraction'], .5)
        with self.assertRaises(ValueError):
            measure(np.zeros((128, 128)))

    def test_recorded_coverage_and_seed_ensembles(self):
        obj = json.loads((HERE / 'spectral-shape-matched.json').read_text(encoding='utf-8-sig'))
        rows = obj['results']
        self.assertEqual(len(rows), 96)
        self.assertEqual(len(obj['seed_ensembles']), 16)
        for sampler in ('hsn', 'white', 'fast', 'stbn', 'vc_weyl', 'gsa'):
            for frame in (0, 1, 7, 100):
                for field in ('value', 'threshold_0.5'):
                    matches = [r for r in rows if r['sampler'] == sampler and r['frame'] == frame and r['field'] == field]
                    self.assertEqual(len(matches), 4 if sampler in ('hsn', 'white') else 1)
                    self.assertTrue(all(0 < r['largest_bin_fraction'] <= 1 for r in matches))
                    self.assertEqual([r['seed'] for r in matches], [1, 2, 3, 4] if len(matches) == 4 else [None])
        self.assertEqual({r['sampler'] for r in obj['seed_ensembles']}, {'hsn', 'white'})


if __name__ == '__main__':
    unittest.main()
