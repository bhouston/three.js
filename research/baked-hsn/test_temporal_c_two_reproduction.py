"""Check historical two-value C replay coverage and diagnostic ranges."""
import json
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent


class TemporalCTwoReplayTests(unittest.TestCase):
    def test_recorded_coverage(self):
        for sampler in ('hsn', 'white', 'fast'):
            data = json.loads((HERE / f'temporal-c-two-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(data['sampler'], sampler)
            self.assertEqual(data['checked_cells'], 13)
            self.assertLess(data['max_absolute_difference'], 1e-14)
            row = data['result']
            self.assertEqual(len(row['disc']), 9)
            self.assertTrue(all(0 <= x <= 1 for x in row['disc']))
            for field in ('t_r', 's_r'):
                self.assertTrue(0 <= row[field]['1-2'] <= 1)
            for field in ('t_chi', 's_chi'):
                self.assertGreaterEqual(row[field]['1-2'], 0)


if __name__ == '__main__':
    unittest.main()
