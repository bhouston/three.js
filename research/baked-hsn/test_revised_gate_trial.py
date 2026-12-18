import json
import pathlib
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from revised_gate_trial import HERE, check_hsn, check_controls, check_ssr, file_sha, main


def write(path, value):
    path.write_text(json.dumps(value), encoding='utf-8')


def fake_ssr(output, reference):
    output.mkdir()
    (output / 'candidate_fast_mean.f32').write_bytes(b'fake pixels for mocked orchestration only')
    write(output / 'candidate_fast.json', {'adapter': {'binding': 'renderer-device-requested-from-adapter-v1', 'isFallbackAdapter': False, 'vendor': 'nvidia', 'architecture': 'pascal'}})
    report = {'selector': 'fast', 'rmse': .01, 'reference_mode': 'renderer-bound', 'reference_post_capture_verified': True,
              'reference_manifest_sha256': file_sha(reference), 'reference_verification': {'status': 'verified'},
              'reference_mean_sha256': ['hash'] * 4, 'candidate_metadata_sha256': file_sha(output / 'candidate_fast.json'),
              'candidate_mean_sha256': file_sha(output / 'candidate_fast_mean.f32')}
    write(output / 'candidate-report.json', report)


class RevisedGateTrialTests(unittest.TestCase):
    def test_hsn_conditions_and_heldout_rejection(self):
        files = {'flatfield': 'candidate-hsn-equivalence.json', 'spectra': 'candidate-hsn-spectra.json', 'grid': 'candidate-hsn-filter-grid.json'}
        for stage, name in files.items():
            obj = json.loads((HERE / name).read_text(encoding='utf-8-sig'))
            check_hsn(stage, obj)
            obj['hsn_reference_checked'] = False
            with self.assertRaises(ValueError):
                check_hsn(stage, obj)
        obj = json.loads((HERE / files['grid']).read_text(encoding='utf-8-sig'))
        obj['results'][0]['root_seed'] = 5
        with self.assertRaises(ValueError):
            check_hsn('grid', obj)

    def test_existing_controls_and_mutated_output(self):
        with tempfile.TemporaryDirectory() as tmp:
            output = pathlib.Path(tmp) / 'controls'
            shutil.copytree(HERE / 'fresh-controls-example-final', output)
            check_controls(output)
            (output / 'fast-grid.json').write_text('changed', encoding='utf-8')
            with self.assertRaisesRegex(ValueError, 'hash'):
                check_controls(output)

    def test_bound_ssr_rejects_changed_bytes_and_unbound_reference(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            reference = root / 'reference.json'
            reference.write_text('{}', encoding='utf-8')
            output = root / 'ssr'
            fake_ssr(output, reference)
            self.assertEqual(check_ssr(output, reference)['selector'], 'fast')
            (output / 'candidate_fast_mean.f32').write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'bytes changed'):
                check_ssr(output, reference)
            fake = json.loads((output / 'candidate-report.json').read_text(encoding='utf-8'))
            fake['reference_mode'] = 'historical-unbound'
            write(output / 'candidate-report.json', fake)
            with self.assertRaisesRegex(ValueError, 'reference mode'):
                check_ssr(output, reference)

    def test_failed_child_leaves_no_success_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            output = root / 'trial'
            with patch('revised_gate_trial.subprocess.run', side_effect=subprocess.CalledProcessError(1, 'child')):
                with self.assertRaises(subprocess.CalledProcessError):
                    main(root, root, root / 'chrome', root / 'reference.json', [root] * 4, output)
            self.assertTrue(output.exists())
            self.assertFalse((output / 'trial-manifest.json').exists())

    def test_orchestration_with_mocked_children_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            reference = root / 'reference.json'
            reference.write_text('{}', encoding='utf-8')
            output = root / 'trial'
            seen = []
            names = {'candidate_flatfield.py': 'candidate-hsn-equivalence.json', 'candidate_spectra.py': 'candidate-hsn-spectra.json', 'candidate_filter_grid.py': 'candidate-hsn-filter-grid.json'}
            def child(command, **kwargs):
                script = pathlib.Path(command[1]).name
                seen.append(script)
                if script in names:
                    self.assertEqual(command[-1], '--check-hsn')
                    return subprocess.CompletedProcess(command, 0, stdout=(HERE / names[script]).read_text(encoding='utf-8-sig'), stderr='')
                if script == 'fresh_candidate_controls.py':
                    shutil.copytree(HERE / 'fresh-controls-example-final', command[-1])
                elif script == 'capture_ssr_candidate.py':
                    self.assertEqual(command[3], '-')
                    self.assertEqual(command[6:8], ['fast', '--bound'])
                    fake_ssr(pathlib.Path(command[4]), reference)
                else:
                    self.fail(f'unexpected child: {script}')
                return subprocess.CompletedProcess(command, 0, stdout='', stderr='')
            with patch('revised_gate_trial.subprocess.run', side_effect=child):
                result = main(root, root, root / 'chrome', reference, [root] * 4, output)
            self.assertEqual(seen, [*names, 'fresh_candidate_controls.py', 'capture_ssr_candidate.py'])
            self.assertEqual(len(result['stages']), 5)
            self.assertFalse(result['phase_1_gate_passed'])
            self.assertFalse(result['complete_tier_a'])
            with self.assertRaises(FileExistsError):
                main(root, root, root / 'chrome', reference, [root] * 4, output)


if __name__ == '__main__':
    unittest.main()
