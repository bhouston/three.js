"""Check the new threshold-grid output against the independently recorded sigma-1 baseline."""
import json
import pathlib
import unittest

HERE = pathlib.Path(__file__).resolve().parent


class FilterGridCheck(unittest.TestCase):
    def test_sigma1_baseline(self):
        new = json.loads((HERE / 'two-value-filter-grid.json').read_text(encoding='utf-8-sig'))
        old = json.loads((HERE / 'box-thresholds.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(new['thresholds'], old['thresholds'])
        checks = 0
        for row in new['results']:
            if row['filter'] != 'gaussian1':
                continue
            matches = [previous for previous in old['results']
                       if previous['sampler'] == row['sampler'] and previous['seed'] == row['root_seed']
                       and previous['start'] == row['start'] and previous['frames'] == row['frames']]
            self.assertEqual(len(matches), 1)
            for actual, expected in zip(row['mse_by_threshold'], matches[0]['mse_by_threshold']):
                self.assertAlmostEqual(actual, expected, places=14)
                checks += 1
        self.assertEqual(checks, 1280)


if __name__ == '__main__':
    unittest.main()
