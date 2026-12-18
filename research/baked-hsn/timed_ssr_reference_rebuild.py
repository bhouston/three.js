"""Time one renderer-bound SSR reference rebuild; no held-out inputs.

Usage: python timed_ssr_reference_rebuild.py TREE CHROME SEED NEW_OUTPUT CONDITIONS
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import time

from bound_ssr_manifest import HERE, PROVENANCE, image_bytes, validate_metadata


def sha(data):
    return hashlib.sha256(data).hexdigest()


def check_tree(tree, manifest):
    if manifest['schema'] != 'renderer-bound-ssr-reference-v1' or manifest['checked_runner_assets'] != PROVENANCE:
        raise ValueError('Unexpected bound manifest')
    for name, expected in manifest['checked_source_sha256'].items():
        relative = pathlib.PurePosixPath(name)
        if relative.is_absolute() or '..' in relative.parts:
            raise ValueError('Unsafe source path')
        if sha(tree.joinpath(*relative.parts).read_bytes()) != expected:
            raise ValueError(f'Source mismatch: {name}')
    for item in PROVENANCE.values():
        data = tree.joinpath(*pathlib.PurePosixPath(item['path']).parts).read_bytes()
        if item['normalizedLineEndings']:
            data = data.replace(b'\r\n', b'\n')
        if sha(data) != item['sha256']:
            raise ValueError(f"Asset mismatch: {item['path']}")


def check_capture(output, seed, manifest):
    name = f'white_4096_s{seed}'
    expected_names = {name + suffix for suffix in ('.json', '_mean.f32', '_last.f32')}
    if {p.name for p in output.iterdir()} != expected_names:
        raise ValueError('Unexpected capture inventory')
    meta = json.loads((output / f'{name}.json').read_text(encoding='utf-8-sig'))
    validate_metadata(meta, seed)
    files = {}
    for suffix in ('.json', '_mean.f32', '_last.f32'):
        filename = name + suffix
        raw = (output / filename).read_bytes() if suffix == '.json' else image_bytes(output / filename)
        previous = manifest['files'][filename]
        files[filename] = {'bytes': len(raw), 'sha256': sha(raw), 'matches_bound_reference': len(raw) == previous['bytes'] and sha(raw) == previous['sha256']}
    return files


def run(tree, chrome, seed, output, conditions):
    if seed not in (1, 2, 3, 4) or not conditions.strip():
        raise ValueError('Use development seed 1–4 and describe conditions')
    if output.exists():
        raise ValueError('Output must not exist')
    manifest_path = HERE / 'bound-ssr-reference.json'
    started = time.perf_counter()
    manifest_raw = manifest_path.read_bytes()
    manifest = json.loads(manifest_raw)
    check_tree(tree, manifest)
    output.mkdir(parents=True)
    command = ['node', str(HERE / 'run_ssr.mjs'), str(tree), str(output), str(chrome), f'--reference-4096-seed={seed}']
    completed = subprocess.run(command, check=True, capture_output=True, text=True)
    files = check_capture(output, seed, manifest)
    check_tree(tree, manifest)
    if manifest_path.read_bytes() != manifest_raw:
        raise ValueError('Bound manifest changed during capture')
    elapsed = time.perf_counter() - started
    report = {'seed': seed, 'conditions': conditions, 'elapsed_seconds': elapsed,
              'under_600_seconds': elapsed < 600, 'bound_manifest_sha256': sha(manifest_raw),
              'files': files, 'stdout': completed.stdout, 'stderr': completed.stderr,
              'timing_scope': 'manifest read, precheck, Node/browser startup, capture/readback, capture serialization, browser shutdown, output and source validation; excludes wrapper interpreter startup and report serialization'}
    with (output / 'rebuild-timing.json').open('x', encoding='utf8') as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write('\n')
    return report


def main():
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    tree, chrome, seed, output, conditions = sys.argv[1:]
    report = run(pathlib.Path(tree).resolve(), pathlib.Path(chrome).resolve(), int(seed), pathlib.Path(output).resolve(), conditions)
    print(json.dumps(report, allow_nan=False))
    if not report['under_600_seconds']:
        raise SystemExit('Capture exceeded the ten-minute per-experiment budget')


if __name__ == '__main__':
    main()
