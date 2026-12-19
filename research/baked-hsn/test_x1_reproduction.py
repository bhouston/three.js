"""Check X1 result coverage and independent aggregate arithmetic."""
import json
from pathlib import Path
import unittest
import numpy as np

HERE = Path(__file__).resolve().parent


class X1ReplayTests(unittest.TestCase):
    def test_results(self):
        for sampler in ('standard', 'bitrev', 'white', 'fast'):
            data = json.loads((HERE / f'x1-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(data['sampler'], sampler)
            self.assertEqual(data['checked_cells'], 98)
            self.assertLess(data['max_absolute_difference'], 1e-14)
            result = data['result']
            self.assertEqual(len(result['per_pixel']), 5)
            self.assertEqual(len(result['single_per']), 5)
            for flt, values in result['single_per'].items():
                self.assertEqual(len(values), 14)
                self.assertAlmostEqual(result['single'][flt], np.sqrt(np.mean(np.square(list(values.values())))), places=14)
            self.assertEqual(set(result['ema']), {'none', 'box3', 'gauss1'})


if __name__ == '__main__':
    unittest.main()
