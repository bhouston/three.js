"""Check spatial window and autocorrelation replay coverage."""
import json
from pathlib import Path
import unittest
import numpy as np

HERE = Path(__file__).resolve().parent


class SpatialWindowReplayTests(unittest.TestCase):
    def test_recorded_coverage_and_offset_maximum(self):
        for sampler in ('fast', 'ign', 'r2', 'bayer'):
            data = json.loads((HERE / f'spatial-window-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(data['sampler'], sampler)
            self.assertEqual(data['checked_cells'], 280)
            self.assertLess(data['max_absolute_difference'], 1e-14)
            self.assertEqual(len(data['result']['acorr']), 8)
            for width in ('2', '4', '8', '16'):
                values = data['result']['win'][width]
                offsets = np.asarray(values['by_offset'])
                self.assertEqual(offsets.shape, (8, 8))
                self.assertTrue(np.isfinite(offsets).all())
                self.assertAlmostEqual(values['worst_offset'], offsets.max(), places=14)


if __name__ == '__main__':
    unittest.main()
