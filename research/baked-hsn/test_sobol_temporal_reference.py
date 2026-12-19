import json
import pathlib
import unittest

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


class SobolTemporalReferenceTests(unittest.TestCase):
    def test_historical_archive_and_pooling(self):
        obj = json.loads((HERE / 'sobol-temporal-reference.json').read_text(encoding='utf-8-sig'))
        self.assertLess(obj['historical_archive_max_absolute_difference_at_64_256'], 1e-14)
        self.assertEqual(obj['prefixes'], [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024])
        for d in ('1', '2'):
            for variant in ('historical_float32', 'matched_8bit'):
                row = obj['results'][d][variant]
                values = np.array(list(row['mse_by_integrand'].values()))
                self.assertEqual(values.shape, (10 if d == '1' else 14, 11))
                np.testing.assert_allclose(np.sqrt(values.mean(axis=0)), row['pooled_rmse'], rtol=1e-14)

    def test_quantization_changes_long_prefix(self):
        obj = json.loads((HERE / 'sobol-temporal-reference.json').read_text(encoding='utf-8-sig'))
        row = obj['results']['1']
        self.assertGreater(row['matched_8bit']['pooled_rmse'][-1], 3 * row['historical_float32']['pooled_rmse'][-1])


if __name__ == '__main__':
    unittest.main()
