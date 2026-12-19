import json
import pathlib
import unittest

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


class TemporalStabilityTests(unittest.TestCase):
    def test_exact_archive_and_coverage(self):
        obj = json.loads((HERE / 'temporal-stability-reproduction.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(obj['max_absolute_difference'], {'hsn': 0.0, 'white': 0.0, 'fast': 0.0})
        for sampler in ('hsn', 'white', 'fast'):
            for dimension, count in [('1', 10), ('2', 14), ('4', 19)]:
                row = obj['results'][sampler][dimension]
                self.assertEqual(len(row['per']), count)
                for value in [*row['per'].values(), *row['agg'].values()]:
                    self.assertEqual(len(value), 6)
                    for fl in ('none', 'gauss1'):
                        key = 'ema0.1/' + fl
                        self.assertGreaterEqual(value[key], value[key + '/fixed'] - 1e-8)
                        self.assertGreaterEqual(value[key + '/flicker'], 0)

    def test_all_group_rms_aggregation(self):
        obj = json.loads((HERE / 'temporal-stability-reproduction.json').read_text(encoding='utf-8-sig'))
        for sampler in ('hsn', 'white', 'fast'):
            for dim in ('1', '2', '4'):
                row = obj['results'][sampler][dim]
                for key, value in row['agg']['all'].items():
                    self.assertAlmostEqual(value, np.sqrt(np.mean([entry[key] ** 2 for entry in row['per'].values()])))


if __name__ == '__main__':
    unittest.main()
