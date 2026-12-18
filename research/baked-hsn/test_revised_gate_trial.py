import json
import pathlib
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from revised_gate_trial import HERE, check_hsn, check_controls, check_ssr, file_sha, inventory_inputs, main, normalized_hash


def write(path, value):
    path.write_text(json.dumps(value), encoding='utf-8')


def fake_ssr(output, reference, selector='fast'):
    output.mkdir()
    (output / f'candidate_{selector}_mean.f32').write_bytes(b'fake pixels for mocked orchestration only')
    write(output / f'candidate_{selector}.json', {'adapter': {'binding': 'renderer-device-requested-from-adapter-v1', 'isFallbackAdapter': False, 'vendor': 'nvidia', 'architecture': 'pascal'}})
    report = {'selector': selector, 'rmse': .01, 'reference_mode': 'renderer-bound', 'reference_post_capture_verified': True,
              'reference_manifest_sha256': file_sha(reference), 'reference_verification': {'status': 'verified'},
              'reference_mean_sha256': ['hash'] * 4, 'candidate_metadata_sha256': file_sha(output / f'candidate_{selector}.json'),
              'candidate_mean_sha256': file_sha(output / f'candidate_{selector}_mean.f32')}
    write(output / 'candidate-report.json', report)


class RevisedGateTrialTests(unittest.TestCase):
    def test_inventory_pins_reference_and_source_bytes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            tree, hsn, scripts = root / 'tree', root / 'hsn', root / 'scripts'
            for directory in (tree, hsn, scripts):
                directory.mkdir()
            source = tree / 'scene.js'
            source.write_bytes(b'scene')
            asset = tree / 'atlas.png'
            asset.write_bytes(b'atlas')
            dirs, files = [], {}
            for seed in range(1, 5):
                directory = root / f'ref{seed}'
                directory.mkdir()
                dirs.append(directory)
                for suffix in ('.json', '_mean.f32', '_last.f32'):
                    name = f'white_4096_s{seed}{suffix}'
                    path = directory / name
                    path.write_bytes(name.encode())
                    files[name] = {'bytes': path.stat().st_size, 'sha256': file_sha(path)}
            manifest = {'schema': 'renderer-bound-ssr-reference-v1', 'files': files,
                        'checked_source_sha256': {'scene.js': file_sha(source)},
                        'checked_runner_assets': {'atlas': {'path': 'atlas.png', 'sha256': file_sha(asset), 'normalizedLineEndings': False}}}
            manifest_path = root / 'manifest.json'
            write(manifest_path, manifest)
            for name in ('revised_gate_trial.py', 'candidate_hsn_plugin.py', 'candidate_flatfield.py', 'candidate_spectra.py', 'candidate_filter_grid.py', 'fresh_candidate_controls.py', 'capture_ssr_candidate.py', 'run_ssr.mjs'):
                (scripts / name).write_text(name, encoding='utf-8')
            expected = {'noises.py': 'a55bda4bc77d9a729fb82ab32ea5c26de143b5fdedcaf9cbac07655d0479906d', 'integrands.py': 'b319849fae89f32279f39a687e74819b82a06a79f02e08ba00219e44d2920348'}
            def test_hash(path):
                return expected[path.name] if path.name in expected else normalized_hash(path)
            with patch('revised_gate_trial.normalized_hash', side_effect=test_hash):
                inv = inventory_inputs(hsn, tree, manifest_path, dirs, manifest_path, scripts)
                self.assertEqual(len(inv['reference_file_sha256']), 12)
                source.write_bytes(b'changed')
                with self.assertRaisesRegex(ValueError, 'SSR source differs'):
                    inventory_inputs(hsn, tree, manifest_path, dirs, manifest_path, scripts)
                source.write_bytes(b'scene')
                (dirs[0] / 'white_4096_s1_mean.f32').write_bytes(b'changed')
                with self.assertRaisesRegex(ValueError, 'Reference file differs'):
                    inventory_inputs(hsn, tree, manifest_path, dirs, manifest_path, scripts)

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
            self.assertEqual(check_ssr(output, reference, 'fast', ['hash'] * 4)['selector'], 'fast')
            (output / 'candidate_fast_mean.f32').write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'bytes changed'):
                check_ssr(output, reference, 'fast', ['hash'] * 4)
            fake = json.loads((output / 'candidate-report.json').read_text(encoding='utf-8'))
            fake['reference_mode'] = 'historical-unbound'
            write(output / 'candidate-report.json', fake)
            with self.assertRaisesRegex(ValueError, 'reference mode'):
                check_ssr(output, reference, 'fast', ['hash'] * 4)

    def test_failed_child_leaves_no_success_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            output = root / 'trial'
            inventory = {'reference_file_sha256': {f'white_4096_s{i}_mean.f32': 'hash' for i in range(1, 5)}}
            with patch('revised_gate_trial.inventory_inputs', return_value=inventory), patch('revised_gate_trial.subprocess.run', side_effect=subprocess.CalledProcessError(1, 'child')):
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
                    self.assertIn(command[6], ('hsn', 'fast'))
                    self.assertEqual(command[7], '--bound')
                    fake_ssr(pathlib.Path(command[4]), reference, command[6])
                else:
                    self.fail(f'unexpected child: {script}')
                return subprocess.CompletedProcess(command, 0, stdout='', stderr='')
            inventory = {'reference_file_sha256': {f'white_4096_s{i}_mean.f32': 'hash' for i in range(1, 5)}}
            with patch('revised_gate_trial.subprocess.run', side_effect=child), patch('revised_gate_trial.inventory_inputs', return_value=inventory) as inv:
                result = main(root, root, root / 'chrome', reference, [root] * 4, output)
            self.assertEqual(inv.call_count, 2)
            self.assertEqual(seen, [*names, 'fresh_candidate_controls.py', 'capture_ssr_candidate.py', 'capture_ssr_candidate.py'])
            self.assertEqual(len(result['stages']), 6)
            self.assertEqual(set(result['ssr_rmse']), {'hsn', 'fast'})
            self.assertFalse(result['phase_1_gate_passed'])
            self.assertFalse(result['complete_tier_a'])
            changed = {'reference_file_sha256': dict(inventory['reference_file_sha256']), 'changed': True}
            with patch('revised_gate_trial.subprocess.run', side_effect=child), patch('revised_gate_trial.inventory_inputs', side_effect=[inventory, changed]):
                with self.assertRaisesRegex(ValueError, 'inventory changed'):
                    main(root, root, root / 'chrome', reference, [root] * 4, root / 'changed-trial')
            self.assertFalse((root / 'changed-trial' / 'trial-manifest.json').exists())
            with self.assertRaises(FileExistsError):
                main(root, root, root / 'chrome', reference, [root] * 4, output)


if __name__ == '__main__':
    unittest.main()
