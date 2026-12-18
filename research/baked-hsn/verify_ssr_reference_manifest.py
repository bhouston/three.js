"""Verify frozen development SSR reference artifacts and optional reported sources.

Usage: python verify_ssr_reference_manifest.py CAPTURE_DIRECTORY [SOURCE_TREE]
"""
import hashlib
import json
import pathlib
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent


def verify_file(path, expected):
    raw = path.read_bytes()
    if len(raw) != expected['bytes'] or hashlib.sha256(raw).hexdigest() != expected['sha256']:
        raise ValueError(f'{path.name}: size or SHA-256 mismatch')
    return raw


def verify_metadata(metadata, seed):
    name = f'white_4096_s{seed}'
    job, result, adapter = metadata['job'], metadata['result'], metadata['adapter']
    if job != {'name': name, 'query': f'noise=white&seed={seed}', 'warmup': 128, 'frames': 4096}:
        raise ValueError(f'{name}: job fields differ')
    expected = {'name': name, 'frameClock': 'manual-v1', 'measuredStartFrameId': 128,
                'frameIndexAdvance': 4096, 'frameId': 4224, 'width': 960, 'height': 720,
                'warmup': 128, 'frames': 4096, 'nonFinite': 0, 'noise': 'white'}
    for key, value in expected.items():
        if result.get(key) != value:
            raise ValueError(f'{name}: result field {key} differs')
    if adapter.get('isFallbackAdapter') is not False or adapter.get('vendor') != 'nvidia' or adapter.get('architecture') != 'pascal':
        raise ValueError(f'{name}: adapter metadata differs')


def verify(root, manifest, source_tree=None):
    expected_names = {f'white_4096_s{seed}{suffix}' for seed in range(1, 5)
                      for suffix in ('.json', '_mean.f32', '_last.f32')}
    files = manifest['capture_files']
    if manifest['schema'] != 1 or set(files) != expected_names:
        raise ValueError('Unexpected manifest schema or capture file set')
    for seed in range(1, 5):
        name = f'white_4096_s{seed}'
        metadata = json.loads(verify_file(root / f'{name}.json', files[f'{name}.json']).decode('utf-8-sig'))
        verify_metadata(metadata, seed)
        for suffix in ('_mean.f32', '_last.f32'):
            raw = verify_file(root / f'{name}{suffix}', files[f'{name}{suffix}'])
            image = np.frombuffer(raw, dtype='<f4')
            if image.size != 960 * 720 * 3 or not np.isfinite(image).all():
                raise ValueError(f'{name}{suffix}: invalid float image')
    checked = []
    if source_tree is not None:
        for name, expected in manifest['provenance']['reported_source_hashes'].items():
            if pathlib.PurePosixPath(name).is_absolute() or '..' in pathlib.PurePosixPath(name).parts:
                raise ValueError('Invalid source path')
            path = source_tree.joinpath(*pathlib.PurePosixPath(name).parts)
            if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
                raise ValueError(f'{name}: source SHA-256 mismatch')
            checked.append(name)
    return {'status': 'verified', 'capture_files_checked': len(files), 'source_files_checked': checked,
            'source_status': 'six reported source hashes matched; capture-to-source binding and complete graph unverified' if checked else 'not supplied; provenance unverified',
            'scope': 'integrity and metadata consistency only; no reference correctness or independent-stream claim'}


def main():
    if len(sys.argv) not in (2, 3):
        raise SystemExit('Expected CAPTURE_DIRECTORY [SOURCE_TREE]')
    manifest = json.loads((HERE / 'ssr-reference-manifest.json').read_text(encoding='utf8'))
    source = pathlib.Path(sys.argv[2]) if len(sys.argv) == 3 else None
    print(json.dumps(verify(pathlib.Path(sys.argv[1]), manifest, source), indent=2))


if __name__ == '__main__':
    main()
