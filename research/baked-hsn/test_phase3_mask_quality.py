"""Synthetic-only Phase 3 metric and summary tests; no quality runs."""
import math
import pathlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from phase3_mask_quality import FRAMES, STEP, PINS, decode_mask, evaluate, low_power, playback, verify_pins, white_power_reference
from phase3_gate_summary import summarize
from phase2_scalar_volume import evaluate as phase2_evaluate


class MaskQualityTests(unittest.TestCase):
    def test_uint32_little_endian_playback_and_wrap(self):
        mask = np.zeros((64, 64), dtype='<u4')
        mask[0, 0], mask[0, 1] = 0xffffffff, 0x12345678
        decoded = decode_mask(mask.tobytes(), 64)
        self.assertEqual(int(playback(decoded, 1)[0, 0]), (0xffffffff + STEP) & 0xffffffff)
        self.assertEqual(int(playback(decoded, 0)[0, 1]), 0x12345678)
        with self.assertRaises(ValueError):
            decode_mask(mask.tobytes()[:-1], 64)
        with self.assertRaises(ValueError):
            playback(decoded, 2 ** 32)

    def test_constant_objective_and_null_spectrum(self):
        raw = np.zeros((64, 64), dtype='<u4').tobytes()
        result = evaluate(raw, 64, 1, {f: 1.0 for f in FRAMES})
        expected = []
        for frame in FRAMES:
            value = ((frame * STEP) & 0xffffffff) >> 8
            for k in range(1, 8):
                expected.append(((1 if value < k * (2 ** 21) else 0) - k / 8) ** 2)
        self.assertAlmostEqual(result['objective_energy'], sum(expected) / 28, places=14)
        self.assertEqual(len(result['scalar_reset_rows']), 112)
        self.assertTrue(all(r['scalar_low_db_to_discrete_white'] is None for r in result['spectra']))
        self.assertTrue(all(r['threshold_low_db_to_white'] is None for r in result['spectra']))
        with self.assertRaises(ValueError):
            evaluate(raw, 64, 5, {f: 1.0 for f in FRAMES})

    def test_reset_crosscheck_phase2_on_synthetic_periodic_field(self):
        y, x = np.mgrid[:128, :128]
        mask = (((x * 17 + y * 31) % 256).astype(np.uint32) << 24).astype('<u4')
        result = evaluate(mask.tobytes(), 128, 3, {f: 1.0 for f in FRAMES})
        volume = np.stack([((playback(mask, frame) >> 24).astype(np.float32) + .5) / 256 for frame in range(32)]).astype('<f4')
        baseline = phase2_evaluate(volume.tobytes(), 3, {f: 1.0 for f in (0, 1, 7, 24)})
        self.assertEqual(result['scalar_reset_rows'], baseline['threshold_rows'])
        self.assertEqual(result['scalar_reset_pooled'], baseline['pooled'])

    def test_objective_crosscheck_double_js_oracle_on_synthetic_mask(self):
        program = """import { fullPhaseEnergy } from './phase3-phase-energy.mjs';
const ranks = Uint32Array.from({length:4096}, (_, i) => Math.imul(i, 2654435769) >>> 0);
const mask = {size:64, seed:1, ranks, phases:new Uint32Array(64)};
process.stdout.write(String(fullPhaseEnergy(mask)));"""
        expected = float(subprocess.run(['node', '--input-type=module', '-e', program], cwd=pathlib.Path(__file__).resolve().parent,
                                        capture_output=True, text=True, check=True).stdout)
        mask = ((np.arange(4096, dtype=np.uint64) * 2654435769) & 0xffffffff).astype('<u4').reshape(64, 64)
        actual = evaluate(mask.tobytes(), 64, 1, {f: 1. for f in FRAMES})['objective_energy']
        self.assertAlmostEqual(actual, expected, delta=1e-12)

    def test_radial_power_and_white_salts(self):
        size = 64
        x = np.arange(size)[None, :]
        field = np.broadcast_to(np.cos(2 * math.pi * x / size), (size, size))
        band = np.fft.fftfreq(size)
        radius = np.hypot(band[:, None], band[None, :])
        expected = np.mean(np.abs(np.fft.fft2(field))[(radius > 0) & (radius < .05)] ** 2)
        self.assertAlmostEqual(low_power(field), expected)
        calls = []
        class Plugin:
            def make_sampler(self, root):
                return object()
        def sample(sampler, dimensions, salt, x, y, frame):
            calls.append((salt, frame))
            return np.array([np.where((x + salt * y + frame) % (salt + 3) == 0, .75, .25)])
        with patch('phase3_mask_quality.load_module', return_value=Plugin()), patch('phase3_mask_quality.quantized_samples', side_effect=sample):
            white = white_power_reference('.', 64)
        self.assertEqual(calls, [(s, f) for f in FRAMES for s in (1, 2, 3, 4)])
        self.assertTrue(all(math.isfinite(v) and v > 0 for v in white.values()))

    def test_reference_pin_rejects_tampering(self):
        verify_pins()
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(FileNotFoundError):
                verify_pins(pathlib.Path(tmp))
            root = pathlib.Path(tmp)
            for name in PINS:
                (root / name).write_text('tampered', encoding='utf8')
            with self.assertRaisesRegex(ValueError, 'Pinned reference'):
                verify_pins(root)


def metric(root, value, digest):
    return {'schema': 'phase3-mask-metrics-v1', 'size': 128, 'root': root, 'mask_sha256': digest * 64,
            'spectra': [{'frame': f, 'scalar_low_db_to_discrete_white': value} for f in FRAMES]}


def records():
    return [{'size': 128, 'root': root, 'passes': 16, 'repetition': rep, 'elapsed_ms': 120,
             'correctness_verified': True, 'initial': metric(root, -18, 'a'), 'final': metric(root, -20, 'b')}
            for root in (1, 2, 3, 4) for rep in (0, 1, 2)]


class SummaryTests(unittest.TestCase):
    def test_conditional_gate_and_missing(self):
        result = summarize(records())
        self.assertTrue(result['meets_proposed_numeric_conditions'])
        self.assertEqual(result['mean_difference_db'], -2)
        self.assertEqual(len(result['missing']), 84)
        incomplete = summarize(records()[:-1])
        self.assertIsNone(incomplete['meets_proposed_numeric_conditions'])
        altered = records()
        altered[0]['correctness_verified'] = False
        self.assertIsNone(summarize(altered)['meets_proposed_numeric_conditions'])

    def test_reject_duplicate_changed_baseline_and_nonfinite(self):
        data = records()
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            summarize(data + [data[0]])
        data = records()
        data[1]['initial']['mask_sha256'] = 'c' * 64
        with self.assertRaisesRegex(ValueError, 'baseline'):
            summarize(data)
        data = records()
        data[0]['final']['spectra'][0]['scalar_low_db_to_discrete_white'] = float('nan')
        with self.assertRaisesRegex(ValueError, 'Invalid scalar'):
            summarize(data)


if __name__ == '__main__':
    unittest.main()
