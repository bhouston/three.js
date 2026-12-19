import json
import pathlib
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from timed_revised_gate_trial import main


class ExternalTimingTests(unittest.TestCase):
    def test_measures_completed_child_and_rejects_bad_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            output = root / 'trial'
            args = [str(root)] * 8 + [str(output)]
            result = {'phase_1_gate_passed': False, 'complete_tier_a': False}
            def child(command, **kwargs):
                self.assertTrue(kwargs['check'])
                output.mkdir()
                (output / 'trial-manifest.json').write_text(json.dumps(result), encoding='utf8')
                return subprocess.CompletedProcess(command, 0, stdout=json.dumps(result), stderr='')
            with patch('timed_revised_gate_trial.subprocess.run', side_effect=child):
                report = main(args, 'warm cache; no competing work')
            self.assertGreaterEqual(report['wall_seconds_through_manifest_verification'], 0)
            self.assertEqual(json.loads((output / 'outer-timing.json').read_text(encoding='utf8')), report)
            self.assertIn('excluded', report['timing_scope'])
            with self.assertRaises(FileExistsError):
                main(args, 'conditions')
            with self.assertRaises(ValueError):
                main([str(root)] * 8 + [str(root / 'other')], ' ')
            output = root / 'bad'
            args[-1] = str(output)
            def bad_child(command, **kwargs):
                output.mkdir()
                (output / 'trial-manifest.json').write_text('{}', encoding='utf8')
                return subprocess.CompletedProcess(command, 0, stdout=json.dumps(result), stderr='')
            with patch('timed_revised_gate_trial.subprocess.run', side_effect=bad_child):
                with self.assertRaisesRegex(ValueError, 'manifest differ'):
                    main(args, 'conditions')
            self.assertFalse((output / 'outer-timing.json').exists())
            with patch('timed_revised_gate_trial.subprocess.run', side_effect=subprocess.CalledProcessError(1, 'child')):
                with self.assertRaises(subprocess.CalledProcessError):
                    main([str(root)] * 8 + [str(root / 'failed')], 'conditions')


if __name__ == '__main__':
    unittest.main()
