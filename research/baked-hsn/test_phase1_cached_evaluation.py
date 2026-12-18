import subprocess
import unittest
from unittest.mock import patch

from phase1_cached_evaluation import main


class CachedEvaluationTests(unittest.TestCase):
    def test_requires_all_inputs(self):
        with self.assertRaisesRegex(ValueError, 'no skips'):
            main(['hsn', '-', 'stbn', 'gsa', 'ref'])

    @patch('phase1_cached_evaluation.subprocess.run')
    def test_rejects_skips_or_missing_results(self, run):
        run.return_value = subprocess.CompletedProcess([], 0, stdout='SKIP something\n', stderr='')
        with self.assertRaisesRegex(RuntimeError, 'skipped'):
            main(['hsn', 'ssr', 'stbn', 'gsa', 'ref'])
        run.return_value.stdout = 'PASS one\n'
        with self.assertRaisesRegex(RuntimeError, '30 recorded'):
            main(['hsn', 'ssr', 'stbn', 'gsa', 'ref'])

    @patch('phase1_cached_evaluation.subprocess.run')
    def test_propagates_failed_replay(self, run):
        run.return_value = subprocess.CompletedProcess([], 1, stdout='', stderr='failed hash')
        with self.assertRaisesRegex(RuntimeError, 'failed hash'):
            main(['hsn', 'ssr', 'stbn', 'gsa', 'ref'])

    @patch('phase1_cached_evaluation.subprocess.run')
    def test_scopes_success_to_cached_replay(self, run):
        run.return_value = subprocess.CompletedProcess([], 0, stdout=''.join(f'PASS {i}\n' for i in range(30)), stderr='')
        result = main(['hsn', 'ssr', 'stbn', 'gsa', 'ref'])
        self.assertEqual(result['verified_result_count'], 30)
        self.assertFalse(result['all_tier_a_metrics_covered'])
        self.assertFalse(result['phase_1_gate_passed'])


if __name__ == '__main__':
    unittest.main()
