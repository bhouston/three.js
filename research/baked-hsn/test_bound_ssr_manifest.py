"""Mock reference metadata; never launch the browser or GPU."""
import copy
import importlib.util
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('bound_ssr_manifest', pathlib.Path(__file__).with_name('bound_ssr_manifest.py'))
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)


def metadata(seed):
    name = f'white_4096_s{seed}'
    return {'job': {'name': name, 'query': f'noise=white&seed={seed}', 'warmup': 128, 'frames': 4096},
            'adapter': {'binding': module.BINDING, 'vendor': 'nvidia', 'isFallbackAdapter': False},
            'provenance': copy.deepcopy(module.PROVENANCE),
            'result': {'name': name, 'noise': 'white', 'frameClock': 'manual-v1', 'measuredStartFrameId': 128,
                       'frameIndexAdvance': 4096, 'frameId': 4224, 'width': 960, 'height': 720,
                       'warmup': 128, 'frames': 4096, 'nonFinite': 0}}


class BoundManifestTest(unittest.TestCase):
    def test_metadata_rejects_unbound_fallback_and_wrong_clock(self):
        module.validate_metadata(metadata(1), 1)
        for key, value in [('binding', None), ('isFallbackAdapter', True), ('vendor', 'unknown'), ('description', 'SwiftShader')]:
            m = metadata(1)
            m['adapter'][key] = value
            with self.assertRaises(ValueError):
                module.validate_metadata(m, 1)
        m = metadata(1)
        m['result']['frameIndexAdvance'] = 4095
        with self.assertRaises(ValueError):
            module.validate_metadata(m, 1)
        m = metadata(1)
        m['provenance']['fastAtlas']['sha256'] = 'wrong'
        with self.assertRaises(ValueError):
            module.validate_metadata(m, 1)
        with self.assertRaises(ValueError):
            module.validate_metadata(metadata(2), 1)

    def test_real_pixel_validation(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / 'test.f32'
            p.write_bytes(b'bad')
            with self.assertRaises(ValueError):
                module.image_bytes(p)
            import numpy as np
            pixels = np.zeros(960 * 720 * 3, dtype='<f4')
            p.write_bytes(pixels.tobytes())
            module.image_bytes(p)
            pixels[0] = np.nan
            p.write_bytes(pixels.tobytes())
            with self.assertRaises(ValueError):
                module.image_bytes(p)

    def test_four_seeds_hashes_and_source_fail_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            dirs = []
            for seed in range(1, 5):
                p = root / str(seed)
                p.mkdir()
                dirs.append(p)
                (p / f'white_4096_s{seed}.json').write_text(json.dumps(metadata(seed)), encoding='utf8')
            source = root / 'source'
            source.mkdir()
            (source / 'scene').write_bytes(b'scene')
            # Mock the FAST file set and image reads; no browser or GPU is involved.
            with patch.object(module, 'PROVENANCE', {}), patch.object(module, 'image_bytes', return_value=b'pixels'), patch.object(module, 'validate_metadata'):
                hashes = {'scene': module.hash_bytes(b'scene')}
                first = module.build(source, dirs, hashes)
                self.assertEqual(len(first['files']), 12)
                self.assertEqual(first, module.build(source, dirs, hashes))
                (source / 'scene').write_bytes(b'changed')
                with self.assertRaises(ValueError):
                    module.build(source, dirs, hashes)
                with self.assertRaises(ValueError):
                    module.build(source, dirs[:3], hashes)


if __name__ == '__main__':
    unittest.main()
