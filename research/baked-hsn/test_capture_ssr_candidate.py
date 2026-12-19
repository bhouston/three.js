"""Validate candidate capture metadata independently of a GPU."""
import copy
import hashlib
import tempfile
import importlib.util
import pathlib
import sys
import unittest
import numpy as np

here = pathlib.Path(__file__).parent
sys.path.insert(0, str(here))
spec = importlib.util.spec_from_file_location('capture_ssr_candidate', here / 'capture_ssr_candidate.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def metadata():
    return {'job': {'name': 'candidate_hsn', 'query': 'noise=default', 'warmup': 128, 'frames': 256},
            'adapter': {'isFallbackAdapter': False, 'vendor': 'nvidia', 'architecture': 'pascal',
                        'binding': 'renderer-device-requested-from-adapter-v1'},
            'result': {'name': 'candidate_hsn', 'noise': 'default', 'frameClock': 'manual-v1',
                       'measuredStartFrameId': 128, 'frameIndexAdvance': 256, 'frameId': 384,
                       'width': 960, 'height': 720, 'warmup': 128, 'frames': 256,
                       'nonFinite': 0, 'temporalVariance': .001}}


class CandidateTest(unittest.TestCase):
    def test_reject_invalid_capture(self):
        image = np.zeros(960 * 720 * 3)
        module.validate_candidate(metadata(), image, 'hsn')
        for path, value in [('adapter', {'isFallbackAdapter': True}), ('job', {}), ('result', {})]:
            m = copy.deepcopy(metadata())
            m[path] = value
            with self.assertRaises((ValueError, KeyError)):
                module.validate_candidate(m, image, 'hsn')
        m = copy.deepcopy(metadata())
        del m['adapter']['binding']
        with self.assertRaises(ValueError):
            module.validate_candidate(m, image, 'hsn')
        image[0] = np.nan
        with self.assertRaises(ValueError):
            module.validate_candidate(metadata(), image, 'hsn')

    def test_reference_bytes_and_post_capture_state(self):
        with tempfile.TemporaryDirectory() as directory:
            root = pathlib.Path(directory)
            raw = np.zeros(960 * 720 * 3, dtype='<f4').tobytes()
            paths = [root / str(i) for i in range(4)]
            for path in paths:
                path.write_bytes(raw)
            hashes = [hashlib.sha256(raw).hexdigest()] * 4
            self.assertTrue(np.all(module.load_reference_mean(paths, hashes) == 0))
            paths[2].write_bytes(raw[:-4] + b'changed!')
            with self.assertRaises(ValueError):
                module.load_reference_mean(paths, hashes)
            module.require_stable_reference({'mode': 'bound'}, {'mode': 'bound'}, paths, paths)
            with self.assertRaises(ValueError):
                module.require_stable_reference({'mode': 'bound'}, {'mode': 'historical'}, paths, paths)
            with self.assertRaises(ValueError):
                module.require_stable_reference({}, {}, paths, paths[:-1])


if __name__ == '__main__':
    unittest.main()
