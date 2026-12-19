"""Checks for the joint-distribution statistics."""
import importlib.util
import pathlib
import unittest
import numpy as np

spec = importlib.util.spec_from_file_location('pair_dependence', pathlib.Path(__file__).with_name('pair_dependence.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class PairDependenceTest(unittest.TestCase):
    def test_uniform_cartesian_grid(self):
        a, b = np.meshgrid((np.arange(8) + .5) / 8, (np.arange(8) + .5) / 8)
        r, chi = module.statistics(np.stack([a.ravel(), b.ravel()]), 0)
        self.assertAlmostEqual(r, 0)
        self.assertEqual(chi, 0)

    def test_perfect_correlation(self):
        a = (np.arange(8) + .5) / 8
        r, chi = module.statistics(np.stack([a, a]), 0)
        self.assertAlmostEqual(r, 1)
        self.assertAlmostEqual(chi, 56 / 63)

    def test_constant_fails(self):
        with self.assertRaises(ValueError):
            module.statistics(np.zeros((2, 10)), 0)


if __name__ == '__main__':
    unittest.main()
