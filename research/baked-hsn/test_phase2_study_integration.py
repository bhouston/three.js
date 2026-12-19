"""Actual orchestrator and importer integration with synthetic CPU-only child outputs."""
import hashlib
import json
import pathlib
import subprocess
import tempfile
import unittest

from phase2_aggregate import aggregate
from phase2_gsa_import import import_gsa
from phase2_import import import_runs
from phase2_study_fast_request import request_from_outcome, failure_from_outcome

HERE = pathlib.Path(__file__).resolve().parent


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


class StudyImportIntegrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.white = {0: 1., 1: 1., 7: 1., 24: 1.}

    def fixture(self, mode):
        output = self.root / mode
        subprocess.run(['node', str(HERE / 'phase2-study-integration-fixture.mjs'), str(output), mode], check=True, capture_output=True, text=True)
        return output

    def fast_import(self, *directories):
        manifest = {'schema': 'phase2-fast-import-v1', 'expected_sources': {'a': 'a' * 64}, 'expected_runner_hashes': {'b': 'b' * 64}, 'expected_instrumented_page_sha256': 'c' * 64,
                    'runs': [request_from_outcome(directory) for directory in directories]}
        return import_runs(manifest, self.white)['runs']

    def gsa_import(self, *directories):
        entries = []
        for directory in directories:
            identity = read(directory / 'identity.json')
            driver = directory / 'driver-output.json'
            report = read(driver) if driver.exists() else None
            entries.append({'arm': 'gsa', 'root': identity['seed'], 'budget_ms': identity['budget'], 'repetition': identity['repetition'], 'directory': str(directory),
                            'identity_sha256': sha(directory / 'identity.json'), 'outcome_sha256': sha(directory / 'outcome.json'),
                            'driver_sha256': sha(driver) if report else None,
                            'volume_sha256': report['result']['result']['sha256'] if report and report['result']['result'] else None})
        manifest = {'schema': 'phase2-gsa-import-v1', 'expected_bundle': {'manifestSha256': 'a' * 64}, 'expected_sources': {'/generator.js': 'b' * 64}, 'expected_chrome_sha256': 'c' * 64, 'runs': entries}
        return import_gsa(manifest, self.white)['runs']

    def test_real_orchestrator_outputs_into_both_real_importers(self):
        out = self.fixture('gsa-failure')
        summary = read(out / 'study-summary.json')
        self.assertEqual(summary['attempted'], 51)
        fast = self.fast_import(out / '000', out / '001')
        gsa = self.gsa_import(out / '048', out / '049', out / '050')
        self.assertEqual([r['status'] for r in fast], ['accepted', 'late'])
        self.assertEqual([r['status'] for r in gsa], ['accepted', 'late', 'failed'])
        self.assertEqual(len(fast[0]['evaluation']['threshold_rows']), 112)
        self.assertEqual(len(gsa[0]['evaluation']['threshold_rows']), 112)
        results = aggregate({'schema': 'phase2-scalar-runs-v1', 'include_gsa': True, 'runs': fast + gsa})
        self.assertEqual(results['status_counts']['accepted'], 2)
        self.assertEqual(results['status_counts']['late'], 2)
        self.assertEqual(results['status_counts']['failed'], 1)
        self.assertEqual(len(results['missing_runs']), 187)
        self.assertFalse((out / '051').exists())
        failed_path = out / '050' / 'outcome.json'
        failed = read(failed_path)
        failed['exitCode'] = None
        failed_path.write_text(json.dumps(failed), encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'does not record a failure'):
            self.gsa_import(out / '050')
        (out / '048' / 'stdout.txt').write_text('tampered', encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'stream hash'):
            self.gsa_import(out / '048')

    def test_failed_fast_without_driver_record_is_not_fabricated(self):
        out = self.fixture('fast-failure')
        row = failure_from_outcome(out / '000')
        self.assertEqual(row['status'], 'failed')
        self.assertIsNone(row['partial_record_sha256'])
        self.assertFalse((out / '000' / 'driver-output').exists())
        result = aggregate({'schema': 'phase2-scalar-runs-v1', 'include_gsa': True, 'runs': [row]})
        self.assertEqual(result['status_counts']['failed'], 1)
        self.assertEqual(len(result['missing_runs']), 191)
        with self.assertRaisesRegex(ValueError, 'successful'):
            request_from_outcome(out / '000')
        outcome_path = out / '000' / 'outcome.json'
        outcome = read(outcome_path)
        outcome['identity']['seed'] = True
        outcome_path.write_text(json.dumps(outcome), encoding='utf8')
        with self.assertRaisesRegex(ValueError, 'identity'):
            failure_from_outcome(out / '000')

    def test_inbox_stop_preserves_successes_and_missing_runs(self):
        out = self.fixture('inbox')
        summary = read(out / 'study-summary.json')
        self.assertEqual(summary['attempted'], 2)
        self.assertIn('Pending', summary['failure']['reason'])
        rows = self.fast_import(out / '000', out / '001')
        result = aggregate({'schema': 'phase2-scalar-runs-v1', 'include_gsa': True, 'runs': rows})
        self.assertEqual([r['status'] for r in rows], ['accepted', 'late'])
        self.assertEqual(len(result['missing_runs']), 190)
        self.assertFalse((out / '002').exists())
        self.assertEqual(len(read(self.root / 'inbox-inbox.json')['comments']), 1)
        with self.assertRaisesRegex(ValueError, 'does not record a failure'):
            failure_from_outcome(out / '000')


if __name__ == '__main__':
    unittest.main()
