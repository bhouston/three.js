import json
import pathlib
import tempfile
import unittest

from ssr_scene_inventory import DIRECTORIES, FILES, collect, main


class SceneInventoryTests(unittest.TestCase):
    def test_records_deterministically_and_detects_every_change(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp) / 'tree'
            root.mkdir()
            for relative in FILES:
                path = root / relative
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(relative.encode())
            for relative in DIRECTORIES:
                path = root / relative / 'module.js'
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b'original')
            manifest = pathlib.Path(tmp) / 'manifest.json'
            expected = collect(root)
            self.assertEqual(main('record', root, manifest)['file_count'], len(FILES) + len(DIRECTORIES))
            self.assertEqual(expected, json.loads(manifest.read_text(encoding='utf8')))
            self.assertEqual(main('verify', root, manifest)['status'], 'verified')
            changed = root / 'src/module.js'
            changed.write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'changed'):
                main('verify', root, manifest)
            changed.write_bytes(b'original')
            added = root / 'examples/jsm/new.js'
            added.write_bytes(b'new')
            with self.assertRaisesRegex(ValueError, 'changed'):
                main('verify', root, manifest)
            added.unlink()
            (root / FILES[3]).unlink()
            with self.assertRaisesRegex(ValueError, 'Missing required'):
                main('verify', root, manifest)
            with self.assertRaisesRegex(ValueError, 'outside'):
                main('record', root, root / 'bad.json')


if __name__ == '__main__':
    unittest.main()
