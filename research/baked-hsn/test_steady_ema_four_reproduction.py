"""Validate four-value EMA replay coverage and pooled group arithmetic."""
import json
from pathlib import Path
import unittest

import numpy as np

HERE = Path(__file__).resolve().parent


class FourValueSteadyEmaReplayTests(unittest.TestCase):
    def test_recorded_coverage_and_group_pooling(self):
        for sampler in ('hsn', 'white', 'fast'):
            data = json.loads((HERE / f'steady-ema-four-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(data['sampler'], sampler)
            self.assertEqual(data['checked_cells'], 264)
            self.assertLess(data['max_absolute_difference'], 1e-14)
            self.assertEqual(len(data['per']), 19)
            self.assertEqual(set(data['agg']), {'joint', 'pair', 'all'})
            for key, value in data['agg']['all'].items():
                expected = np.sqrt(np.mean([row[key] ** 2 for row in data['per'].values()]))
                self.assertAlmostEqual(value, expected, places=14)
            self.assertTrue(all(np.isfinite(value) and value >= 0
                                for groups in (data['per'], data['agg'])
                                for measures in groups.values() for value in measures.values()))


if __name__ == '__main__':
    unittest.main()
