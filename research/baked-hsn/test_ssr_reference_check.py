import json
import pathlib
import tempfile
import unittest

from ssr_reference_check import load


class ReferenceMetadataTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = pathlib.Path(self.tmp.name)
        self.meta = {
            'job': {'query': 'noise=white&seed=1', 'warmup': 128},
            'adapter': {'isFallbackAdapter': False, 'vendor': 'nvidia'},
            'result': {'frameClock': 'manual-v1', 'frameIndexAdvance': 4096, 'frames': 4096,
                       'nonFinite': 0, 'warmup': 128, 'width': 960, 'height': 720, 'noise': 'white'},
        }

    def reject(self, expected):
        (self.root / 'case.json').write_text(json.dumps(self.meta))
        with self.assertRaisesRegex(ValueError, expected):
            load(self.root, 'case', 1, 4096)

    def test_rejects_software_adapter(self):
        self.meta['adapter']['isFallbackAdapter'] = True
        self.reject('hardware')

    def test_rejects_wrong_frame_count(self):
        self.meta['result']['frameIndexAdvance'] = 4095
        self.reject('frame clock')

    def test_rejects_wrong_seed(self):
        self.meta['job']['query'] = 'noise=white&seed=2'
        self.reject('seed')

    def test_rejects_nonfinite_capture(self):
        self.meta['result']['nonFinite'] = 1
        self.reject('non-finite')


if __name__ == '__main__':
    unittest.main()
