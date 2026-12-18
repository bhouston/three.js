"""Mock-only orchestration tests; do not launch GPU work."""
import importlib.util
import json
import pathlib
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('phase1_fresh_hsn', pathlib.Path(__file__).with_name('phase1_fresh_hsn.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class FreshTimingTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = pathlib.Path(self.temp.name)
        self.output = self.root / 'output'
        self.calls = []
        self.ref = {'status': 'verified', 'capture_files_checked': 12, 'source_files_checked': list(range(6))}

    def invoke(self, cmd):
        self.calls.append(cmd)
        script = pathlib.Path(cmd[1]).name
        if script == 'hsn_workflow_manifest.py':
            if cmd[2] == 'record':
                pathlib.Path(cmd[4]).write_text('{}', encoding='utf8')
            return json.dumps({'status': 'recorded' if cmd[2] == 'record' else 'verified', 'workflow_files': 23, 'hsn_files': 4})
        if script == 'candidate_flatfield.py':
            return json.dumps({'hsn_reference_checked': True, 'prefix_results': [1] * 8, 'results': [1] * 32, 'plugin_normalized_sha256': 'abc'})
        if script == 'candidate_scalar_comparison.py':
            return json.dumps({'conditions': [1] * 64, 'root_summaries': [1] * 16, 'plugin_normalized_sha256': 'abc'})
        if script == 'candidate_spectra.py':
            return json.dumps({'hsn_reference_checked': True, 'scalar_results': [1] * 32, 'threshold_results': [1] * 16, 'plugin_normalized_sha256': 'abc'})
        if script == 'candidate_filter_grid.py':
            return json.dumps({'hsn_reference_checked': True, 'results': [1] * 192, 'plugin_normalized_sha256': 'abc'})
        if script == 'candidate_grid_comparison.py':
            return json.dumps({'conditions': [1] * 192, 'root_summaries': [1] * 48, 'plugin_normalized_sha256': 'abc'})
        if script in ('verify_ssr_reference_manifest.py', 'ssr_reference_selection.py'):
            details = dict(self.ref)
            if script == 'ssr_reference_selection.py':
                details.update(reference_mode='renderer-bound', manifest_sha256='boundhash')
            return json.dumps(details)
        if script == 'capture_ssr_candidate.py':
            p = pathlib.Path(cmd[4])
            p.mkdir()
            (p / 'candidate-report.json').write_text(json.dumps({'selector': 'hsn', 'rmse': .01, 'reference_verification': self.ref, 'reference_mode': 'renderer-bound' if '--bound' in cmd else 'historical-unbound', 'reference_manifest_sha256': 'boundhash'}), encoding='utf8')
            return 'browser output and progress\n'
        raise AssertionError(script)

    def run_it(self, invoke=None):
        return module.run(self.root, self.root, self.root, self.root / 'chrome', self.output, invoke=invoke or self.invoke)

    def test_all_stages_and_no_reuse(self):
        report = self.run_it()
        self.assertEqual(report['status'], 'ok')
        self.assertEqual([s['name'] for s in report['stages']], ['inventory_start', 'flatfield', 'scalar_comparison', 'spectra', 'filter_grid', 'grid_comparison', 'reference', 'ssr', 'inventory_end'])
        self.assertEqual(len(self.calls), 9)
        self.assertTrue(all(s['wall_seconds'] >= 0 for s in report['stages']))
        self.assertEqual(json.loads((self.output / 'report.json').read_text()), report)
        with self.assertRaises(FileExistsError):
            self.run_it()

    def test_bound_mode(self):
        result = module.run(self.root, self.root, None, self.root / 'chrome', self.output, invoke=self.invoke, bound_manifest=self.root / 'manifest', bound_dirs=[self.root] * 4)
        self.assertEqual(result['status'], 'ok')
        self.assertEqual(result['reference_mode'], 'renderer-bound')
        self.assertIn('--bound', self.calls[6])
        self.assertIn('--bound', self.calls[7])

    def test_failure_stops_and_reports(self):
        def invoke(cmd):
            if pathlib.Path(cmd[1]).name == 'candidate_spectra.py':
                raise subprocess.CalledProcessError(1, cmd)
            return self.invoke(cmd)
        report = self.run_it(invoke)
        self.assertEqual(report['status'], 'failed')
        self.assertEqual(report['failed_stage'], 'spectra')
        self.assertEqual(len(report['stages']), 3)
        self.assertFalse((self.output / 'ssr').exists())
        self.assertEqual(json.loads((self.output / 'report.json').read_text())['status'], 'failed')

    def test_incomplete_reference_rejected_before_ssr(self):
        self.ref['capture_files_checked'] = 11
        report = self.run_it()
        self.assertEqual(report['status'], 'failed')
        self.assertEqual(report['failed_stage'], 'reference')
        self.assertFalse((self.output / 'ssr').exists())

    def test_filter_grid_coverage_rejected(self):
        def invoke(cmd):
            response = self.invoke(cmd)
            if pathlib.Path(cmd[1]).name == 'candidate_filter_grid.py':
                data = json.loads(response)
                data['results'].pop()
                return json.dumps(data)
            return response
        report = self.run_it(invoke)
        self.assertEqual(report['status'], 'failed')
        self.assertEqual(report['failed_stage'], 'filter_grid')
        self.assertFalse((self.output / 'ssr').exists())

    def test_plugin_mismatch_rejected(self):
        def invoke(cmd):
            response = self.invoke(cmd)
            if pathlib.Path(cmd[1]).name == 'candidate_spectra.py':
                data = json.loads(response)
                data['plugin_normalized_sha256'] = 'different'
                return json.dumps(data)
            return response
        report = self.run_it(invoke)
        self.assertEqual(report['status'], 'failed')
        self.assertEqual(report['failed_stage'], 'spectra')


if __name__ == '__main__':
    unittest.main()
