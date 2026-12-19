import csv
import json
import random
import unittest

from build_run_log import HERE, build_runs


def sample(metric='rmse', value='0.1', sampler='hsn', condition='root seed=1; frame=0'):
    return {'source': 'example.json', 'condition': condition, 'sampler': sampler,
            'hypothesis': 'Measure.', 'bake_ms': 'n/a', 'metric': metric, 'value': value,
            'delta_vs_hsn': '', 'delta_vs_fast': '', 'decision': 'Descriptive.'}


class RunLogTests(unittest.TestCase):
    def test_grouping_preserves_recorded_deltas_and_is_order_independent(self):
        first = sample()
        first['delta_vs_fast'] = '0.02'
        second = sample('power', '4.5')
        fast = sample(sampler='fast', condition='fixed atlas; frame=0')
        records = build_runs([first, second, fast])
        shuffled = build_runs([fast, second, first])
        self.assertEqual(records, shuffled)
        hsn = next(r for r in records if r['sampler'] == 'hsn')
        self.assertEqual(json.loads(hsn['metrics']), {'rmse': .1, 'power': 4.5})
        self.assertEqual(json.loads(hsn['delta_vs_fast']), {'rmse': .02})
        self.assertEqual(json.loads(hsn['delta_vs_hsn']), {})
        self.assertEqual(hsn['bake_ms'], 'n/a')
        self.assertEqual(len(records), 2)

    def test_rejects_duplicate_and_conflicting_metrics(self):
        with self.assertRaises(ValueError):
            build_runs([sample(), sample()])
        conflicting = sample('power')
        conflicting['decision'] = 'Different.'
        with self.assertRaises(ValueError):
            build_runs([sample(), conflicting])
        invalid = sample(value='NaN')
        with self.assertRaises(ValueError):
            build_runs([invalid])

    def test_committed_index_has_exact_source_coverage_and_stable_ids(self):
        with (HERE / 'observation-log.csv').open(encoding='utf-8-sig', newline='') as file:
            rows = list(csv.DictReader(file))
        with (HERE / 'run-log.csv').open(encoding='utf-8-sig', newline='') as file:
            expected = list(csv.DictReader(file))
        self.assertEqual(build_runs(rows), expected)
        random.Random(123).shuffle(rows)
        self.assertEqual(build_runs(rows), expected)
        self.assertEqual(sum(len(json.loads(r['metrics'])) for r in expected), len(rows))
        self.assertGreater(len(expected), 0)
        self.assertTrue(any(r['bake_ms'] == 'n/a' for r in expected))
        white = [r for r in expected if r['source'] == 'white-baseline.json']
        self.assertTrue(all('white salt seed=' in r['condition'] for r in white))
        gsa = [r for r in expected if r['source'] == 'gsa-baseline.json']
        self.assertTrue(all('fixed seed-1 scalar atlas' in r['condition'] for r in gsa))


if __name__ == '__main__':
    unittest.main()
