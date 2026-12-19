import json
import pathlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from fresh_candidate_controls import create_output, digest, run_json_stage


class FreshCandidateControlsTests(unittest.TestCase):
    def test_new_directory_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = create_output(pathlib.Path(tmp) / 'run')
            (output / 'keep').write_text('original', encoding='utf-8')
            with self.assertRaises(FileExistsError):
                create_output(output)
            self.assertEqual((output / 'keep').read_text(encoding='utf-8'), 'original')

    def test_subprocess_failure_and_malformed_json_are_not_written(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = pathlib.Path(tmp) / 'result.json'
            with patch('fresh_candidate_controls.subprocess.run') as run:
                run.side_effect = subprocess.CalledProcessError(1, 'child')
                with self.assertRaises(subprocess.CalledProcessError):
                    run_json_stage(['child'], output)
                self.assertFalse(output.exists())
                run.side_effect = None
                run.return_value = subprocess.CompletedProcess([], 0, stdout='bad', stderr='')
                with self.assertRaises(json.JSONDecodeError):
                    run_json_stage(['child'], output)
                self.assertFalse(output.exists())

    def test_example_manifest_and_recorded_outputs(self):
        root = pathlib.Path(__file__).resolve().parent / 'fresh-controls-example-final'
        manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8-sig'))
        self.assertGreater(manifest['overall_wall_seconds_before_manifest'], 0)
        for stage in manifest['stages']:
            if 'output' in stage:
                self.assertEqual(digest(root / stage['output']), stage['normalized_sha256'])
        self.assertEqual(manifest['stages'][-2]['conditions'], {'fast': 40, 'white': 40})

    def test_completed_stage_writes_json_and_digest(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = pathlib.Path(tmp) / 'result.json'
            with patch('fresh_candidate_controls.subprocess.run') as run:
                run.return_value = subprocess.CompletedProcess([], 0, stdout='{"value": 1}', stderr='')
                obj, elapsed = run_json_stage(['child'], output)
                self.assertEqual(obj, {'value': 1})
                self.assertEqual(json.loads(output.read_text(encoding='utf-8')), obj)
                self.assertEqual(len(digest(output)), 64)
                self.assertGreaterEqual(elapsed, 0)
                self.assertTrue(run.call_args.kwargs['check'])


if __name__ == '__main__':
    unittest.main()
