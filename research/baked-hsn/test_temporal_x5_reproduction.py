import json
import pathlib
import unittest

HERE = pathlib.Path(__file__).resolve().parent


class TemporalX5Tests(unittest.TestCase):
    def test_archive_coverage_and_phases(self):
        obj = json.loads((HERE / 'temporal-x5-reproduction.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(obj['checked_cells'], 40)
        self.assertLess(obj['max_absolute_difference'], 1e-14)
        self.assertEqual(len(obj['results']), 10)
        self.assertEqual(sum(k.startswith('1d/') for k in obj['results']), 7)
        self.assertEqual(sum(k.startswith('2d/') for k in obj['results']), 3)
        for row in obj['results'].values():
            self.assertEqual(set(row), {'hsn', 'hash'})
            for values in row.values():
                self.assertEqual(len(values), 2)
                self.assertTrue(all(v > 0 for v in values))


if __name__ == '__main__':
    unittest.main()
