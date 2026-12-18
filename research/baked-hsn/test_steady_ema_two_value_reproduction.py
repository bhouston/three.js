import json
import pathlib
import unittest

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


class TwoValueSteadyEMATests(unittest.TestCase):
    def test_coverage_and_all_group_pooling(self):
        for sampler in ('hsn', 'white', 'fast'):
            obj = json.loads((HERE / f'steady-ema-two-value-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(obj['sampler'], sampler)
            self.assertEqual(obj['checked_cells'], 216)
            self.assertEqual(obj['max_absolute_difference'], 0)
            self.assertEqual(len(obj['per']), 14)
            self.assertEqual(len(obj['agg']), 4)
            self.assertGreater(obj['elapsed_seconds_excluding_interpreter_start_and_json_serialization'], 0)
            for key, value in obj['agg']['all'].items():
                self.assertAlmostEqual(value, np.sqrt(np.mean([entry[key] ** 2 for entry in obj['per'].values()])))
            for row in obj['per'].values():
                self.assertEqual(len(row), 12)


if __name__ == '__main__':
    unittest.main()
