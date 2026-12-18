import json
import pathlib
import unittest

HERE = pathlib.Path(__file__).resolve().parent


class TemporalX4Tests(unittest.TestCase):
    def test_historical_subset_coverage(self):
        obj = json.loads((HERE / 'temporal-x4-reproduction.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(obj['checked_cells'], 138)
        self.assertLess(obj['max_absolute_difference'], 1e-14)
        self.assertEqual(set(obj['results']), {'1', '2', '4'})
        for rows in obj['results'].values():
            self.assertEqual(set(rows), {'HSN', 'A. Hash + R_d'})
            for row in rows.values():
                self.assertEqual(len(row['history']), 20)
                self.assertEqual(len(row['per_pixel']), 3)
                self.assertTrue(all(v > 0 for v in row['history'].values()))


if __name__ == '__main__':
    unittest.main()
