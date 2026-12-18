"""Reference mode selection tests without GPU work."""
import importlib.util
import json
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch

here = pathlib.Path(__file__).parent
sys.path.insert(0, str(here))
spec = importlib.util.spec_from_file_location('selection', here / 'ssr_reference_selection.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


class SelectionTest(unittest.TestCase):
    def test_bound_pin_and_manifest_match(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            old = {'provenance': {'reported_source_hashes': {}}}
            (root / 'ssr-reference-manifest.json').write_text(json.dumps(old), encoding='utf8')
            expected = {'files': {**{str(i): {} for i in range(8)}, **{f'white_4096_s{i}_mean.f32': {'sha256': str(i)} for i in range(1, 5)}}, 'checked_source_sha256': {str(i): '' for i in range(6)}}
            data = json.dumps(expected)
            (root / 'bound-ssr-reference.json').write_text(data, encoding='utf8')
            candidate = root / 'external.json'
            candidate.write_text(data, encoding='utf8')
            dirs = [root / str(i) for i in range(4)]
            with patch.object(module, 'HERE', root), patch.object(module, 'build', return_value=expected):
                result, paths = module.select_reference(root, None, candidate, dirs)
                self.assertEqual(result['mode'], 'renderer-bound')
                self.assertEqual(len(paths), 4)
                self.assertEqual(result['verification']['capture_files_checked'], 12)
                candidate.write_text('{}', encoding='utf8')
                with self.assertRaises(ValueError):
                    module.select_reference(root, None, candidate, dirs)
                with self.assertRaises(ValueError):
                    module.select_reference(root, root, candidate, dirs)
                with self.assertRaises(ValueError):
                    module.select_reference(root, None, candidate, dirs[:3])

    def test_historical_explicit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            (root / 'ssr-reference-manifest.json').write_text(json.dumps({'capture_files': {f'white_4096_s{i}_mean.f32': {'sha256': str(i)} for i in range(1, 5)}}), encoding='utf8')
            with patch.object(module, 'HERE', root), patch.object(module, 'verify', return_value={'status': 'verified'}):
                result, paths = module.select_reference(root, root)
                self.assertEqual(result['mode'], 'historical-unbound')
                self.assertEqual(len(paths), 4)


if __name__ == '__main__':
    unittest.main()
