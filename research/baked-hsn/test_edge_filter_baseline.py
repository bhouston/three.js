"""Sanity checks for the fixed-guide filter and periodic edge construction."""
import importlib.util
import pathlib
import unittest
import numpy as np

spec = importlib.util.spec_from_file_location('edge_filter', pathlib.Path(__file__).with_name('edge_filter_baseline.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class EdgeFilterTest(unittest.TestCase):
    def test_constant_is_preserved(self):
        guide = np.arange(64).reshape(8, 8) / 64
        np.testing.assert_allclose(module.atrous(np.full((8, 8), 0.3), guide), 0.3, atol=1e-14)

    def test_guide_reduces_boundary_leakage(self):
        guide = np.zeros((32, 32))
        guide[:, 16:] = 1
        filtered = module.atrous(guide, guide)
        self.assertLess(np.max(np.abs(filtered - guide)), 1e-15)
        blurred = module.atrous(guide, np.zeros_like(guide))
        self.assertGreater(np.max(np.abs(blurred - guide)), .1)


if __name__ == '__main__':
    unittest.main()
