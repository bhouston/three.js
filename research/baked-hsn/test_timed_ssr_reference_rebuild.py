"""CPU-only tests for the reference rebuild wrapper."""
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import timed_ssr_reference_rebuild as target


class RebuildTests(unittest.TestCase):
    def test_invalid_inputs_fail_before_process(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(target.subprocess, 'run') as process:
            root = pathlib.Path(tmp)
            for seed, conditions in ((5, 'cold'), (1, ' ')):
                with self.assertRaises(ValueError):
                    target.run(root, root, seed, root / 'out', conditions)
            with self.assertRaises(ValueError):
                target.run(root, root, 1, root, 'cold')
            process.assert_not_called()

    def test_capture_checks_inventory_metadata_and_reports_hash_match(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            name = 'white_4096_s1'
            meta = {'example': 1}
            (root / f'{name}.json').write_text(json.dumps(meta), encoding='utf8')
            for suffix in ('_mean.f32', '_last.f32'):
                (root / (name + suffix)).write_bytes(b'image')
            manifest = {'files': {p.name: {'bytes': len(p.read_bytes()), 'sha256': target.sha(p.read_bytes())} for p in root.iterdir()}}
            with patch.object(target, 'validate_metadata') as validate, patch.object(target, 'image_bytes', side_effect=lambda p: p.read_bytes()):
                result = target.check_capture(root, 1, manifest)
                validate.assert_called_once_with(meta, 1)
                self.assertTrue(all(row['matches_bound_reference'] for row in result.values()))
                (root / 'extra').touch()
                with self.assertRaises(ValueError):
                    target.check_capture(root, 1, manifest)

    def test_tree_rejects_wrong_schema(self):
        with self.assertRaises(ValueError):
            target.check_tree(pathlib.Path('.'), {'schema': 'wrong'})


if __name__ == '__main__':
    unittest.main()
