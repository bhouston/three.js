"""Build or verify an independent renderer-bound SSR reference manifest.

Usage: python bound_ssr_manifest.py {build|verify} TREE MANIFEST DIR1 DIR2 DIR3 DIR4
"""
import hashlib
import json
import pathlib
import re
import sys

import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
BINDING = 'renderer-device-requested-from-adapter-v1'
PROVENANCE = {
    'fastAtlas': {'path': 'examples/textures/noises/fast/gauss1-ema01-spatio-temporal.png', 'sha256': '2f720e87953d2f013a17e5ed13649aeddbee93ba913da90c4c87b4f2d7bdad11', 'normalizedLineEndings': False},
    'fastSampler': {'path': 'examples/jsm/tsl/utils/FASTNoise.js', 'sha256': '12515a4fe02061e03b64de4d6a1e232becb97300715724ccffe2a34e06816b88', 'normalizedLineEndings': True},
}


def hash_bytes(data):
    return hashlib.sha256(data).hexdigest()


def validate_metadata(meta, seed):
    name = f'white_4096_s{seed}'
    if meta['job'] != {'name': name, 'query': f'noise=white&seed={seed}', 'warmup': 128, 'frames': 4096}:
        raise ValueError(f'{name}: invalid job')
    result = meta['result']
    expected = {'name': name, 'frameClock': 'manual-v1', 'measuredStartFrameId': 128, 'frameIndexAdvance': 4096,
                'frameId': 4224, 'width': 960, 'height': 720, 'warmup': 128, 'frames': 4096, 'nonFinite': 0, 'noise': 'white'}
    if any(result.get(key) != value for key, value in expected.items()):
        raise ValueError(f'{name}: invalid result metadata')
    adapter = meta['adapter']
    if (adapter.get('binding') != BINDING or adapter.get('isFallbackAdapter') is not False
            or not re.search(r'nvidia|amd|intel|apple', adapter.get('vendor', ''), re.I)
            or re.search(r'swiftshader|llvmpipe|lavapipe', json.dumps(adapter), re.I)):
        raise ValueError(f'{name}: renderer-bound physical adapter required')
    if meta.get('provenance') != PROVENANCE:
        raise ValueError(f'{name}: expected pinned runner asset provenance')


def image_bytes(path):
    raw = path.read_bytes()
    values = np.frombuffer(raw, dtype='<f4')
    if values.size != 960 * 720 * 3 or not np.isfinite(values).all():
        raise ValueError(f'{path.name}: invalid float image')
    return raw


def build(tree, directories, source_hashes):
    if len(directories) != 4:
        raise ValueError('Four seed directories required')
    sources = {}
    for name, expected in source_hashes.items():
        relative = pathlib.PurePosixPath(name)
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('Invalid source path')
        actual = hash_bytes(tree.joinpath(*relative.parts).read_bytes())
        if actual != expected:
            raise ValueError(f'{name}: source hash mismatch')
        sources[name] = actual
    # Check the current tree's FAST inputs as well as the per-capture records.
    for item in PROVENANCE.values():
        data = tree.joinpath(*pathlib.PurePosixPath(item['path']).parts).read_bytes()
        if item['normalizedLineEndings']:
            data = data.replace(b'\r\n', b'\n')
        if hash_bytes(data) != item['sha256']:
            raise ValueError(f"{item['path']}: runner asset hash mismatch")
    files = {}
    for seed, root in enumerate(directories, 1):
        name = f'white_4096_s{seed}'
        meta_raw = (root / f'{name}.json').read_bytes()
        validate_metadata(json.loads(meta_raw.decode('utf-8-sig')), seed)
        for suffix in ('.json', '_mean.f32', '_last.f32'):
            filename = name + suffix
            raw = meta_raw if suffix == '.json' else image_bytes(root / filename)
            files[filename] = {'bytes': len(raw), 'sha256': hash_bytes(raw)}
    return {'schema': 'renderer-bound-ssr-reference-v1', 'files': files, 'checked_source_sha256': sources,
            'checked_runner_assets': PROVENANCE,
            'scope': 'integrity and metadata consistency only; no capture-to-source binding, full dependency graph, hardware attestation, statistical independence or ground-truth claim'}


def main():
    if len(sys.argv) != 8 or sys.argv[1] not in ('build', 'verify'):
        raise SystemExit(__doc__)
    mode, tree, manifest_path, *directories = sys.argv[1:]
    old = json.loads((HERE / 'ssr-reference-manifest.json').read_text(encoding='utf8'))
    result = build(pathlib.Path(tree), [pathlib.Path(d) for d in directories], old['provenance']['reported_source_hashes'])
    path = pathlib.Path(manifest_path)
    if mode == 'build':
        with path.open('x', encoding='utf8') as f:
            json.dump(result, f, indent=2, allow_nan=False)
            f.write('\n')
    elif json.loads(path.read_text(encoding='utf8')) != result:
        raise ValueError('Bound reference manifest mismatch')
    print(json.dumps({'status': 'verified' if mode == 'verify' else 'built', 'schema': result['schema'], 'files_checked': len(result['files'])}))


if __name__ == '__main__':
    main()
