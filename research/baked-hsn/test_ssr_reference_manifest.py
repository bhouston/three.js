"""Reference manifest verifier rejection checks."""
import hashlib
import importlib.util
import pathlib
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('ssr_manifest', pathlib.Path(__file__).with_name('verify_ssr_reference_manifest.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def metadata(seed=1):
    name = f'white_4096_s{seed}'
    return {'job': {'name': name, 'query': f'noise=white&seed={seed}', 'warmup': 128, 'frames': 4096},
            'adapter': {'isFallbackAdapter': False, 'vendor': 'nvidia', 'architecture': 'pascal'},
            'result': {'name': name, 'frameClock': 'manual-v1', 'measuredStartFrameId': 128,
                       'frameIndexAdvance': 4096, 'frameId': 4224, 'width': 960, 'height': 720,
                       'warmup': 128, 'frames': 4096, 'nonFinite': 0, 'noise': 'white'}}


class ManifestTest(unittest.TestCase):
    def test_metadata(self):
        m = metadata()
        module.verify_metadata(m, 1)
        m['result']['frameId'] = 4223
        with self.assertRaises(ValueError):
            module.verify_metadata(m, 1)
        m = metadata()
        m['adapter']['isFallbackAdapter'] = True
        with self.assertRaises(ValueError):
            module.verify_metadata(m, 1)
        with self.assertRaises(ValueError):
            module.verify_metadata(metadata(), 2)

    def test_hash_and_size(self):
        with tempfile.TemporaryDirectory() as directory:
            p = pathlib.Path(directory) / 'image.f32'
            p.write_bytes(b'abc')
            expected = {'bytes': 3, 'sha256': hashlib.sha256(b'abc').hexdigest()}
            self.assertEqual(module.verify_file(p, expected), b'abc')
            p.write_bytes(b'abd')
            with self.assertRaises(ValueError):
                module.verify_file(p, expected)
            p.write_bytes(b'ab')
            with self.assertRaises(ValueError):
                module.verify_file(p, expected)

    def test_manifest_file_set(self):
        with self.assertRaises(ValueError):
            module.verify(pathlib.Path('.'), {'schema': 1, 'capture_files': {} })


if __name__ == '__main__':
    unittest.main()
