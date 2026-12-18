"""Check historical four-value C/H replay coverage and diagnostic ranges."""
import json
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent
PAIRS = {'1-2', '1-3', '1-4', '2-3', '2-4', '3-4'}


class TemporalCFourReplayTests(unittest.TestCase):
    def test_recorded_coverage(self):
        for sampler in ('hsn', 'white', 'fast'):
            data = json.loads((HERE / f'temporal-c-four-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(data['sampler'], sampler)
            self.assertEqual(data['checked_cells'], 34)
            self.assertLess(data['max_absolute_difference'], 1e-14)
            row = data['result']
            self.assertEqual(len(row['disc']), 9)
            self.assertTrue(all(0 <= x <= 1 for x in row['disc']))
            for field in ('t_r', 's_r', 't_chi', 's_chi'):
                self.assertEqual(set(row[field]), PAIRS)
                self.assertTrue(all(x >= 0 for x in row[field].values()))
            self.assertGreaterEqual(row['t_chi4'], 0)


if __name__ == '__main__':
    unittest.main()
