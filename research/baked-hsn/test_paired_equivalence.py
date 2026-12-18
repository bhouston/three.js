import unittest
from paired_equivalence import paired_equivalence


class PairedEquivalenceTests(unittest.TestCase):
    def test_small_consistent_differences_meet_margin(self):
        result = paired_equivalence([1.001, 1.002, 1.003, 1.004], [1] * 4)
        self.assertTrue(result['equivalent'])
        self.assertEqual(result['interval_level'], .95)

    def test_zero_in_interval_does_not_prove_equivalence(self):
        result = paired_equivalence([.8, 1.2, .9, 1.1], [1] * 4)
        self.assertLess(result['interval'][0], 0)
        self.assertGreater(result['interval'][1], 0)
        self.assertFalse(result['equivalent'])

    def test_invalid_inputs_rejected(self):
        for a, b in [([1, 1], [1, 1]), ([1, 1, 1], [1, 0, 1]), ([1, float('nan'), 1], [1]*3)]:
            with self.assertRaises(ValueError):
                paired_equivalence(a, b)


if __name__ == '__main__':
    unittest.main()
