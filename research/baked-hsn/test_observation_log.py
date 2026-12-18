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
                              'development-spectra.json': 288, 'spectral-ensemble-dev.json': 29}.items():
            self.assertEqual(counts[source], count, source)
        self.assertEqual(len({row['id'] for row in self.rows}), len(self.rows))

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


if __name__ == '__main__':
    unittest.main()
