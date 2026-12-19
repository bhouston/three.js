"""Synthetic, CPU-only tests; these do not run an optimizer or quality experiment."""
import math
import unittest
from unittest.mock import patch
from types import SimpleNamespace

import numpy as np

from phase2_scalar_volume import AVAILABLE_THRESHOLD_FRAMES, HERE, decode_volume, evaluate, quantize, white_reference


class ScalarVolumeTests(unittest.TestCase):
    def test_quantization_boundaries(self):
        values = np.array([0, np.nextafter(np.float32(1 / 256), np.float32(0)), 1 / 256, np.nextafter(np.float32(1), np.float32(0))], dtype=np.float32)
        np.testing.assert_array_equal(quantize(values), np.array([.5, .5, 1.5, 255.5]) / 256)
        for value in (-.1, 1, float('nan'), float('inf')):
            with self.assertRaises(ValueError):
                quantize([value])

    def test_length_and_endianness(self):
        raw = np.full((32, 128, 128), .25, dtype='<f4').tobytes()
        self.assertEqual(decode_volume(raw)[0, 0, 0], .25)
        with self.assertRaises(ValueError):
            decode_volume(raw[:-1])
        broken = np.zeros((32, 128, 128), dtype='<f4')
        broken[31, 127, 127] = np.nan
        with self.assertRaises(ValueError):
            decode_volume(broken.tobytes())

    def test_hand_calculated_reset_and_no_wrap(self):
        # A step at frame 25 proves the 24-start/age-2 EMA includes frame 25.
        volume = np.zeros((32, 128, 128), dtype='<f4')
        volume[25:] = .75
        result = evaluate(volume.tobytes(), 4, {f: 1.0 for f in AVAILABLE_THRESHOLD_FRAMES})
        def cell(start, age):
            return next(r['mse'] for r in result['threshold_rows'] if r['start'] == start and r['age'] == age and r['threshold'] == .5)
        self.assertAlmostEqual(cell(24, 1), .25)
        self.assertAlmostEqual(cell(24, 2), (.9 / 1.9 - .5) ** 2)
        self.assertEqual(result['scalar_spectra_start'], 24)
        self.assertEqual([r['frame'] for r in result['scalar_spectra']], list(range(24, 32)))
        self.assertEqual(result['phase1_threshold_frame_100_replaced_by'], 24)
        self.assertEqual([r['frame'] for r in result['threshold_spectra']], [0, 1, 7, 24])
        self.assertEqual(len(result['threshold_rows']), 4 * 4 * 7)
        self.assertTrue(all(r['low_frequency_db'] is None for r in result['scalar_spectra']))
        with self.assertRaises(ValueError):
            evaluate(volume.tobytes(), 5, {f: 1.0 for f in AVAILABLE_THRESHOLD_FRAMES})

    def test_pinned_white_reference(self):
        fake = SimpleNamespace(make_sampler=lambda root: object())
        with patch('phase2_scalar_volume.load_module', return_value=fake), patch('phase2_scalar_volume.quantized_samples', return_value=np.zeros((1, 128, 128))), patch('phase2_scalar_volume.low_power', return_value=128 * 128):
            ref = white_reference(HERE / 'development-spectra.json', '.')
        self.assertEqual(ref[24], 1.0)
        self.assertEqual(set(ref), set(AVAILABLE_THRESHOLD_FRAMES))
        self.assertTrue(all(math.isfinite(x) and x > 0 for x in ref.values()))


if __name__ == '__main__':
    unittest.main()
