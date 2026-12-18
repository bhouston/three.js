import json
import pathlib
import unittest

HERE = pathlib.Path(__file__).resolve().parent


class FourValueConvergenceTests(unittest.TestCase):
    def test_historical_matches_and_coverage(self):
        obj = json.loads((HERE / 'four-value-convergence-reproduction.json').read_text(encoding='utf-8-sig'))
        self.assertEqual(set(obj['historical']), {'hsn', 'white', 'fast'})
        for sampler, row in obj['historical'].items():
            self.assertLess(obj['historical_max_relative_difference'][sampler], 1e-11)
            self.assertEqual(len(row['per256']), 19)
            self.assertEqual(len(row['per64']), 19)
            self.assertEqual(set(row['curve']), set(row['slope']))
            self.assertTrue(all(len(values) == 11 for values in row['curve'].values()))
            self.assertTrue(all(value > 0 for values in row['curve'].values() for value in values))

    def test_recorded_all_integrands_values(self):
        obj = json.loads((HERE / 'four-value-convergence-reproduction.json').read_text(encoding='utf-8-sig'))
        for sampler, expected in [('hsn', .011128711254275687), ('white', .028440157953780566), ('fast', .016989666748179137)]:
            self.assertAlmostEqual(obj['historical'][sampler]['curve']['all'][8], expected)


if __name__ == '__main__':
    unittest.main()
