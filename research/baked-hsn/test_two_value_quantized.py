"""Cross-check the common box probe against the independently recorded reset experiment."""
import json
import math
import pathlib
import unittest

HERE = pathlib.Path(__file__).resolve().parent


class QuantizedCrossCheck(unittest.TestCase):
    def test_common_box_probe(self):
        result = json.loads((HERE / 'two-value-quantized.json').read_text(encoding='utf-8-sig'))
        previous = json.loads((HERE / 'reset-crossed.json').read_text(encoding='utf-8-sig'))
        count = 0
        for row in result['reset_results']:
            if row['sampler'] == 'hsn' and row['root_seed'] is None:
                continue
            for i, age in enumerate(result['reset_ages']):
                matches = [old for old in previous['results']
                           if old['sampler'] == row['sampler'] and old['start'] == row['start']
                           and old['integrand'] == 'box_0.3_0.6' and old['frames'] == age
                           and (row['sampler'] == 'fast' or old['seed'] == row['root_seed'])]
                self.assertEqual(len(matches), 1)
                actual = math.sqrt(row['mse_by_integrand']['box u<0.3,v<0.6'][i])
                self.assertAlmostEqual(actual, matches[0]['rmse'], places=14)
                count += 1
        self.assertEqual(count, 80)


if __name__ == '__main__':
    unittest.main()
