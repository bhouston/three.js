"""Synthetic manifest inventory checks; no GPU work."""
import importlib.util
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('manifest', pathlib.Path(__file__).with_name('hsn_workflow_manifest.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class WorkflowManifestTest(unittest.TestCase):
    def test_hashes_mutation_and_missing_input(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'workflow').mkdir()
            (root / 'hsn').mkdir()
            a, b = root / 'workflow' / 'a.py', root / 'hsn' / 'b.py'
            a.write_bytes(b'one')
            b.write_bytes(b'two')
            with patch.object(module, 'FILES', ('a.py',)), patch.object(module, 'HSN_FILES', ('b.py',)):
                original = module.collect(a.parent, b.parent, versions={'python': 'test'})
                self.assertEqual(original, module.collect(a.parent, b.parent, versions={'python': 'test'}))
                a.write_bytes(b'changed')
                self.assertNotEqual(original, module.collect(a.parent, b.parent, versions={'python': 'test'}))
                b.unlink()
                with self.assertRaises(FileNotFoundError):
                    module.collect(a.parent, b.parent, versions={'python': 'test'})

    def test_runtime_versions_are_part_of_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            with patch.object(module, 'FILES', ()), patch.object(module, 'HSN_FILES', ()):
                self.assertNotEqual(module.collect(root, root, {'python': 'a'}), module.collect(root, root, {'python': 'b'}))

    def test_record_verify_rejects_mutation_and_overwrite(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            (root / 'a.py').write_bytes(b'original')
            out = root / 'manifest.json'
            with patch.object(module, 'HERE', root), patch.object(module, 'FILES', ('a.py',)), patch.object(module, 'HSN_FILES', ()):
                with patch.object(sys, 'argv', ['tool', 'record', str(root), str(out)]):
                    module.main()
                    with self.assertRaises(FileExistsError):
                        module.main()
                with patch.object(sys, 'argv', ['tool', 'verify', str(root), str(out)]):
                    module.main()
                    (root / 'a.py').write_bytes(b'changed')
                    with self.assertRaises(ValueError):
                        module.main()


if __name__ == '__main__':
    unittest.main()
