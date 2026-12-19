"""Check historical G replay coverage and diversity ranges."""
import json
from pathlib import Path
import unittest

HERE = Path(__file__).resolve().parent
STARTS = (0, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000, 1000000000, 4000000000)


class TemporalGReplayTests(unittest.TestCase):
    def test_recorded_coverage(self):
        for sampler in ('hsn', 'white', 'fast'):
            data = json.loads((HERE / f'temporal-g-{sampler}.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(data['sampler'], sampler)
            self.assertEqual(data['checked_cells'], 50)
            self.assertLess(data['max_absolute_difference'], 1e-14)
            for start in STARTS:
                row = data['result']
                for dims in (1, 2):
                    self.assertGreaterEqual(row[f'{dims}d/{start}'], 0)
                self.assertTrue(1 <= row[f'distinct_t/{start}'] <= 64)
                self.assertTrue(1 <= row[f'distinct_s/{start}'] <= 4096)
                self.assertTrue(0 <= row[f'repeat/{start}'] <= 1)


if __name__ == '__main__':
    unittest.main()
