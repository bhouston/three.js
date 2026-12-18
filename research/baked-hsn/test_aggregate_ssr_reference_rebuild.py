"""CPU-only integrity and timing checks for the aggregation workflow."""
import json
import pathlib
import tempfile
import unittest
from unittest.mock import patch

import aggregate_ssr_reference_rebuild as target


class AggregateTests(unittest.TestCase):
    def test_reject_duplicate_directories(self):
        with self.assertRaises(ValueError):
            target.aggregate(pathlib.Path('.'), [pathlib.Path('.')] * 4)

    def test_aggregation_and_tampering(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            sources = {'some': 'hash'}
            original = {'checked_source_sha256': sources, 'files': {}}
            fresh = {'files': {}}
            dirs = []
            for seed in range(1, 5):
                d = root / str(seed)
                d.mkdir()
                dirs.append(d)
                for suffix in ('.json', '_mean.f32', '_last.f32'):
                    filename = f'white_4096_s{seed}{suffix}'
                    (d / filename).write_bytes(b'capture')
                    fresh['files'][filename] = {'bytes': 7, 'sha256': target.sha(b'capture')}
                    original['files'][filename] = fresh['files'][filename]
            raw = json.dumps(original).encode()
            (root / 'bound-ssr-reference.json').write_bytes(raw)
            (root / 'ssr-reference-manifest.json').write_text(json.dumps({'provenance': {'reported_source_hashes': sources}}))
            for seed, d in enumerate(dirs, 1):
                files = {k: {**v, 'matches_bound_reference': True} for k, v in fresh['files'].items() if k.startswith(f'white_4096_s{seed}')}
                (d / 'rebuild-timing.json').write_text(json.dumps({'seed': seed, 'conditions': 'warm', 'elapsed_seconds': seed * 10,
                    'under_600_seconds': True, 'bound_manifest_sha256': target.sha(raw), 'files': files}))
            with patch.object(target, 'HERE', root), patch.object(target, 'check_tree'), patch.object(target, 'build', return_value=fresh):
                result = target.aggregate(root, dirs)
                self.assertEqual(result['sum_capture_seconds'], 100)
                self.assertTrue(result['all_seeds_under_600_seconds'])
                report = json.loads((dirs[0] / 'rebuild-timing.json').read_text())
                report['elapsed_seconds'] = float('nan')
                (dirs[0] / 'rebuild-timing.json').write_text(json.dumps(report))
                with self.assertRaises(ValueError):
                    target.aggregate(root, dirs)
                report['elapsed_seconds'] = 10
                report['files']['white_4096_s1_mean.f32']['sha256'] = 'bad'
                (dirs[0] / 'rebuild-timing.json').write_text(json.dumps(report))
                with self.assertRaises(ValueError):
                    target.aggregate(root, dirs)


if __name__ == '__main__':
    unittest.main()
