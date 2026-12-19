import pathlib
import tempfile
import unittest
from gsa_checkpoint_preflight import preflight


class GsaPreflightTests(unittest.TestCase):
    def test_valid_source_and_changed_source_fails(self):
        import hashlib
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            path = root / 'source.ts'
            path.write_bytes(b'a\r\nb\r\n')
            expected = {'source.ts': hashlib.sha256(b'a\nb\n').hexdigest()}
            self.assertFalse(preflight(root, expected)['checkpoint_adapter_implemented'])
            path.write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError, 'source differs'):
                preflight(root, expected)
            path.unlink()
            with self.assertRaises(FileNotFoundError):
                preflight(root, expected)


if __name__ == '__main__':
    unittest.main()
