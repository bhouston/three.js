"""Verify periodogram normalization and frame-matched white reference."""
import json
import pathlib
import statistics
import unittest


class SpectraCheck(unittest.TestCase):
    def test_parseval_and_white_reference(self):
        path = pathlib.Path(__file__).resolve().parent / 'development-spectra.json'
        result = json.loads(path.read_text(encoding='utf-8-sig'))
        self.assertEqual(result['low_frequency_bin_count'], 128)
        for row in result['results']:
            p = row['threshold_fraction']
            expected = p * (1 - p) * 16384 / 16383
            self.assertAlmostEqual(row['non_dc_mean_power'], expected, places=14)
        for frame in (0, 1, 7, 100):
            refs = [r['low_power_ratio_to_white'] for r in result['results']
                    if r['sampler'] == 'white' and r['frame'] == frame]
            self.assertEqual(len(refs), 4)
            self.assertAlmostEqual(statistics.mean(refs), 1, places=14)


if __name__ == '__main__':
    unittest.main()
