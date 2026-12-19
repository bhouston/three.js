"""Synthetic, CPU-only tests; these do not run an optimizer or quality experiment."""
import math
import pathlib
import struct
import tempfile
import unittest
from unittest.mock import patch
from types import SimpleNamespace

import numpy as np

from phase2_scalar_volume import AVAILABLE_THRESHOLD_FRAMES, HERE, THRESHOLDS, decode_volume, evaluate, quantize, white_reference
from candidate_flatfield import reset_metrics
from candidate_spectra import low_power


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
        for root in (5, 1.0, True):
            with self.assertRaises(ValueError):
                evaluate(volume.tobytes(), root, {f: 1.0 for f in AVAILABLE_THRESHOLD_FRAMES})

    def test_exact_little_endian_order(self):
        raw = bytearray(32 * 128 * 128 * 4)
        struct.pack_into('<f', raw, 0, .125)
        struct.pack_into('<f', raw, 4 * (128 * 128 + 128 + 2), .625)
        value = decode_volume(raw)
        self.assertEqual(float(value[0, 0, 0]), .125)
        self.assertEqual(float(value[1, 1, 2]), .625)
        self.assertEqual(float(value[1, 2, 1]), 0)

    def test_matches_phase1_reset_with_periodic_spatial_fields(self):
        y, x = np.mgrid[:128, :128]
        frames = np.arange(32)[:, None, None]
        volume = (((3 * x + 5 * y + 17 * frames) % 256) / 256).astype('<f4')
        # Force a feature across a periodic edge to exercise wrap filtering.
        volume[:, 0, 0] = .999
        raw = volume.tobytes()
        result = evaluate(raw, 1, {f: 1.0 for f in AVAILABLE_THRESHOLD_FRAMES})
        def sampler(dimensions, seed, sx, sy, frame):
            return volume[frame, sy, sx][None]
        probes = [(f'u<{t:.4f}', 'step', (lambda threshold: lambda u: (u[0] < threshold).astype(np.float64))(t), t) for t in THRESHOLDS]
        for start in (0, 8, 16, 24):
            reference = reset_metrics(sampler, probes, 1, 1, start)
            for threshold in THRESHOLDS:
                expected = reference['mse_by_integrand'][f'u<{threshold:.4f}']
                actual = [next(r['mse'] for r in result['threshold_rows'] if r['start'] == start and r['age'] == age and r['threshold'] == threshold) for age in (1, 2, 4, 8)]
                np.testing.assert_allclose(actual, expected, rtol=0, atol=0)
            actual_pooled = [next(r['rmse'] for r in result['pooled'] if r['start'] == start and r['age'] == age) for age in (1, 2, 4, 8)]
            np.testing.assert_allclose(actual_pooled, reference['pooled_rmse'], rtol=1e-15, atol=0)

    def test_frame24_white_salts_and_spectrum_formula(self):
        calls = []
        y, x = np.mgrid[:128, :128]
        def samples(sampler, dimensions, salt, sx, sy, frame):
            calls.append((dimensions, salt, frame))
            return np.array([((sx + salt * sy) % (salt + 3) == 0).astype(float) * .75])
        fake = SimpleNamespace(make_sampler=lambda root: object())
        with patch('phase2_scalar_volume.load_module', return_value=fake), patch('phase2_scalar_volume.quantized_samples', side_effect=samples):
            ref = white_reference(HERE / 'development-spectra.json', '.')
        self.assertEqual(calls, [(1, salt, 24) for salt in (1, 2, 3, 4)])
        powers = [low_power(((x + salt * y) % (salt + 3) != 0)) / 128 ** 2 for salt in (1, 2, 3, 4)]
        self.assertAlmostEqual(ref[24], sum(powers) / 4)

    def test_reject_changed_reference_and_plugin(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / 'reference.json'
            path.write_text('{}', encoding='utf8')
            with self.assertRaisesRegex(ValueError, 'reference differs'):
                white_reference(path, '.')
        from phase2_scalar_volume import normalized_hash
        def changed(path):
            return 'bad' if path.name == 'candidate_white_plugin.py' else normalized_hash(path)
        with patch('phase2_scalar_volume.normalized_hash', side_effect=changed):
            with self.assertRaisesRegex(ValueError, 'plugin differs'):
                white_reference(HERE / 'development-spectra.json', '.')
        from candidate_white_plugin import make_sampler
        with tempfile.TemporaryDirectory() as tmp:
            path = pathlib.Path(tmp) / 'analysis/temporal/noises.py'
            path.parent.mkdir(parents=True)
            path.write_text('invalid', encoding='utf8')
            with self.assertRaisesRegex(ValueError, 'source differs'):
                make_sampler(pathlib.Path(tmp))

    def test_pinned_white_reference(self):
        fake = SimpleNamespace(make_sampler=lambda root: object())
        with patch('phase2_scalar_volume.load_module', return_value=fake), patch('phase2_scalar_volume.quantized_samples', return_value=np.zeros((1, 128, 128))), patch('phase2_scalar_volume.low_power', return_value=128 * 128):
            ref = white_reference(HERE / 'development-spectra.json', '.')
        self.assertEqual(ref[24], 1.0)
        self.assertEqual(set(ref), set(AVAILABLE_THRESHOLD_FRAMES))
        self.assertTrue(all(math.isfinite(x) and x > 0 for x in ref.values()))


if __name__ == '__main__':
    unittest.main()
