"""Independent invariance tests for FAST D2 spectral calculations."""
import importlib.util
import pathlib
import unittest

import numpy as np

spec = importlib.util.spec_from_file_location('fast_spatial_d2', pathlib.Path(__file__).with_name('fast_spatial_d2.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class FastSpatialD2Check(unittest.TestCase):
    def test_parseval(self):
        y, x = np.mgrid[:128, :128]
        field = np.sin(2 * np.pi * 7 * x / 128) + .25 * np.cos(2 * np.pi * 11 * y / 128)
        power = module.periodogram(field[None])[0]
        self.assertAlmostEqual(float(power.sum()), float(12 * np.var(field) * field.size), places=8)

    def test_rotate_preserves_peak_and_ring_metrics(self):
        rng = np.random.default_rng(0)
        stack = rng.random((8, 128, 128))
        original = module.measure(stack)
        rotated = module.measure(np.rot90(stack, axes=(-2, -1)))
        for key in original:
            self.assertAlmostEqual(original[key], rotated[key], places=11)


if __name__ == '__main__':
    unittest.main()
