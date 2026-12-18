import copy
import unittest

import numpy as np

from plot_short_history import collect, read


class HistoryFigureTests(unittest.TestCase):
    def test_committed_means_and_ranges(self):
        vc, stbn, white = read('vc-weyl-baseline.json'), read('stbn-baseline.json'), read('white-baseline.json')
        cprks = read('cprks-baseline.json')
        one = collect(read('one-value-quantized.json'), vc, stbn, white, 1, read('gsa-baseline.json'), read('ign-baseline.json'), cprks)
        two = collect(read('two-value-quantized.json'), vc, stbn, white, 2, cprks=cprks)
        np.testing.assert_allclose(one['PCG white']['mean'], [.109925, .077965, .055448, .040193], atol=5e-7, rtol=0)
        np.testing.assert_allclose(two['PCG white']['mean'], [.110985, .078655, .055982, .040375], atol=5e-7, rtol=0)
        np.testing.assert_allclose(one['GSA']['mean'], [.042572, .027760, .017446, .010992], atol=5e-7, rtol=0)
        np.testing.assert_allclose(one['PCG-offset Weyl']['mean'], [.110232, .059824, .036226, .016461], atol=5e-7, rtol=0)
        np.testing.assert_allclose(two['PCG-offset Weyl']['mean'], [.110980, .069454, .037622, .025137], atol=5e-7, rtol=0)
        self.assertNotIn('GSA', two)
        self.assertNotIn('Animated IGN', two)
        np.testing.assert_allclose(one['Animated IGN']['mean'], [.036514, .024912, .012639, .008070], atol=5e-7, rtol=0)
        np.testing.assert_allclose(one['STBN']['mean'], [.053160, .032431, .018638, .012258], atol=5e-7, rtol=0)
        np.testing.assert_allclose(two['V&C + Weyl']['mean'], [.082304, .056796, .034444, .022837], atol=5e-7, rtol=0)
        for result in (one, two):
            for curve in result.values():
                self.assertTrue(np.all(curve['low'] <= curve['mean']))
                self.assertTrue(np.all(curve['mean'] <= curve['high']))

    def test_supplementary_pairs_are_excluded_and_missing_windows_fail(self):
        primary, vc, stbn, white = read('two-value-quantized.json'), read('vc-weyl-baseline.json'), read('stbn-baseline.json'), read('white-baseline.json')
        before = collect(primary, vc, stbn, white, 2)['HSN']['mean']
        modified = copy.deepcopy(primary)
        for row in modified['reset_results']:
            if row['sampler'] == 'hsn' and row.get('root_seed') is None:
                row['pooled_rmse'] = [999] * 4
        np.testing.assert_array_equal(before, collect(modified, vc, stbn, white, 2)['HSN']['mean'])
        modified['reset_results'] = [row for row in modified['reset_results'] if not (row['sampler'] == 'hsn' and row.get('root_seed') == 1 and row['start'] == 0)]
        with self.assertRaises(ValueError):
            collect(modified, vc, stbn, white, 2)
        with self.assertRaises(ValueError):
            collect(primary, vc, stbn, white, 2, read('gsa-baseline.json'))
        with self.assertRaises(ValueError):
            collect(primary, vc, stbn, white, 2, ign=read('ign-baseline.json'))
        bad_ign = copy.deepcopy(read('ign-baseline.json'))
        bad_ign['results']['1']['reset'].pop()
        with self.assertRaises(ValueError):
            collect(read('one-value-quantized.json'), vc, stbn, white, 1, ign=bad_ign)
        bad_cprks = copy.deepcopy(read('cprks-baseline.json'))
        bad_cprks['results']['2'][0]['reset'].pop()
        with self.assertRaises(ValueError):
            collect(primary, vc, stbn, white, 2, cprks=bad_cprks)
        missing = copy.deepcopy(white)
        missing['results']['2'][0]['reset'].pop()
        with self.assertRaises(ValueError):
            collect(primary, vc, stbn, missing, 2)


if __name__ == '__main__':
    unittest.main()
