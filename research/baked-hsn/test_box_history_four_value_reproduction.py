import json
import pathlib
import unittest

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


class FourValueBoxHistoryTests(unittest.TestCase):
    def test_archive_coverage_and_aggregation(self):
        for sampler in ('hsn', 'white', 'fast'):
            obj = json.loads((HERE / f'box-history-four-value-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(obj['sampler'], sampler)
            self.assertEqual(obj['checked_cells'], 440)
            self.assertEqual(obj['max_absolute_difference'], 0)
            self.assertEqual(len(obj['per']), 19)
            self.assertEqual(len(obj['agg']), 3)
            self.assertNotIn('elapsed_seconds', obj)
            for row in obj['per'].values():
                self.assertEqual(len(row), 20)
            for key, value in obj['agg']['all'].items():
                self.assertAlmostEqual(value, np.sqrt(np.mean([r[key] ** 2 for r in obj['per'].values()])))


if __name__ == '__main__':
    unittest.main()
