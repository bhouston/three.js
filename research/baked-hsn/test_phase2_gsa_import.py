"""GSA importer tests using synthetic artifacts and snapshots only."""
import base64
import hashlib
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import numpy as np

from phase2_aggregate import aggregate
from phase2_gsa_import import import_gsa


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


class GsaImportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.dir = pathlib.Path(self.temp.name)
        self.identity = {'index': 48, 'repetition': 0, 'arm': 'gsa', 'seed': 1, 'budget': 100}
        self.volume = np.zeros((32, 128, 128), dtype='<f4').tobytes()
        self.bundle = {'manifestSha256': 'a' * 64}
        self.sources = {'/generator.js': 'b' * 64}
        self.chrome = 'c' * 64
        self.report = {'seed': 1, 'budget': 100, 'bundle': self.bundle, 'sourceSha256': self.sources, 'chromeSha256': self.chrome, 'wallMsBeforePersistence': 120,
                       'valuesBase64': base64.b64encode(self.volume).decode('ascii'),
                       'result': {'budgetMs': 100, 'thresholdMs': 80, 'encoding': 'float32-le', 'acceptedMs': 90, 'late': False,
                                  'adapter': {'vendor': 'nvidia', 'architecture': 'pascal', 'isFallbackAdapter': False},
                                  'checkpoints': [{'step': 0, 'completedMs': 82}], 'result': {'step': 0, 'completedMs': 82, 'sha256': sha(self.volume)}}}
        self.outcome = {'identity': self.identity.copy(), 'elapsedMsThroughChildClose': 140, 'elapsedMsThroughValidation': 150, 'exitCode': 0, 'signal': None, 'timedOut': False, 'spawnError': None,
                        'stdoutSha256': sha(b''), 'stderrSha256': sha(b'')}
        self.entry = {'arm': 'gsa', 'root': 1, 'budget_ms': 100, 'repetition': 0, 'directory': str(self.dir), 'volume_sha256': sha(self.volume)}
        self.manifest = {'schema': 'phase2-gsa-import-v1', 'expected_bundle': self.bundle, 'expected_sources': self.sources, 'expected_chrome_sha256': self.chrome, 'runs': [self.entry]}
        (self.dir / 'stdout.txt').write_bytes(b'')
        (self.dir / 'stderr.txt').write_bytes(b'')
        self.save()

    def save(self):
        def write(name, obj):
            raw = json.dumps(obj).encode()
            (self.dir / name).write_bytes(raw)
            return sha(raw)
        self.entry['identity_sha256'] = write('identity.json', self.identity)
        self.entry['driver_sha256'] = write('driver-output.json', self.report)
        self.outcome['validatedOutput'] = {'outputFile': 'driver-output.json', 'outputSha256': self.entry['driver_sha256']}
        self.entry['outcome_sha256'] = write('outcome.json', self.outcome)

    def test_accepted_through_real_evaluator_and_aggregator(self):
        data = import_gsa(self.manifest, {0: 1., 1: 1., 7: 1., 24: 1.})
        output = aggregate(data)
        self.assertEqual(output['status_counts']['accepted'], 1)
        self.assertEqual(output['runs'][0]['orchestrator_process_close_ms'], 140)
        self.assertEqual(output['runs'][0]['orchestrator_validation_ms'], 150)
        self.assertEqual(len(output['missing_runs']), 191)
        self.assertEqual(output['runs'][0]['volume_sha256'], sha(self.volume))
        self.assertEqual(len(output['runs'][0]['evaluation']['threshold_rows']), 112)
        self.assertTrue(any(r['control'] == 'gsa' for r in output['root_comparisons']))

    def test_corrupt_base64_and_hash_rejected(self):
        self.report['valuesBase64'] = self.report['valuesBase64'][:-2] + '!!'
        self.save()
        with self.assertRaisesRegex(ValueError, 'base64'):
            import_gsa(self.manifest, {})
        self.report['valuesBase64'] = base64.b64encode(self.volume).decode('ascii')
        self.entry['volume_sha256'] = 'd' * 64
        self.save()
        with self.assertRaisesRegex(ValueError, 'hash'):
            import_gsa(self.manifest, {})

    def test_late_and_failure_without_quality(self):
        self.report['valuesBase64'] = None
        self.report['result'].update({'late': True, 'acceptedMs': 101, 'result': None})
        self.entry['volume_sha256'] = None
        self.save()
        with patch('phase2_gsa_import.evaluate') as ev:
            self.assertEqual(import_gsa(self.manifest, {})['runs'][0]['status'], 'late')
            ev.assert_not_called()
        self.outcome['exitCode'] = 1
        self.save()
        self.assertEqual(import_gsa(self.manifest, {})['runs'][0]['status'], 'failed')
        self.outcome['timedOut'] = None
        self.save()
        with self.assertRaisesRegex(ValueError, 'Malformed'):
            import_gsa(self.manifest, {})

    def test_validation_time_rejects_inconsistent_clock(self):
        self.outcome['elapsedMsThroughValidation'] = 139
        self.save()
        with self.assertRaisesRegex(ValueError, 'external timing'):
            import_gsa(self.manifest, {})

    def test_artifact_and_identity_mismatch(self):
        self.outcome['identity']['seed'] = 2
        self.save()
        with self.assertRaisesRegex(ValueError, 'identity'):
            import_gsa(self.manifest, {})
        self.outcome['identity']['seed'] = 1
        self.save()
        (self.dir / 'stderr.txt').write_text('changed')
        with self.assertRaisesRegex(ValueError, 'stream hash'):
            import_gsa(self.manifest, {})


if __name__ == '__main__':
    unittest.main()
