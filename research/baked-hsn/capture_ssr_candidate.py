"""Fresh built-in development SSR capture against a frozen verified reference.

Usage: python capture_ssr_candidate.py TREE REFERENCE OUTPUT CHROME {hsn,fast}
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import time

import numpy as np

from ssr_reference_selection import select_reference

HERE = pathlib.Path(__file__).resolve().parent


def validate_candidate(meta, image, selector):
    query = {'hsn': 'noise=default', 'fast': 'noise=h'}[selector]
    job, result, adapter = meta['job'], meta['result'], meta['adapter']
    if job != {'name': f'candidate_{selector}', 'query': query, 'warmup': 128, 'frames': 256}:
        raise ValueError('Unexpected candidate job')
    fields = {'name': f'candidate_{selector}', 'frameClock': 'manual-v1', 'measuredStartFrameId': 128,
              'frameIndexAdvance': 256, 'frameId': 384, 'width': 960, 'height': 720,
              'warmup': 128, 'frames': 256, 'nonFinite': 0, 'noise': query[6:]}
    if any(result.get(k) != v for k, v in fields.items()):
        raise ValueError('Unexpected candidate result metadata')
    if adapter.get('binding') != 'renderer-device-requested-from-adapter-v1' or adapter.get('isFallbackAdapter') is not False or adapter.get('vendor') != 'nvidia' or adapter.get('architecture') != 'pascal':
        raise ValueError('Candidate adapter does not match recorded reference')
    variance = result['temporalVariance']
    if not np.isfinite(variance) or variance < 0 or image.size != 960 * 720 * 3 or not np.isfinite(image).all():
        raise ValueError('Invalid candidate pixels or temporal variance')


def load_reference_mean(paths, hashes):
    if len(paths) != 4 or len(hashes) != 4:
        raise ValueError('Expected four frozen reference images')
    values = []
    for path, expected in zip(paths, hashes):
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != expected:
            raise ValueError(f'{path.name}: reference image changed after verification')
        image = np.frombuffer(data, dtype='<f4').astype(np.float64)
        if image.size != 960 * 720 * 3 or not np.isfinite(image).all():
            raise ValueError(f'{path.name}: invalid reference image')
        values.append(image)
    return sum(values) / 4


def require_stable_reference(before, after, before_paths, after_paths):
    if before != after or before_paths != after_paths:
        raise ValueError('Reference or source verification changed during capture')


def main():
    if len(sys.argv) not in (6, 12) or sys.argv[5] not in ('hsn', 'fast') or (len(sys.argv) == 12 and (sys.argv[6] != '--bound' or sys.argv[2] != '-')):
        raise SystemExit('Expected TREE REFERENCE OUTPUT CHROME {hsn,fast} [--bound MANIFEST DIR1 DIR2 DIR3 DIR4]; use - for REFERENCE in bound mode')
    tree, output, chrome = (pathlib.Path(x).resolve() for x in (sys.argv[1], sys.argv[3], sys.argv[4]))
    reference = pathlib.Path(sys.argv[2]).resolve() if len(sys.argv) == 6 else None
    bound_manifest = pathlib.Path(sys.argv[7]).resolve() if len(sys.argv) == 12 else None
    bound_dirs = [pathlib.Path(x).resolve() for x in sys.argv[8:12]] if len(sys.argv) == 12 else None
    selector = sys.argv[5]
    start = time.monotonic()
    selection, reference_paths = select_reference(tree, reference, bound_manifest, bound_dirs)
    verification = selection['verification']
    # The output must be a new directory so prior candidate files cannot be mistaken for a fresh run.
    output.mkdir(parents=True, exist_ok=False)
    subprocess.run(['node', str(HERE / 'run_ssr.mjs'), str(tree), str(output), str(chrome), f'--candidate-{selector}'], check=True)
    name = f'candidate_{selector}'
    meta_path, image_path = output / f'{name}.json', output / f'{name}_mean.f32'
    meta = json.loads(meta_path.read_text(encoding='utf-8-sig'))
    raw = image_path.read_bytes()
    image = np.frombuffer(raw, dtype='<f4').astype(np.float64)
    validate_candidate(meta, image, selector)
    after, after_paths = select_reference(tree, reference, bound_manifest, bound_dirs)
    require_stable_reference(selection, after, reference_paths, after_paths)
    baseline = load_reference_mean(reference_paths, selection['mean_sha256'])
    rmse = float(np.sqrt(meta['result']['temporalVariance'] + np.mean((image - baseline) ** 2)))
    report = {'selector': selector, 'rmse': rmse, 'candidate_mean_sha256': hashlib.sha256(raw).hexdigest(),
              'candidate_metadata_sha256': hashlib.sha256(meta_path.read_bytes()).hexdigest(),
              'reference_mode': selection['mode'], 'reference_manifest_sha256': selection['manifest_sha256'],
              'reference_verification': verification, 'reference_post_capture_verified': True,
              'reference_mean_sha256': selection['mean_sha256'], 'elapsed_wall_seconds': time.monotonic() - start,
              'scope': 'single static development scene and history offset; reference is a filtered finite-sample estimate, not ground truth; no parity claim'}
    (output / 'candidate-report.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf8')
    print(json.dumps(report, indent=2))


if __name__ == '__main__':
    main()
