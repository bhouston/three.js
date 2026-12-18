"""Check the original one-value reset probes against the recorded reset baseline."""
import json
import math
import pathlib
import unittest

HERE = pathlib.Path(__file__).resolve().parent


class OneValueCrossCheck(unittest.TestCase):
    def test_common_reset_probes(self):
        result = json.loads((HERE / 'one-value-quantized.json').read_text(encoding='utf-8-sig'))
        previous = json.loads((HERE / 'reset-crossed.json').read_text(encoding='utf-8-sig'))
        count = 0
        for row in result['reset_results']:
            for name, old_name in [('u^2', 'square'), ('u<0.5000', 'threshold_0.5')]:
                for i, age in enumerate(result['reset_ages']):
                    matches = [old for old in previous['results']
                               if old['sampler'] == row['sampler'] and old['start'] == row['start']
                               and old['integrand'] == old_name and old['frames'] == age
                               and (row['sampler'] == 'fast' or old['seed'] == row['root_seed'])]
                    self.assertEqual(len(matches), 1)
                    actual = math.sqrt(row['mse_by_integrand'][name][i])
                    self.assertAlmostEqual(actual, matches[0]['rmse'], places=14)
                    count += 1
        self.assertEqual(count, 160)


if __name__ == '__main__':
    unittest.main()
