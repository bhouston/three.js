"""CPU-only preflight for the published three-gsa generator source.

Usage: python gsa_checkpoint_preflight.py THREE_GSA_CHECKOUT
This does not run an optimizer or authorize Phase 2.
"""
import hashlib
import json
import pathlib
import sys

EXPECTED = {
    'packages/three-gsa/src/generator.ts': '575773261d1634f8dd61eac3b7bacb5d6d121fd7d54f3243aaf21e41584e5e27',
    'packages/three-gsa/src/index.ts': '689f56ca187c8c4bb9595fa81bc3c6385a1b25867feea3cfcef74e911af46256',
    'packages/three-gsa/src/kernel.ts': 'dc5507c58a93640b49578e1a2db6139011b3769b644cd988d1434a08e2897f8c',
    'packages/three-gsa/src/shader.ts': 'c5084aabf231c77e854294a5e61568f0aec5a3b5ddfd7492c5a5bc4564ff5078',
    'packages/three-gsa/package.json': 'ee7a60fc4c00d3872facd451e19a2c9e3d0a5be7cbf2aa2682c26ea298ef29d5',
}


def preflight(root, expected=EXPECTED):
    root = pathlib.Path(root).resolve(strict=True)
    actual = {}
    for name, wanted in expected.items():
        path = root.joinpath(*pathlib.PurePosixPath(name).parts)
        value = hashlib.sha256(path.read_bytes().replace(b'\r\n', b'\n')).hexdigest()
        if value != wanted:
            raise ValueError(f'GSA source differs from pinned version: {name}')
        actual[name] = value
    return {'scope': 'CPU-only source preflight; no adapter, GPU, timing, checkpoint, quality evaluation or Phase 2 execution.',
            'source_commit_reference': '37cfff66b5ed62111ee1518ca8871534a5fa696b',
            'source_normalized_sha256': actual,
            'readiness': 'blocked: generator does not expose intermediate readable state',
            'checkpoint_adapter_implemented': False}


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(preflight(sys.argv[1]), indent=2))
