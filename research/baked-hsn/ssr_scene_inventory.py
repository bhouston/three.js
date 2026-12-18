"""Conservative SSR scene dependency inventory, not capture-to-reference attestation.

Usage: python ssr_scene_inventory.py {record|verify} PREPARED_TREE MANIFEST
The manifest must be outside PREPARED_TREE. Record before capture, verify after.
"""
import hashlib
import json
import os
import pathlib
import sys

# Over-approximate local JS/TSL dependencies, including dynamic imports.
DIRECTORIES = ('src', 'examples/jsm')
FILES = ('examples/measure_ssr.html', 'examples/measure_common.js',
         'examples/measure_frame_clock.js', 'examples/models/gltf/dungeon_warkarma.glb',
         'examples/textures/equirectangular/quarry_01_1k.hdr',
         'examples/textures/noises/fast/gauss1-ema01-spatio-temporal.png')


def checked_path(root, relative):
    path = root
    for part in pathlib.PurePosixPath(relative).parts:
        path = path / part
        if path.is_symlink():
            raise ValueError(f'Symlink in inventory path: {relative}')
    return path


def collect(tree):
    root = pathlib.Path(tree).resolve(strict=True)
    paths = {}
    def add(relative):
        path = checked_path(root, relative)
        if not path.is_file():
            raise ValueError(f'Missing required file: {relative}')
        data = path.read_bytes()
        paths[relative] = {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
    for directory in DIRECTORIES:
        base = checked_path(root, directory)
        if not base.is_dir():
            raise ValueError(f'Missing required directory: {directory}')
        for current, dirs, files in os.walk(base, followlinks=False):
            current_path = pathlib.Path(current)
            for name in dirs:
                if (current_path / name).is_symlink():
                    raise ValueError(f'Symlink in inventory directory: {current_path / name}')
            for name in files:
                path = current_path / name
                add(path.relative_to(root).as_posix())
    for relative in FILES:
        add(relative)
    return {'schema': 'ssr-scene-local-inventory-v1',
            'scope': 'All regular files in src and examples/jsm, plus the SSR harness and explicitly named GLB, HDR and FAST atlas. Over-approximation; not a proven dynamic dependency graph or reference capture binding.',
            'files': dict(sorted(paths.items()))}


def main(mode, tree, manifest_path):
    root = pathlib.Path(tree).resolve(strict=True)
    target = pathlib.Path(manifest_path).resolve()
    if target == root or root in target.parents:
        raise ValueError('Manifest must be outside prepared tree')
    if mode not in ('record', 'verify'):
        raise ValueError('Expected record or verify')
    result = collect(root)
    if mode == 'record':
        with target.open('x', encoding='utf8') as stream:
            json.dump(result, stream, indent=2, allow_nan=False)
            stream.write('\n')
    elif result != json.loads(target.read_text(encoding='utf8')):
        raise ValueError('SSR scene local inventory changed')
    return {'status': 'recorded' if mode == 'record' else 'verified', 'file_count': len(result['files'])}


if __name__ == '__main__':
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    print(json.dumps(main(*sys.argv[1:]), indent=2))
