"""Check the observation index reproduces and preserves provenance namespaces."""
import collections
import csv
import io
import json
from pathlib import Path
import subprocess
import unittest

HERE = Path(__file__).resolve().parent


class ObservationLogTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        actual = subprocess.run(['node', str(HERE / 'observation-log.mjs')], check=True, capture_output=True).stdout
        cls.expected = (HERE / 'observation-log.csv').read_bytes().replace(b'\r\n', b'\n')
        cls.actual = actual.replace(b'\r\n', b'\n')
        cls.rows = list(csv.DictReader(io.StringIO(cls.actual.decode('utf-8'))))

    def test_deterministic_index_and_expected_coverage(self):
        self.assertEqual(self.actual, self.expected)
        counts = collections.Counter(row['source'] for row in self.rows)
        for source, count in {'white-baseline.json': 216, 'gsa-baseline.json': 27,
                              'stbn-baseline.json': 54, 'vc-weyl-baseline.json': 54,
                              'development-spectra.json': 288, 'spectral-ensemble-dev.json': 29,
                              'ign-baseline.json': 54, 'cprks-baseline.json': 216,
                              'edge-filter-baseline.json': 1440, 'spectral-shape-matched.json': 224,
                              'pair-dependence.json': 99}.items():
            self.assertEqual(counts[source], count, source)
        self.assertEqual(len({row['id'] for row in self.rows}), len(self.rows))

    def test_phase2_records_keep_late_outcomes_and_raw_identity(self):
        rows = [r for r in self.rows if r['source'] == 'phase2-study-1-analysis.json']
        acceptance = [r for r in rows if r['metric'] == 'acceptance_ms']
        quality = [r for r in rows if r['metric'].startswith('start_mean_rmse_age_')]
        self.assertEqual(len(acceptance), 192)
        self.assertEqual(len(quality), 48 * 4)
        self.assertEqual(len([r for r in acceptance if 'status=late' in r['condition']]), 144)
        self.assertEqual(len([r for r in acceptance if 'status=accepted' in r['condition']]), 48)
        self.assertTrue(all('status=accepted' in r['condition'] for r in quality))
        self.assertEqual(len({r['condition'] for r in acceptance}), 192)
        self.assertTrue(all('study index=' in r['condition'] and r['bake_ms'] == 'n/a' for r in rows))
        self.assertTrue(all(not r['delta_vs_hsn'] and not r['delta_vs_fast'] for r in rows))

    def test_seed_namespace_and_values(self):
        white = json.loads((HERE / 'white-baseline.json').read_text(encoding='utf-8-sig'))
        reference = white['results']['1'][0]['reset'][0]['pooled_rmse'][0]
        rows = [row for row in self.rows if row['source'] == 'white-baseline.json'
                and row['condition'] == 'dimensions=1; white salt seed=1; reset start=0; EMA and Gaussian; frames=1']
        self.assertEqual(len(rows), 1)
        self.assertEqual(float(rows[0]['value']), reference)
        self.assertIn('distinct namespace', rows[0]['decision'])
        spectrum = [row for row in self.rows if row['source'] == 'development-spectra.json']
        self.assertTrue(any('HSN root seed=1' in row['condition'] for row in spectrum))
        self.assertTrue(any('PCG salt seed=1' in row['condition'] for row in spectrum))
        self.assertTrue(all('not independent' in row['decision'] for row in spectrum))
        self.assertTrue(all(not row['delta_vs_fast'] and not row['delta_vs_hsn'] for row in spectrum))


    def test_new_source_values_and_limits(self):
        for source in ('ign-baseline.json', 'cprks-baseline.json', 'edge-filter-baseline.json',
                       'spectral-shape-matched.json', 'pair-dependence.json'):
            rows = [row for row in self.rows if row['source'] == source]
            self.assertTrue(rows)
            self.assertTrue(all(not row['delta_vs_hsn'] and not row['delta_vs_fast'] for row in rows))
            self.assertTrue(all(row['bake_ms'] == 'n/a' for row in rows))
        ign = json.loads((HERE / 'ign-baseline.json').read_text(encoding='utf-8-sig'))
        rows = [r for r in self.rows if r['source'] == 'ign-baseline.json' and
                r['condition'] == 'dimensions=2; deterministic sequence; reset start=0; EMA and Gaussian; frames=1']
        self.assertEqual(float(rows[0]['value']), ign['results']['2']['reset'][0]['pooled_rmse'][0])
        self.assertIn('correlated', rows[0]['decision'])
        cprks = [r for r in self.rows if r['source'] == 'cprks-baseline.json']
        self.assertTrue(all('distinct namespace' in r['decision'] for r in cprks))
        shape = [r for r in self.rows if r['source'] == 'spectral-shape-matched.json']
        self.assertEqual({r['metric'] for r in shape}, {'anisotropy_db', 'largest_bin_fraction'})
        self.assertTrue(any('four-seed mean periodogram' in r['condition'] for r in shape))
        pair = [r for r in self.rows if r['source'] == 'pair-dependence.json']
        self.assertTrue(all('not independence conditional on margins' in r['decision'] for r in pair))
        self.assertTrue(any(r['metric'] == 'joint_uniform_chi2_per_dof' for r in pair))


if __name__ == '__main__':
    unittest.main()
