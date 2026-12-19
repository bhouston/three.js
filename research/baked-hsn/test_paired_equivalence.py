import unittest
from paired_equivalence import paired_equivalence


class PairedEquivalenceTests(unittest.TestCase):
    def test_small_consistent_differences_meet_margin(self):
        result = paired_equivalence([1.001, 1.002, 1.003, 1.004], [1] * 4, minimum_baseline=.1)
        self.assertTrue(result['equivalent'])
        self.assertEqual(result['interval_level'], .95)

    def test_zero_in_interval_does_not_prove_equivalence(self):
        result = paired_equivalence([.8, 1.2, .9, 1.1], [1] * 4, minimum_baseline=.1)
        self.assertLess(result['interval'][0], 0)
        self.assertGreater(result['interval'][1], 0)
        self.assertFalse(result['equivalent'])

    def test_known_interval_and_strict_margin(self):
        result = paired_equivalence([.99, 1.01, 1.02], [1] * 3, minimum_baseline=.1, margin=.5)
        # For df=2, t(.975)=4.3026527299; the sample mean is 1/150.
        self.assertAlmostEqual(result['mean_relative_difference'], 1 / 150)
        self.assertAlmostEqual(result['interval'][0], -.0312791636693, places=9)
        boundary = result['interval'][1]
        self.assertFalse(paired_equivalence([.99, 1.01, 1.02], [1] * 3, minimum_baseline=.1, margin=boundary)['equivalent'])

    def test_rejects_degenerate_and_numerically_invalid_cases(self):
        for a, b, minimum in [([1.01] * 3, [1] * 3, .1), ([1e308] * 3, [1e-308] * 3, 1e-309), ([1e-300] * 3, [1e-300] * 3, .1)]:
            with self.assertRaises(ValueError):
                paired_equivalence(a, b, minimum_baseline=minimum)

    def test_invalid_inputs_rejected(self):
        for a, b in [([1, 1], [1, 1]), ([1, 1, 1], [1, 0, 1]), ([1, float('nan'), 1], [1]*3)]:
            with self.assertRaises(ValueError):
                paired_equivalence(a, b, minimum_baseline=.1)


if __name__ == '__main__':
    unittest.main()
