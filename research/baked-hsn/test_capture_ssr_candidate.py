"""Validate candidate capture metadata independently of a GPU."""
import copy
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


if __name__ == '__main__':
    unittest.main()
