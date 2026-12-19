"""Select and verify either frozen SSR reference without changing historical data."""
import hashlib
import json
import pathlib

from bound_ssr_manifest import build
from verify_ssr_reference_manifest import verify

HERE = pathlib.Path(__file__).resolve().parent


def select_reference(tree, historical, bound_manifest=None, bound_dirs=None):
    old_path = HERE / 'ssr-reference-manifest.json'
    old = json.loads(old_path.read_text(encoding='utf8'))
    if bound_manifest is None:
        if historical is None or bound_dirs is not None:
            raise ValueError('Historical reference directory required')
        details = verify(historical, old, tree)
        paths = [historical / f'white_4096_s{s}_mean.f32' for s in range(1, 5)]
        return {'mode': 'historical-unbound', 'manifest_sha256': hashlib.sha256(old_path.read_bytes()).hexdigest(), 'verification': details,
                'mean_sha256': [old['capture_files'][p.name]['sha256'] for p in paths]}, paths
    if historical is not None or bound_dirs is None or len(bound_dirs) != 4:
        raise ValueError('Bound reference requires four directories and no historical reference')
    path = pathlib.Path(bound_manifest)
    raw = path.read_bytes()
    pinned = (HERE / 'bound-ssr-reference.json').read_bytes()
    if hashlib.sha256(raw).digest() != hashlib.sha256(pinned).digest():
        raise ValueError('Bound manifest differs from committed reference')
    expected = json.loads(raw.decode('utf8'))
    actual = build(tree, bound_dirs, old['provenance']['reported_source_hashes'])
    if actual != expected:
        raise ValueError('Bound capture, source or manifest mismatch')
    paths = [root / f'white_4096_s{s}_mean.f32' for s, root in enumerate(bound_dirs, 1)]
    details = {'status': 'verified', 'capture_files_checked': len(actual['files']),
               'source_files_checked': list(actual['checked_source_sha256']),
               'scope': 'renderer-bound metadata and source hashes checked; no capture-to-source or hardware attestation'}
    return {'mode': 'renderer-bound', 'manifest_sha256': hashlib.sha256(raw).hexdigest(), 'verification': details,
            'mean_sha256': [actual['files'][p.name]['sha256'] for p in paths]}, paths

if __name__ == '__main__':
    import sys
    if len(sys.argv) != 8 or sys.argv[1] != '--bound':
        raise SystemExit('Expected --bound TREE MANIFEST DIR1 DIR2 DIR3 DIR4')
    result, _ = select_reference(pathlib.Path(sys.argv[2]), None, pathlib.Path(sys.argv[3]), [pathlib.Path(x) for x in sys.argv[4:]])
    details = dict(result['verification'], reference_mode=result['mode'], manifest_sha256=result['manifest_sha256'])
    print(json.dumps(details))
