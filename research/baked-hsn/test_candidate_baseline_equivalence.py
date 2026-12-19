import copy
import json
import pathlib
import tempfile
import unittest

from candidate_baseline_equivalence import compare
from candidate_fast_plugin import make_sampler as make_fast
from candidate_white_plugin import make_sampler as make_white

HERE = pathlib.Path(__file__).resolve().parent


def fixtures():
    metric = {'mse_by_integrand': {'u': [1]}, 'pooled_rmse': [1]}
    candidate = {'prefix_results': [], 'results': []}
    fast = {'1': {'prefix_results': [], 'reset_results': []}, '2': {'prefix_results': [], 'reset_results': []}}
    white = {'1': [], '2': []}
    for dimension in (1, 2):
        key = str(dimension)
        fast[key]['prefix_results'].append({'sampler': 'fast', **metric})
        fast[key]['reset_results'] = [{'sampler': 'fast', 'start': st, **metric} for st in (0, 8, 16, 24)]
        for seed in (1, 2, 3, 4):
            candidate['prefix_results'].append({'dimensions': dimension, 'root_seed': seed, **metric})
            reset = [{'start': st, **metric} for st in (0, 8, 16, 24)]
            candidate['results'].extend({'dimensions': dimension, 'root_seed': seed, **r} for r in reset)
            white[key].append({'seed': seed, 'prefix': metric, 'reset': reset})
    return candidate, fast, white


class CandidateBaselineTests(unittest.TestCase):
    def test_fast_and_white_condition_coverage(self):
        candidate, fast, white = fixtures()
        self.assertEqual(len(compare(candidate, fast, 'fast')), 40)
        self.assertEqual(len(compare(candidate, white, 'white')), 40)
        for kind in ('fast', 'white'):
            obj = json.loads((HERE / f'candidate-{kind}-equivalence.json').read_text(encoding='utf-8-sig'))
            self.assertEqual(obj['checked_conditions'], 40)

    def test_rejects_coverage_and_value_changes(self):
        candidate, fast, white = fixtures()
        for mode in ('duplicate', 'heldout', 'missing', 'value'):
            obj = copy.deepcopy(candidate)
            if mode == 'duplicate':
                obj['results'].append(obj['results'][0])
            elif mode == 'heldout':
                obj['results'][0]['root_seed'] = 5
            elif mode == 'missing':
                obj['prefix_results'].pop()
            else:
                obj['results'][0]['pooled_rmse'] = [2]
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                compare(obj, fast, 'fast')
        with self.assertRaises(ValueError):
            compare(candidate, white, 'unknown')

    def test_plugins_reject_unpinned_sources(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            source = root / 'analysis/temporal/noises.py'
            source.parent.mkdir(parents=True)
            source.write_text('modified', encoding='utf-8')
            for make in (make_fast, make_white):
                with self.assertRaises(ValueError):
                    make(root)


if __name__ == '__main__':
    unittest.main()
