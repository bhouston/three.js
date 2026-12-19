"""Synthetic-only tests of reference spread, RMSE and invalid inputs."""
import importlib.util
import pathlib
import sys
import unittest
import numpy as np

here = pathlib.Path(__file__).parent
sys.path.insert(0, str(here))
spec = importlib.util.spec_from_file_location('compare_bound_ssr', here / 'compare_bound_ssr.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class CompareTest(unittest.TestCase):
    def test_known_means_variances_and_candidate_rmse(self):
        old = [np.array([v, v], dtype=float) for v in (0, 2, 4, 6)]
        new = [v + 1 for v in old]
        result = module.compare(old, new, [('sample', 'hsn', np.array([0., 0.]), 4.)])
        self.assertAlmostEqual(result['reference_mean_difference_rms'], 1)
        self.assertAlmostEqual(result['old_seed_variance_mean'], 20 / 3)
        self.assertAlmostEqual(result['new_seed_variance_mean'], 20 / 3)
        self.assertAlmostEqual(result['old_spatial_rms_seed_standard_error'], (5 / 3) ** .5)
        self.assertEqual(result['same_seed_old_new_rms'], [1.] * 4)
        self.assertAlmostEqual(result['candidate_runs'][0]['old_reference_rmse'], 13 ** .5)
        self.assertAlmostEqual(result['candidate_runs'][0]['new_reference_rmse'], 20 ** .5)

    def test_reject_invalid_data(self):
        frames = [np.array([0.])] * 4
        with self.assertRaises(ValueError):
            module.compare(frames[:3], frames, [])
        with self.assertRaises(ValueError):
            module.compare(frames, [np.array([np.nan])] * 4, [])
        with self.assertRaises(ValueError):
            module.compare(frames, frames, [('x', 'hsn', np.array([0.]), -1.)])


if __name__ == '__main__':
    unittest.main()
