"""Synthetic FAST import tests; no GPU or quality evaluations."""
import hashlib
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

from phase2_import import import_runs


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


class ImportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = pathlib.Path(self.tmp.name)
        self.out = self.root / 'run'
        self.out.mkdir()
        self.volume = b'synthetic snapshot'
        self.sources, self.runners, self.page = {'a': 'a' * 64}, {'b': 'b' * 64}, 'c' * 64
        self.adapter = {'vendor': 'nvidia', 'architecture': 'pascal', 'isFallbackAdapter': False}
        acceptance = {'budgetMs': 100, 'thresholdMs': 80, 'optimizerSeed': 0x9e3779b9, 'acceptedMs': 90, 'late': False,
                      'adapter': self.adapter, 'checkpoints': [{'step': 0, 'completedMs': 82}], 'result': {'step': 0, 'completedMs': 82}}
        self.record = {'status': 'complete', 'failure': None, 'externalMsBeforeReport': 130,
                       'record': {'initializer': 'hsn', 'seed': 1, 'budget': 100, 'sources': self.sources, 'runnerHashes': self.runners,
                                  'instrumentedPageSha256': self.page, 'adapter': self.adapter, 'acceptance': acceptance,
                                  'volumeSha256': digest(self.volume)}}
        self.request = {'arm': 'hsn', 'root': 1, 'budget_ms': 100, 'repetition': 0, 'directory': str(self.out),
                        'volume_sha256': digest(self.volume)}
        self.manifest = {'schema': 'phase2-fast-import-v1', 'expected_sources': self.sources, 'expected_runner_hashes': self.runners,
                         'expected_instrumented_page_sha256': self.page, 'runs': [self.request]}
        (self.out / 'volume.f32le').write_bytes(self.volume)
        self.save()

    def save(self):
        raw = json.dumps(self.record).encode()
        (self.out / 'record.json').write_bytes(raw)
        self.request['record_sha256'] = digest(raw)

    def run_import(self):
        with patch('phase2_import.evaluate', return_value={'synthetic': True}) as evaluate:
            result = import_runs(self.manifest, {})
        return result, evaluate

    def test_accepted_and_hash_identity(self):
        result, evaluation = self.run_import()
        self.assertEqual(result['runs'][0]['status'], 'accepted')
        evaluation.assert_called_once_with(self.volume, 1, {})
        self.assertEqual(result['runs'][0]['volume_sha256'], digest(self.volume))
        (self.out / 'volume.f32le').write_bytes(b'changed')
        with self.assertRaisesRegex(ValueError, 'Volume inventory'):
            self.run_import()

    def test_imported_envelope_passes_aggregator(self):
        from phase2_aggregate import aggregate
        from test_phase2_aggregate import accepted
        synthetic = accepted('hsn')['evaluation']
        synthetic['volume_sha256'] = digest(self.volume)
        with patch('phase2_import.evaluate', return_value=synthetic):
            envelope = import_runs(self.manifest, {})
        self.assertEqual(aggregate(envelope)['status_counts']['accepted'], 1)

    def test_end_to_end_real_evaluator_and_aggregator_on_synthetic_volume(self):
        import numpy as np
        from phase2_aggregate import aggregate
        self.volume = np.zeros((32, 128, 128), dtype='<f4').tobytes()
        (self.out / 'volume.f32le').write_bytes(self.volume)
        self.request['volume_sha256'] = digest(self.volume)
        self.record['record']['volumeSha256'] = digest(self.volume)
        self.save()
        envelope = import_runs(self.manifest, {0: 1.0, 1: 1.0, 7: 1.0, 24: 1.0})
        result = aggregate(envelope)
        self.assertEqual(result['status_counts']['accepted'], 1)
        self.assertEqual(len(result['missing_runs']), 143)
        row = result['runs'][0]
        self.assertEqual(row['evaluation']['volume_sha256'], digest(self.volume))
        self.assertEqual(len(row['evaluation']['threshold_rows']), 112)
        self.assertAlmostEqual(row['mean_rmse_over_starts']['1'], row['evaluation']['pooled'][0]['rmse'])
        self.assertTrue(all(item['hsn_minus_control'] is None for item in result['root_comparisons']))

    def test_mocked_orchestrator_to_real_evaluator_and_aggregator(self):
        import numpy as np
        from phase2_aggregate import aggregate
        from phase2_study_fast_request import request_from_outcome
        self.volume = np.zeros((32, 128, 128), dtype='<f4').tobytes()
        (self.out / 'volume.f32le').write_bytes(self.volume)
        self.request['volume_sha256'] = digest(self.volume)
        self.record['record']['volumeSha256'] = digest(self.volume)
        self.save()
        stage = self.root / '000'
        stage.mkdir()
        self.out.rename(stage / 'driver-output')
        identity = {'index': 0, 'repetition': 0, 'arm': 'hsn', 'seed': 1, 'budget': 100}
        (stage / 'identity.json').write_text(json.dumps({**identity, 'command': {}, 'conditions': 'mock'}), encoding='utf8')
        for name in ('stdout.txt', 'stderr.txt'):
            (stage / name).write_bytes(b'mock')
        outcome = {'identity': identity, 'elapsedMsThroughChildClose': 130, 'elapsedMsThroughValidation': 150, 'exitCode': 0, 'signal': None, 'timedOut': False, 'spawnError': None,
                   'validatedOutput': {'outputFile': 'driver-output/record.json', 'outputSha256': self.request['record_sha256']},
                   'stdoutSha256': digest(b'mock'), 'stderrSha256': digest(b'mock')}
        (stage / 'outcome.json').write_text(json.dumps(outcome), encoding='utf8')
        self.manifest['runs'] = [request_from_outcome(stage)]
        envelope = import_runs(self.manifest, {0: 1.0, 1: 1.0, 7: 1.0, 24: 1.0})
        result = aggregate(envelope)
        self.assertEqual(result['status_counts']['accepted'], 1)
        self.assertEqual(result['runs'][0]['orchestrator_process_close_ms'], 130)
        self.assertEqual(result['runs'][0]['orchestrator_validation_ms'], 150)
        self.assertEqual(len(result['missing_runs']), 143)
        outcome['identity']['seed'] = 2
        (stage / 'outcome.json').write_text(json.dumps(outcome), encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'identity'):
            request_from_outcome(stage)
        outcome['identity']['seed'] = 1
        outcome['exitCode'] = 1
        (stage / 'outcome.json').write_text(json.dumps(outcome), encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'successful'):
            request_from_outcome(stage)

    def test_identity_source_and_checkpoint_mismatch(self):
        self.record['record']['seed'] = 2
        self.save()
        with self.assertRaisesRegex(ValueError, 'identity'):
            self.run_import()
        self.record['record']['seed'] = 1
        self.record['record']['sources'] = {'a': 'd' * 64}
        self.save()
        with self.assertRaisesRegex(ValueError, 'source inventory'):
            self.run_import()
        self.record['record']['sources'] = self.sources
        self.record['record']['acceptance']['checkpoints'][0]['completedMs'] = 79
        self.save()
        with self.assertRaisesRegex(ValueError, 'threshold'):
            self.run_import()

    def test_failure_and_late_preserved(self):
        self.record = {'status': 'failed', 'failure': 'synthetic failure', 'record': None, 'externalMsBeforeReport': 3}
        self.save()
        result, evaluation = self.run_import()
        self.assertEqual(result['runs'][0]['status'], 'failed')
        self.assertEqual(result['runs'][0]['persisted_volume_sha256'], digest(self.volume))
        evaluation.assert_not_called()
        self.setUp_late()
        result, evaluation = self.run_import()
        self.assertEqual(result['runs'][0]['status'], 'late')
        self.assertIsNone(result['runs'][0]['evaluation'])
        evaluation.assert_not_called()

    def setUp_late(self):
        (self.out / 'volume.f32le').unlink()
        self.request['volume_sha256'] = None
        self.record = {'status': 'complete', 'failure': None, 'externalMsBeforeReport': 140,
                       'record': {'initializer': 'hsn', 'seed': 1, 'budget': 100, 'sources': self.sources, 'runnerHashes': self.runners,
                                  'instrumentedPageSha256': self.page, 'adapter': self.adapter, 'volumeSha256': None,
                                  'acceptance': {'budgetMs': 100, 'thresholdMs': 80, 'optimizerSeed': 0x9e3779b9,
                                    'acceptedMs': 101, 'late': True, 'adapter': self.adapter,
                                    'checkpoints': [{'step': 0, 'completedMs': 82}], 'result': None}}}
        self.save()

    def test_duplicate_and_missing_hash(self):
        self.manifest['runs'].append(dict(self.request))
        with self.assertRaisesRegex(ValueError, 'Duplicate'):
            self.run_import()
        self.manifest['runs'].pop()
        self.request['record_sha256'] = None
        with self.assertRaisesRegex(ValueError, 'Record hash'):
            self.run_import()


if __name__ == '__main__':
    unittest.main()
